
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { CustomTerm, VietphraseFile, VietphraseFileType } from '../types';
import { Plus, Trash2, BookUser, Settings, Download, Upload, Loader2, Save, Code, Copy, Search, X, RefreshCw, FileText, CheckCircle, FileUp, AlertCircle, FileSpreadsheet, Pencil, Check, SlidersHorizontal, Info } from 'lucide-react';
import { syncFirestoreData, deleteFirestoreDoc, overwriteFirestoreData } from '../services/firestoreService';
import { auth } from '../services/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { vietphraseEngine, getQuickTransFileType, DEFAULT_OMITTED_PARTICLES } from '../services/vietphraseService';
import { getScopedStorageItem, setScopedStorageItem } from '../services/storageScope';
// Deleted smartClassify import

interface DictionarySidebarProps {
  currentNovelId: string;
  terms: CustomTerm[];
  onUpdateTerms: (terms: CustomTerm[]) => void;
  sheetUrl: string;
  onUpdateSheetUrl: (url: string) => void;
  refreshTrigger?: any;
  onExportExcel?: () => void;
}

// Updated GAS Code to support multiple tabs
const APPS_SCRIPT_CODE = `function doGet(e) {
  var type = e.parameter.type || 'vocab';
  var sheetName = getSheetName(type);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  
  if (!sheet) {
    return ContentService.createTextOutput(JSON.stringify([]))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var data = sheet.getDataRange().getValues();
  // Remove header row
  if (data.length > 0) data.shift();
  
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var payload = JSON.parse(e.postData.contents);
  var type = payload.type || 'vocab';
  var rows = payload.data;
  
  var sheetName = getSheetName(type);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    // Add Headers based on type
    var headers = getHeaders(type);
    sheet.appendRow(headers);
  } else {
    sheet.clear();
    var headers = getHeaders(type);
    sheet.appendRow(headers);
  }
  
  if (rows && rows.length > 0) {
    sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  }
  
  return ContentService.createTextOutput(JSON.stringify({result: "success"}))
    .setMimeType(ContentService.MimeType.JSON);
}

function getSheetName(type) {
  if (type == 'char') return 'Characters';
  if (type == 'rel') return 'Relationships';
  return 'Vocabulary';
}

function getHeaders(type) {
  if (type == 'char') return ["ID", "Chinese Name", "Viet Name", "Pronouns", "Description"];
  if (type == 'rel') return ["ID", "Char A", "Char B", "Call A->B", "Call B->A", "Note"];
  return ["ID", "Term", "Meaning"];
}`;

const DEFAULT_CATEGORIES = ['Vật phẩm', 'Địa danh', 'Chiêu thức', 'Môn phái', 'Nhân vật', 'Thành thị', 'Vũ khí', 'Trạng thái', 'Hành động', 'Thường dùng', 'Khác'];

export const DictionarySidebar: React.FC<DictionarySidebarProps> = ({
  currentNovelId,
  terms,
  onUpdateTerms,
  sheetUrl,
  onUpdateSheetUrl,
  refreshTrigger,
  onExportExcel
}) => {
  const [newTerm, setNewTerm] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [categoryVal, setCategoryVal] = useState('');
  const [isCreatingCat, setIsCreatingCat] = useState(false);
  const [newCatInput, setNewCatInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [vpCount, setVpCount] = useState(0);
  const [vpFiles, setVpFiles] = useState<VietphraseFile[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Inline Table Edit States
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTerm, setEditTerm] = useState('');
  const [editMeaning, setEditMeaning] = useState('');
  const [editCategory, setEditCategory] = useState('');
  
  // Sync States
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);
  const [isSignedIn, setIsSignedIn] = useState(!!auth.currentUser);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setIsSignedIn(!!user);
    });
    return () => unsubscribe();
  }, []);

  // Đồng bộ tự động được quản lý tập trung theo thời gian thực ở App.tsx; DictionarySidebar vẫn giữ nút Tải về / Đẩy lên thủ công.

  const termsRef = useRef(terms);
  useEffect(() => {
    termsRef.current = terms;
  }, [terms]);
  
  // Auto Sync State
  const [autoSync, setAutoSync] = useState<boolean>(() => {
    const saved = getScopedStorageItem('autoSync_vocab');
    return saved === null ? true : saved === 'true';
  });
  const isInitialMount = useRef(true);
  const isPullingRef = useRef(false); // Flag to ignore changes caused by pulling data

  // Persist autoSync preference
  useEffect(() => {
    setScopedStorageItem('autoSync_vocab', String(autoSync));
  }, [autoSync]);

  // Omit particles state
  const [omitParticlesEnabled, setOmitParticlesEnabled] = useState<boolean>(() => vietphraseEngine.isParticleOmissionEnabled());
  const [omittedList, setOmittedList] = useState<string[]>(() => vietphraseEngine.getOmittedParticles());
  const [newParticleInput, setNewParticleInput] = useState('');

  const handleToggleOmitParticles = () => {
    const nextVal = !omitParticlesEnabled;
    setOmitParticlesEnabled(nextVal);
    vietphraseEngine.setParticleOmissionEnabled(nextVal);
  };

  const handleAddParticle = () => {
    const p = newParticleInput.trim();
    if (!p) return;
    vietphraseEngine.addOmittedParticle(p);
    setNewParticleInput('');
    setOmittedList(vietphraseEngine.getOmittedParticles());
  };

  const handleRemoveParticle = (p: string) => {
    vietphraseEngine.removeOmittedParticle(p);
    setOmittedList(vietphraseEngine.getOmittedParticles());
  };

  const handleResetDefaultParticles = () => {
    vietphraseEngine.resetToDefaultParticles();
    setOmittedList(vietphraseEngine.getOmittedParticles());
  };

  // Load VP size and files list on mount/render
  useEffect(() => {
     setVpCount(vietphraseEngine.getSize());
     setVpFiles(vietphraseEngine.getFiles());
     setOmitParticlesEnabled(vietphraseEngine.isParticleOmissionEnabled());
     setOmittedList(vietphraseEngine.getOmittedParticles());
     return vietphraseEngine.subscribe(() => {
         setVpCount(vietphraseEngine.getSize());
         setVpFiles(vietphraseEngine.getFiles());
         setOmitParticlesEnabled(vietphraseEngine.isParticleOmissionEnabled());
         setOmittedList(vietphraseEngine.getOmittedParticles());
     });
  }, [refreshTrigger]);

  // Lần đầu mở bảng hoặc đổi truyện khi đăng nhập: tải lại 1 lần để đảm bảo khớp Cloud
  useEffect(() => {
    if (isSignedIn && currentNovelId && !isSyncing && !isPullingRef.current) {
      const timer = setTimeout(() => {
        handlePullFromCloud(true);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [isSignedIn, currentNovelId]);

  useEffect(() => {
    isInitialMount.current = false;
  }, []);

  // Filter terms belonging strictly to current novel or global
  const currentNovelTerms = useMemo(() => {
    return terms.filter(t => !currentNovelId || !t.novelId || t.novelId === currentNovelId);
  }, [terms, currentNovelId]);

  // Extract all categories for current novel
  const allCategories = useMemo(() => {
    const unique = Array.from(new Set(currentNovelTerms.map(t => t.category).filter(Boolean))) as string[];
    const categoriesSet = new Set([...DEFAULT_CATEGORIES, ...unique]);
    if (categoryVal && categoryVal.trim() && categoryVal !== '__new__' && !categoriesSet.has(categoryVal.trim())) {
      categoriesSet.add(categoryVal.trim());
    }
    return Array.from(categoriesSet);
  }, [currentNovelTerms, categoryVal]);

  const filteredTerms = currentNovelTerms.filter(t => 
    t.term.toLowerCase().includes(searchTerm.toLowerCase()) || 
    t.meaning.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (t.category && t.category.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const handleAdd = () => {
    if (!newTerm.trim() || !newMeaning.trim()) return;
    
    const termVal = newTerm.trim();
    const meaningVal = newMeaning.trim();
    vietphraseEngine.addCustomTerm(termVal, meaningVal);

    const existingIndex = currentNovelTerms.findIndex(t => t.term.toLowerCase() === termVal.toLowerCase());
    
    if (existingIndex >= 0) {
      const updated = currentNovelTerms.map((t, idx) => idx === existingIndex ? { ...t, meaning: meaningVal, category: (categoryVal.trim() && categoryVal.trim() !== "Chưa phân loại") ? categoryVal.trim() : t.category } : t);
      onUpdateTerms(updated);
      setSyncMessage({ type: 'success', text: `Đã cập nhật nghĩa từ "${termVal}"!` });
    } else {
      const newItem: CustomTerm = {
        id: Date.now().toString() + Math.random().toString(36).substring(2, 6),
        novelId: currentNovelId || '',
        term: termVal,
        meaning: meaningVal,
        category: (categoryVal.trim() && categoryVal.trim() !== "Chưa phân loại") ? categoryVal.trim() : undefined
      };
      onUpdateTerms([...currentNovelTerms, newItem]);
      setSyncMessage({ type: 'success', text: `Đã thêm từ "${termVal}" thành công!` });
    }
    setNewTerm('');
    setNewMeaning('');
    setCategoryVal('');
    setTimeout(() => setSyncMessage(null), 3000);
  };

  const handleUpdateCategory = (id: string, category: string) => {
    onUpdateTerms(currentNovelTerms.map(t => t.id === id ? { ...t, category } : t));
  };

  const handleStartEdit = (item: CustomTerm) => {
    setEditingId(item.id);
    setEditTerm(item.term);
    setEditMeaning(item.meaning);
    setEditCategory(item.category || '');
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditTerm('');
    setEditMeaning('');
    setEditCategory('');
  };

  const handleSaveEdit = (id: string) => {
    const termVal = editTerm.trim();
    const meaningVal = editMeaning.trim();
    if (!termVal || !meaningVal) return;

    vietphraseEngine.addCustomTerm(termVal, meaningVal);

    const updated = currentNovelTerms.map(t => {
      if (t.id === id) {
        return {
          ...t,
          term: termVal,
          meaning: meaningVal,
          category: (editCategory.trim() && editCategory.trim() !== "Chưa phân loại") ? editCategory.trim() : undefined
        };
      }
      return t;
    });

    onUpdateTerms(updated);
    if (isSignedIn && currentNovelId) {
      syncFirestoreData<CustomTerm>('vocab', currentNovelId, 'POST', updated).catch(console.error);
    }
    setSyncMessage({ type: 'success', text: `Đã lưu từ "${termVal}"!` });
    setTimeout(() => setSyncMessage(null), 2500);
    setEditingId(null);
  };

  const handleDelete = (id: string) => {
    deleteFirestoreDoc('vocab', id);
    const updated = currentNovelTerms.filter(t => t.id !== id);
    onUpdateTerms(updated);
    if (isSignedIn && currentNovelId) {
      syncFirestoreData<CustomTerm>('vocab', currentNovelId, 'POST', updated).catch(console.error);
    }
  };

  const handlePullFromCloud = async (silent = false) => {
    if (!isSignedIn) {
        if (!silent) setSyncMessage({ type: 'error', text: 'Chưa đăng nhập!' });
        return;
    }
    if (!currentNovelId) {
        if (!silent) setSyncMessage({ type: 'error', text: 'Chưa chọn truyện!' });
        return;
    }
    setIsSyncing(true);
    isPullingRef.current = true;
    if (!silent) setSyncMessage(null);
    try {
      const data = await syncFirestoreData<CustomTerm>('vocab', currentNovelId, 'GET');
      const currentLocal = termsRef.current.filter(t => !t.novelId || t.novelId === currentNovelId);
      
      // BẢO VỆ TUYỆT ĐỐI: Nếu đám mây không có từ vựng nào, KHÔNG BAO GIỜ ghi đè rỗng lên dữ liệu cục bộ!
      if (!data || data.length === 0) {
          if (currentLocal.length > 0) {
              console.log("Preserving local terms since cloud is empty");
              if (autoSync) {
                  setTimeout(() => {
                      handlePushToCloud(true);
                  }, 1000);
              }
          }
          if (!silent) setSyncMessage({ type: 'success', text: `Đám mây hiện chưa có từ vựng riêng cho truyện này.` });
          return;
      }

      // HỢP NHẤT AN TOÀN TUYỆT ĐỐI: Không bao giờ làm mất từ vựng đã lưu
      const localTermsMapById = new Map<string, CustomTerm>();
      const localTermsMapByTerm = new Map<string, CustomTerm>();
      currentLocal.forEach(t => {
          localTermsMapById.set(t.id, t);
          if (t.term) localTermsMapByTerm.set(t.term.trim(), t);
      });

      const mergedData = data.map(cloudTerm => {
          const localTerm = localTermsMapById.get(cloudTerm.id) || (cloudTerm.term ? localTermsMapByTerm.get(cloudTerm.term.trim()) : undefined);
          if (localTerm) {
              const hasLocalCat = localTerm.category && localTerm.category !== "Chưa phân loại" && localTerm.category.trim() !== "";
              const hasCloudCat = cloudTerm.category && cloudTerm.category !== "Chưa phân loại" && cloudTerm.category.trim() !== "";
              
              return {
                  ...cloudTerm,
                  id: cloudTerm.id || localTerm.id,
                  novelId: currentNovelId,
                  category: hasCloudCat ? cloudTerm.category : (hasLocalCat ? localTerm.category : undefined),
                  meaning: cloudTerm.meaning || localTerm.meaning
              };
          }
          return { ...cloudTerm, novelId: currentNovelId };
      });

      // Nếu là thao tác Tải về thủ công thì lấy theo Cloud; nếu silent pull thì giữ thêm các từ cục bộ mới chưa lên mây
      const cloudTermTexts = new Set(data.map(t => (t.term || '').trim()));
      const cloudIds = new Set(data.map(t => t.id));
      const localNewTerms = silent
        ? currentLocal.filter(t => !cloudIds.has(t.id) && !cloudTermTexts.has((t.term || '').trim())).map(t => ({ ...t, novelId: currentNovelId }))
        : [];
      const finalMerged = [...mergedData, ...localNewTerms];

      onUpdateTerms(finalMerged);
      if (!silent) setSyncMessage({ type: 'success', text: `Đã tải ${finalMerged.length} từ!` });
    } catch (e: any) {
      console.warn("Pull from cloud failed:", e);
      if (!silent) setSyncMessage({ type: 'error', text: e.message || "Lỗi tải dữ liệu" });
    } finally {
      setIsSyncing(false);
      setTimeout(() => { isPullingRef.current = false; }, 500);
    }
  };

  const handlePushToCloud = async (silent = false) => {
    if (!isSignedIn) {
        if (!silent) setSyncMessage({ type: 'error', text: 'Chưa đăng nhập!' });
        return;
    }
    if (!currentNovelId) {
        if (!silent) setSyncMessage({ type: 'error', text: 'Chưa chọn truyện!' });
        return;
    }
    setIsSyncing(true);
    if (!silent) setSyncMessage(null);
    try {
      const toPush = termsRef.current.filter(t => !t.novelId || t.novelId === currentNovelId).map(t => ({ ...t, novelId: currentNovelId }));
      await syncFirestoreData<CustomTerm>('vocab', currentNovelId, 'POST', toPush);
      if (!silent) setSyncMessage({ type: 'success', text: 'Đã lưu lên mây!' });
      else setSyncMessage({ type: 'success', text: 'Đã tự động lưu từ vựng' });
    } catch (e: any) {
      console.warn("Push to cloud failed:", e);
      if (!silent) setSyncMessage({ type: 'error', text: e.message || "Lỗi đồng bộ" });
    } finally {
      setIsSyncing(false);
      if (silent) setTimeout(() => setSyncMessage(null), 2000);
      else setTimeout(() => setSyncMessage(null), 5000);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files;
    if (!selectedFiles || selectedFiles.length === 0) return;

    setSyncMessage({ type: 'success', text: `Đang xử lý ${selectedFiles.length} file...` });
    
    let loadedCount = 0;
    Array.from(selectedFiles).forEach((file) => {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const content = evt.target?.result as string;
        if (content) {
            vietphraseEngine.addFile(file.name, content);
            loadedCount++;
            if (loadedCount === selectedFiles.length) {
              setSyncMessage({ type: 'success', text: `Đã nạp thành công ${selectedFiles.length} file Vietphrase!` });
              setTimeout(() => setSyncMessage(null), 3000);
            }
        }
      };
      reader.readAsText(file);
    });
    e.target.value = ''; // Reset to allow re-selection
  };

  return (
    <div className="flex flex-col h-full bg-[#EFE9DE] border-r border-[#DED5C9] w-80 shrink-0">
      {/* Header */}
      <div className="px-3 py-2.5 border-b border-[#DED5C9] bg-[#F3EEE5] flex items-center justify-between">
         <div className="flex items-center gap-2 text-[#2B1D18] font-semibold">
            <BookUser size={16} className="text-[#8F5E24]" />
            <span className="font-editorial text-base font-semibold tracking-tight">Kho Từ Vựng</span>
         </div>
         <div className="flex items-center gap-1">
            {/* Quick Button for VP status */}
            <button
                onClick={() => setShowSettings(true)}
                className={`px-1.5 py-1 rounded-lg transition-colors flex items-center gap-1 border ${vpCount > 0 ? 'text-[#2B1D18] bg-[#FFFEFA] border-[#DED5C9] hover:bg-[#EFE9DE]' : 'text-red-700 bg-red-50 border-red-200 hover:bg-red-100'}`}
                title={vpCount > 0 ? `Đã nạp ${vpCount} từ` : "Chưa có Vietphrase! Bấm để nạp"}
            >
                {vpCount > 0 ? <CheckCircle size={13} className="text-[#2B6B4F]" /> : <FileText size={13} />}
                {vpCount > 0 && <span className="text-[9.5px] font-mono tabular-nums">{Math.floor(vpCount/1000)}k</span>}
            </button>
            {onExportExcel && (
              <button
                  onClick={onExportExcel}
                  className="p-1.5 rounded-lg text-[#5C4338] hover:text-[#2B1D18] hover:bg-[#E3DBD0] transition-colors"
                  title="Xuất Excel (Tất cả từ vựng, nhân vật, quan hệ)"
              >
                  <FileSpreadsheet size={14} />
              </button>)}
            
            <button
                onClick={() => setShowSettings(!showSettings)}
                className={`p-1.5 rounded-lg transition-colors ${showSettings ? 'bg-[#2B1D18] text-[#F3D598]' : 'text-[#5C4338] hover:text-[#2B1D18] hover:bg-[#E3DBD0]'}`}
                title="Cài đặt"
            >
                <Settings size={14} />
            </button>
         </div>
      </div>

      {/* Settings Panel */}
      {showSettings && (
          <div className="bg-[#F6F2EA] border-b border-[#DED5C9] p-3 text-sm animate-in slide-in-from-top-2 overflow-y-auto max-h-[60vh]">
             
             {/* VIETPHRASE SECTION */}
             <div className="mb-4 bg-[#FFFEFA] border border-[#DED5C9] rounded-xl p-3">
                <div className="flex justify-between items-center mb-2">
                    <label className="text-[10px] font-bold text-[#5C4338] uppercase flex items-center gap-1"><FileText size={12}/> Vietphrase (Offline)</label>
                    <span className={`text-[9.5px] font-semibold px-1.5 py-0.5 rounded-md border tabular-nums ${vpCount > 0 ? 'bg-emerald-50 text-[#2B6B4F] border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                        {vpCount > 0 ? `${vpCount.toLocaleString()} từ` : 'Chưa có dữ liệu'}
                    </span>
                </div>
                <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 bg-[#F6F2EA] hover:bg-[#EFE9DE] text-[#2B1D18] py-2 rounded-lg border border-dashed border-[#8F5E24]/50 transition-colors text-xs font-semibold"
                >
                    <FileUp size={14} className="text-[#8F5E24]" />
                    <span>+ Thêm file Vietphrase.txt</span>
                </button>

                {/* List of Loaded Vietphrase Files */}
                {vpFiles.length > 0 && (
                  <div className="mt-3 space-y-2 border-t border-[#DED5C9] pt-2.5 max-h-60 overflow-y-auto pr-1">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[9px] font-bold text-[#7C655A] uppercase tracking-wider block">Các file đã nạp ({vpFiles.length})</span>
                      <span className="text-[8.5px] text-[#9C8A80] font-mono">Ưu tiên cao &gt; thấp</span>
                    </div>

                    {vpFiles.map(file => {
                      const meta = getQuickTransFileType(file.name);
                      const currentType = file.fileType || meta.fileType;
                      const currentPriority = file.priority !== undefined ? file.priority : meta.priority;

                      // Calculate words count in this file
                      const lines = file.content.split(/\r?\n/);
                      let wordsCount = 0;
                      for (const line of lines) {
                        const trimmed = line.trim();
                        if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) continue;
                        if (trimmed.includes('=') || trimmed.includes('\t')) {
                          wordsCount++;
                        }
                      }

                      return (
                        <div key={file.id} className="p-2 rounded-lg bg-[#FFFEFA] border border-[#DED5C9] hover:border-[#8F5E24]/50 transition-all text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              <input 
                                type="checkbox" 
                                checked={file.enabled}
                                onChange={() => vietphraseEngine.toggleFile(file.id)}
                                className="rounded text-[#2B1D18] focus:ring-[#8F5E24] h-3.5 w-3.5 cursor-pointer shrink-0 accent-[#2B1D18]"
                                title={file.enabled ? "Đang bật file này" : "Đã tắt file này"}
                              />
                              <div className="min-w-0 flex-1">
                                <span className={`block text-[11px] font-bold truncate ${file.enabled ? 'text-[#2B1D18]' : 'text-[#9C8A80] line-through'}`} title={file.name}>
                                  {file.name}
                                </span>
                                <span className="text-[9px] text-[#7C655A] block tabular-nums">
                                  {wordsCount.toLocaleString()} từ
                                </span>
                              </div>
                            </div>
                            <button
                              onClick={() => {
                                if (window.confirm(`Bạn có chắc chắn muốn xóa file Vietphrase "${file.name}"?`)) {
                                  vietphraseEngine.removeFile(file.id);
                                }
                              }}
                              className="p-1 text-[#7C655A] hover:text-red-700 rounded-md hover:bg-red-50 transition-colors shrink-0"
                              title="Xóa file"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>

                          {/* QuickTrans category badge and selector */}
                          <div className="flex items-center justify-between gap-1 pt-1 border-t border-[#EFE9DE]">
                            <span className="text-[9px] text-[#7C655A] shrink-0">Phân loại:</span>
                            <select
                              value={currentType}
                              onChange={(e) => {
                                const newType = e.target.value as VietphraseFileType;
                                const priorityMap: Record<VietphraseFileType, number> = {
                                  names: 80,
                                  danhtu: 70,
                                  pronouns: 60,
                                  luatnhan: 50,
                                  vietphrase: 40,
                                  hautu: 30,
                                  honguoi: 20,
                                  lacviet: 10,
                                  other: 35
                                };
                                vietphraseEngine.updateFile(file.id, {
                                  fileType: newType,
                                  priority: priorityMap[newType]
                                });
                              }}
                              className={`text-[9px] font-semibold px-1.5 py-0.5 rounded-md border outline-none cursor-pointer bg-[#FBF9F4] ${meta.color} max-w-[155px] truncate`}
                              title="Thay đổi loại từ điển để căn chỉnh độ ưu tiên"
                            >
                              <option value="names">Names (Tên riêng) [80]</option>
                              <option value="danhtu">Danh Từ [70]</option>
                              <option value="pronouns">Pronouns (Đại từ) [60]</option>
                              <option value="luatnhan">Luật Nhân [50]</option>
                              <option value="vietphrase">Vietphrase chung [40]</option>
                              <option value="hautu">Hậu Từ [30]</option>
                              <option value="honguoi">Họ Người [20]</option>
                              <option value="lacviet">Lạc Việt (Từ đơn) [10]</option>
                              <option value="other">Khác [35]</option>
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Priority explanation box */}
                <div className="bg-[#FBF9F4] border border-[#DED5C9] rounded-lg p-2.5 text-[9.5px] text-[#5C4338] mt-2.5 space-y-1">
                  <div className="font-bold flex items-center gap-1 text-[#2B1D18]">
                    <SlidersHorizontal size={11} className="text-[#8F5E24]" />
                    <span>Thứ tự phân tầng chuẩn QuickTrans 2025:</span>
                  </div>
                  <p className="leading-tight text-[#7C655A]">
                    <strong className="text-[#6A1B9A]">Names</strong> &gt; <strong className="text-[#283593]">Danh Từ</strong> &gt; <strong className="text-[#1565C0]">Pronouns</strong> &gt; <strong className="text-[#00695C]">Luật Nhân</strong> &gt; <strong className="text-[#E65100]">Vietphrase</strong> &gt; <strong className="text-[#D84315]">Hậu Từ</strong> &gt; <strong className="text-[#C2185B]">Họ Người</strong> &gt; <strong className="text-[#2E7D32]">Lạc Việt</strong>.
                  </p>
                  <p className="text-[9px] text-[#9C8A80] leading-tight">
                    * Hệ thống tự động nạp từ điển nền (Lạc Việt) trước, sau đó nạp Vietphrase, đại từ và tên riêng đè lên theo đúng chuẩn, giúp bạn nạp nhiều file cùng lúc mà không lo bị lẫn lộn nghĩa.
                  </p>
                </div>
                <input 
                    type="file" 
                    ref={fileInputRef} 
                    className="hidden" 
                    accept=".txt" 
                    multiple={true} 
                    onChange={handleFileUpload} 
                />
             </div>

             {/* OMIT GRAMMAR PARTICLES SECTION */}
             <div className="mb-4 bg-[#FFFEFA] border border-[#DED5C9] rounded-xl p-3 shadow-2xs">
                <div className="flex justify-between items-center mb-1.5">
                    <label className="text-[10px] font-bold text-[#2B1D18] uppercase tracking-wider flex items-center gap-1.5">
                      <SlidersHorizontal size={12} className="text-[#8F5E24]"/> Ẩn trợ từ kết cấu & ngữ khí (Hư từ)
                    </label>
                    <button 
                      onClick={handleToggleOmitParticles}
                      className={`w-8 h-4 rounded-md relative transition-colors cursor-pointer ${omitParticlesEnabled ? 'bg-[#2B6B4F]' : 'bg-[#DED5C9]'}`}
                      title={omitParticlesEnabled ? "Đang bật ẩn trợ từ đơn" : "Đang tắt ẩn trợ từ"}
                    >
                      <div className="absolute top-0.5 w-3 h-3 bg-white rounded-sm transition-all shadow-2xs" style={{left: omitParticlesEnabled ? '18px' : '2px'}} />
                    </button>
                </div>
                <p className="text-[10px] text-[#7C655A] leading-relaxed mb-2">
                  Tự động bỏ qua các trợ từ nối/ngữ khí khi đứng đơn lẻ (như <span className="font-bold text-[#2B1D18]">地</span> thành "địa", <span className="font-bold text-[#2B1D18]">了</span> thành "liễu"), giúp câu văn Vietphrase mượt mà, không bị chèn âm Hán Việt thô. Từ ghép như <em>địa cầu</em>, <em>tìm hiểu</em> vẫn dịch bình thường.
                </p>

                {omitParticlesEnabled && (
                  <div className="space-y-2 pt-1.5 border-t border-[#EFE9DE]">
                    <div className="flex flex-wrap gap-1.5 items-center">
                      {omittedList.map(particle => {
                        const info = DEFAULT_OMITTED_PARTICLES.find(p => p.char === particle);
                        return (
                          <span 
                            key={particle} 
                            title={info ? info.note : particle}
                            className="inline-flex items-center gap-1 bg-amber-50 border border-[#8F5E24]/30 px-1.5 py-0.5 rounded-md text-[11px] text-[#2B1D18] hover:bg-amber-100/70 transition-colors"
                          >
                            <span className="font-serif-sc font-bold text-xs">{particle}</span>
                            {info && <span className="text-[9px] text-[#7C655A] font-medium">({info.hanViet})</span>}
                            <button
                              type="button"
                              onClick={() => handleRemoveParticle(particle)}
                              className="text-[#7C655A] hover:text-red-700 font-bold ml-0.5 leading-none px-0.5"
                              title={`Bỏ ẩn từ ${particle}`}
                            >
                              ×
                            </button>
                          </span>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[9px] text-[#7C655A] italic">Đã cài sẵn trọn bộ {DEFAULT_OMITTED_PARTICLES.length} hư từ chuẩn (có 的, 之, 地, 了, 着...)</span>
                      <button
                        type="button"
                        onClick={handleResetDefaultParticles}
                        className="text-[9.5px] text-[#5C4338] hover:text-[#2B1D18] hover:underline flex items-center gap-1 font-semibold cursor-pointer"
                        title={`Khôi phục lại danh sách ${DEFAULT_OMITTED_PARTICLES.length} trợ từ chuẩn`}
                      >
                        <RefreshCw size={10} /> Khôi phục danh sách chuẩn
                      </button>
                    </div>

                    <div className="flex gap-1.5 items-center pt-1">
                      <input
                        type="text"
                        value={newParticleInput}
                        onChange={(e) => setNewParticleInput(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') handleAddParticle(); }}
                        placeholder="Thêm trợ từ muốn ẩn nếu có..."
                        className="flex-1 bg-[#FBF9F4] border border-[#DED5C9] rounded-lg px-2 py-1 text-xs text-[#2B1D18] outline-none focus:border-[#8F5E24] font-serif-sc placeholder:text-[#B5A89F]"
                      />
                      <button
                        type="button"
                        onClick={handleAddParticle}
                        disabled={!newParticleInput.trim()}
                        className="px-2.5 py-1 bg-[#2B1D18] hover:bg-[#3B2821] disabled:opacity-40 text-[#F3D598] rounded-lg text-xs font-bold transition-colors cursor-pointer"
                      >
                        + Thêm
                      </button>
                    </div>
                  </div>
                )}
             </div>

             {/* CLOUD SYNC SECTION */}
             <div className="border-t border-[#DED5C9] pt-3">
             <label className="block text-[10px] font-bold text-[#5C4338] uppercase tracking-wider mb-1.5 flex items-center gap-1"><Settings size={12} className="text-[#8F5E24]"/> Đồng bộ Đám mây</label>

             {/* Auto Sync Toggle */}
             <div className="flex items-center justify-between bg-[#FFFEFA] border border-[#DED5C9] p-2 rounded-lg mb-2">
                 <div className="flex items-center gap-2">
                   <RefreshCw size={14} className={autoSync ? "text-[#2B6B4F] animate-spin-slow" : "text-[#9C8A80]"} />
                   <span className="text-xs font-medium text-[#2B1D18]">Tự động đồng bộ</span>
                 </div>
                 <button 
                   onClick={() => setAutoSync(!autoSync)}
                   className={`w-8 h-4 rounded-md relative transition-colors cursor-pointer ${autoSync ? 'bg-[#2B6B4F]' : 'bg-[#DED5C9]'}`}
                 >
                   <div className="absolute top-0.5 w-3 h-3 bg-white rounded-sm transition-all shadow-2xs" style={{left: autoSync ? '18px' : '2px'}} />
                 </button>
               </div>
               
               {!isSignedIn && <div className="text-[10px] text-red-700 mt-1">Đăng nhập để đồng bộ dữ liệu.</div>}
             </div>

             {/* BULK IMPORT & OVERWRITE SECTION */}
             <div className="border-t border-[#DED5C9] pt-3 mt-3">
                <label className="block text-[10px] font-bold text-[#5C4338] uppercase tracking-wider mb-1.5 flex items-center gap-1"><FileText size={12} className="text-[#8F5E24]"/> Import hàng loạt / Ghi đè từ Excel</label>
                <textarea
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder="Dán từ Excel vào đây:&#10;Cột 1: Tiếng Trung&#10;Cột 2: Tiếng Việt (hoặc Trung = Việt)&#10;Cột 3: Loại từ (tùy chọn)"
                  className="w-full h-24 text-[10px] p-2 border border-[#DED5C9] rounded-lg bg-[#FFFEFA] text-[#2B1D18] outline-none resize-none mb-1.5 focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24] placeholder:text-[#B5A89F]"
                />
                <div className="flex gap-1.5">
                  <button 
                    onClick={() => {
                      if (!bulkText.trim()) return;
                      const lines = bulkText.split('\n');
                      const newItems: CustomTerm[] = [];
                      lines.forEach(line => {
                        if (!line.trim()) return;
                        let parts: string[] = [];
                        
                        if (line.includes('\t')) {
                          parts = line.split('\t');
                        } else if (line.includes(' = ')) {
                          parts = line.split(' = ');
                        } else if (line.includes('=')) {
                          parts = line.split('=');
                        } else if (/\s{2,}/.test(line)) {
                          parts = line.split(/\s{2,}/);
                        } else {
                          const match = line.match(/^(\S+)\s+(.+)$/);
                          if (match) parts = [match[1], match[2]];
                        }
                        
                        if (parts.length >= 2) {
                          let termIdx = 0;
                          let meaningIdx = 1;
                          let catIdx = 2;
                          
                          if (/^\d+$/.test(parts[0].trim()) && parts.length >= 3) {
                            termIdx = 1;
                            meaningIdx = 2;
                            catIdx = 3;
                          }
                          
                          const termStr = parts[termIdx]?.trim();
                          const meaningStr = parts[meaningIdx]?.trim();
                          const categoryStr = parts[catIdx] ? parts[catIdx].trim() : undefined;
                          
                          if (termStr && meaningStr) {
                            vietphraseEngine.addCustomTerm(termStr, meaningStr);
                            newItems.push({
                              id: Date.now().toString() + Math.random().toString(36).substring(2, 6),
                              novelId: currentNovelId || '',
                              term: termStr,
                              meaning: meaningStr,
                              category: (categoryStr && categoryStr !== "Chưa phân loại") ? categoryStr : undefined
                            });
                          }
                        }
                      });
                      if (newItems.length > 0) {
                          // Ghi đè tuyệt đối theo term
                          const termsMap = new Map<string, CustomTerm>();
                          currentNovelTerms.forEach(t => termsMap.set(t.term.trim(), t));
                          newItems.forEach(t => termsMap.set(t.term.trim(), t));
                          const updated = Array.from(termsMap.values());
                          onUpdateTerms(updated);
                          setBulkText('');
                          setSyncMessage({ type: 'success', text: `Đã nạp và cập nhật ${newItems.length} từ vựng!` });
                          setTimeout(() => setSyncMessage(null), 3000);
                      } else {
                          setSyncMessage({ type: 'error', text: 'Không tìm thấy dòng từ vựng hợp lệ nào!' });
                          setTimeout(() => setSyncMessage(null), 3000);
                      }
                    }}
                   className="flex-1 bg-[#2B1D18] text-[#F3D598] text-[10px] py-1.5 rounded-lg hover:bg-[#3B2821] transition-colors font-semibold"
                 >
                   + Thêm nối tiếp
                 </button>

                 <button 
                   onClick={async () => {
                     if (!bulkText.trim()) return;
                     if (!window.confirm(`Bạn có chắc chắn muốn GHI ĐÈ TOÀN BỘ từ vựng của bộ truyện này bằng danh sách vừa dán?\n(Tất cả từ cũ của bộ truyện này sẽ được thay thế bằng danh sách mới)`)) {
                       return;
                     }
                     
                     const lines = bulkText.split('\n');
                     const parsedItems: CustomTerm[] = [];
                     const seen = new Set<string>();

                     lines.forEach((line, index) => {
                       if (!line.trim()) return;
                       let parts: string[] = [];
                       
                       if (line.includes('\t')) {
                         parts = line.split('\t');
                       } else if (line.includes(' = ')) {
                         parts = line.split(' = ');
                       } else if (line.includes('=')) {
                         parts = line.split('=');
                       } else if (/\s{2,}/.test(line)) {
                         parts = line.split(/\s{2,}/);
                       } else {
                         const match = line.match(/^(\S+)\s+(.+)$/);
                         if (match) parts = [match[1], match[2]];
                       }
                       
                       if (parts.length >= 2) {
                         let termIdx = 0;
                         let meaningIdx = 1;
                         let catIdx = 2;
                         
                         if (/^\d+$/.test(parts[0].trim()) && parts.length >= 3) {
                           termIdx = 1;
                           meaningIdx = 2;
                           catIdx = 3;
                         }
                         
                         const termStr = parts[termIdx]?.trim();
                         const meaningStr = parts[meaningIdx]?.trim();
                         const categoryStr = parts[catIdx] ? parts[catIdx].trim() : undefined;
                         
                         if (termStr && meaningStr && !seen.has(termStr.toLowerCase())) {
                           seen.add(termStr.toLowerCase());
                           parsedItems.push({
                             id: `t_${Date.now()}_${index}_${Math.random().toString(36).substring(2, 5)}`,
                             novelId: currentNovelId || '',
                             term: termStr,
                             meaning: meaningStr,
                             category: (categoryStr && categoryStr !== "Chưa phân loại") ? categoryStr : undefined
                           });
                         }
                       }
                     });

                     if (parsedItems.length === 0) {
                       setSyncMessage({ type: 'error', text: 'Không tìm thấy dòng từ vựng hợp lệ nào!' });
                       setTimeout(() => setSyncMessage(null), 3000);
                       return;
                     }

                     onUpdateTerms(parsedItems);
                     
                     if (isSignedIn && currentNovelId) {
                       try {
                         await overwriteFirestoreData('vocab', currentNovelId, parsedItems);
                       } catch (err) {
                         console.error("Overwrite Cloud failed:", err);
                       }
                     }

                     setBulkText('');
                     setSyncMessage({ type: 'success', text: `Đã ghi đè thành công ${parsedItems.length} từ vào kho!` });
                     setTimeout(() => setSyncMessage(null), 4000);
                   }}
                   className="flex-1 bg-red-700 text-white text-[10px] py-1.5 rounded-lg hover:bg-red-800 transition-colors font-bold shadow-2xs"
                   title="Thay thế toàn bộ từ vựng hiện có của bộ truyện bằng các từ vừa dán"
                 >
                   Ghi đè toàn bộ
                 </button>
                </div>
             </div>
          </div>
      

)} 
      {/* Sync Buttons */}
      {!showSettings && (
          <div className="px-2.5 py-2 border-b border-[#DED5C9] flex flex-col gap-1.5 bg-[#EFE9DE]">
             <div className="flex gap-2 justify-center">
                <button onClick={() => handlePullFromCloud(false)} disabled={isSyncing || !isSignedIn} className="flex-1 flex items-center justify-center gap-1 text-[10px] font-semibold uppercase bg-[#FFFEFA] border border-[#DED5C9] text-[#2B1D18] py-1 rounded-lg hover:bg-[#F3EEE5] shadow-2xs disabled:opacity-50 transition-colors">
                   {isSyncing ? <Loader2 className="animate-spin" size={12} /> : <Download size={12} className="text-[#8F5E24]" />} Tải về
                </button>
                <button onClick={() => handlePushToCloud(false)} disabled={isSyncing || !isSignedIn} className="flex-1 flex items-center justify-center gap-1 text-[10px] font-semibold uppercase bg-[#FFFEFA] border border-[#DED5C9] text-[#2B6B4F] py-1 rounded-lg hover:bg-emerald-50 shadow-2xs disabled:opacity-50 transition-colors">
                   {isSyncing ? <Loader2 className="animate-spin" size={12} /> : <Upload size={12} />} Đẩy lên
                </button>
             </div>
          </div>
      )}
      
      
      {syncMessage && (
         <div className={`px-2 py-1 text-[10px] text-center font-semibold ${syncMessage.type === 'success' ? 'bg-emerald-50 text-[#2B6B4F]' : 'bg-red-50 text-red-700'} transition-all`}>
            {syncMessage.text}
         </div>
      )}
      {/* Search Bar */}
      <div className="px-2.5 py-1.5 border-b border-[#DED5C9] bg-[#EFE9DE] sticky top-0 z-10">
        <div className="relative">
          <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9C8A80]" />
          <input 
            type="text" 
            placeholder="Tìm kiếm..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-7 pr-6 py-1 text-xs bg-[#FFFEFA] border border-[#DED5C9] rounded-lg focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24] outline-none transition-all text-[#2B1D18] placeholder:text-[#B5A89F]"
          />
          {searchTerm && (
            <button 
              onClick={() => setSearchTerm('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7C655A] hover:text-[#2B1D18]"
            >
              <X size={10} />
            </button>
          )}
          
        </div>
      </div>

      {/* Table Content */}
      <div className="flex-1 overflow-y-auto bg-[#FFFEFA]">
        <table className="w-full text-left border-collapse">
          <thead className="bg-[#F3EEE5] sticky top-0 z-10 border-b border-[#DED5C9]">
            <tr>
              <th className="py-1 px-1.5 text-[10px] font-bold text-[#5C4338] uppercase tracking-wider w-1/2 border-r border-[#DED5C9]">Trung</th>
              <th className="py-1 px-1.5 text-[10px] font-bold text-[#5C4338] uppercase tracking-wider w-1/2">Việt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFE9DE] bg-[#FFFEFA]">
            {filteredTerms.length === 0 ? (
              <tr>
                <td colSpan={2} className="py-8 text-center text-xs text-[#9C8A80] italic">
                  {searchTerm ? 'Không tìm thấy kết quả' : 'Chưa có dữ liệu'}
                </td>
              </tr>
            ) : (
              filteredTerms.map((item) => {
                const isEditing = editingId === item.id;
                if (isEditing) {
                  return (
                    <tr key={item.id} className="bg-amber-50/90 border-y-2 border-[#8F5E24] transition-colors">
                      <td className="py-1 px-1 text-[11px] align-top border-r border-[#DED5C9]">
                        <input
                          type="text"
                          autoFocus
                          value={editTerm}
                          onChange={(e) => setEditTerm(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveEdit(item.id);
                            if (e.key === 'Escape') handleCancelEdit();
                          }}
                          placeholder="Từ Trung..."
                          className="w-full text-[11px] font-serif-sc font-bold px-1 py-0.5 border border-[#8F5E24] rounded-md bg-[#FFFEFA] text-[#2B1D18] outline-none shadow-2xs"
                        />
                      </td>
                      <td className="py-1 px-1 text-[11px] align-top relative pb-1.5 pr-1">
                        <input
                          type="text"
                          value={editMeaning}
                          onChange={(e) => setEditMeaning(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveEdit(item.id);
                            if (e.key === 'Escape') handleCancelEdit();
                          }}
                          placeholder="Nghĩa Việt..."
                          className="w-full text-[11px] font-medium px-1 py-0.5 border border-[#8F5E24] rounded-md bg-[#FFFEFA] text-[#2B1D18] outline-none shadow-2xs mb-1"
                        />
                        <div className="flex items-center justify-between gap-1 mt-0.5">
                          <select
                            value={editCategory}
                            onChange={(e) => {
                              if (e.target.value === '__new__') {
                                const custom = prompt("Nhập phân loại mới:");
                                if (custom?.trim()) setEditCategory(custom.trim());
                              } else {
                                setEditCategory(e.target.value);
                              }
                            }}
                            className="text-[9px] px-1 bg-[#FFFEFA] text-[#5C4338] border border-[#DED5C9] rounded-md cursor-pointer max-w-[105px] truncate focus:outline-none focus:ring-1 focus:ring-[#8F5E24] py-0.5"
                          >
                            <option value="">Chưa phân loại</option>
                            {allCategories.map(cat => (
                              <option key={cat} value={cat}>{cat}</option>
                            ))}
                            <option value="__new__" className="text-[#8F5E24] font-bold">+ Thêm mới...</option>
                          </select>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleSaveEdit(item.id)}
                              className="px-1.5 py-0.5 bg-[#2B1D18] text-[#F3D598] rounded-md text-[9px] font-bold flex items-center gap-0.5 hover:bg-[#3B2821] shadow-2xs cursor-pointer"
                              title="Lưu thay đổi (Enter)"
                            >
                              <Check size={10} /> Lưu
                            </button>
                            <button
                              onClick={handleCancelEdit}
                              className="px-1.5 py-0.5 bg-[#EFE9DE] text-[#5C4338] rounded-md text-[9px] font-bold flex items-center gap-0.5 hover:bg-[#DED5C9] cursor-pointer"
                              title="Hủy (Esc)"
                            >
                              <X size={10} /> Hủy
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr 
                    key={item.id} 
                    onDoubleClick={() => handleStartEdit(item)}
                    className="group hover:bg-[#F6F2EA] transition-colors cursor-pointer"
                    title="Nhấp đúp hoặc bấm nút cây bút để sửa"
                  >
                    <td className="py-1 px-1.5 text-[11px] font-serif-sc font-medium text-[#2B1D18] align-top relative border-r border-[#EFE9DE] leading-tight">
                       {item.term}
                    </td>
                    <td className="py-1 px-1.5 text-[11px] text-[#4A332B] align-top relative leading-tight pb-2 pr-12">
                       <span className="font-medium text-[#5C4338] block">{item.meaning}</span>
                       
                       {/* Category Dropdown (Google Sheets Style) */}
                       <div className="mt-0.5">
                         <select
                           value={item.category || ''}
                           onChange={(e) => {
                             if (e.target.value === '__new__') {
                               const custom = prompt("Nhập phân loại mới:");
                               if (custom?.trim()) {
                                 handleUpdateCategory(item.id, custom.trim());
                               }
                             } else {
                               handleUpdateCategory(item.id, e.target.value);
                             }
                           }}
                           className="text-[9px] px-1 bg-[#EFE9DE] text-[#5C4338] border border-[#DED5C9] rounded-md cursor-pointer max-w-[120px] truncate focus:outline-none focus:ring-1 focus:ring-[#8F5E24] py-0"
                         >
                           <option value="">Chưa phân loại</option>
                           {allCategories.map(cat => (
                             <option key={cat} value={cat}>{cat}</option>
                           ))}
                           <option value="__new__" className="text-[#8F5E24] font-bold">+ Thêm mới...</option>
                         </select>
                       </div>

                       {/* Action Buttons: Sửa & Xóa */}
                       <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-all z-10">
                         <button
                            onClick={(e) => { e.stopPropagation(); handleStartEdit(item); }}
                            className="p-1 bg-[#FFFEFA] shadow-2xs border border-[#DED5C9] rounded-md text-[#7C655A] hover:text-[#2B1D18] hover:bg-[#EFE9DE] transition-all cursor-pointer"
                            title="Sửa từ này"
                         >
                            <Pencil size={10} />
                         </button>
                         <button
                            onClick={(e) => { e.stopPropagation(); handleDelete(item.id); }}
                            className="p-1 bg-[#FFFEFA] shadow-2xs border border-[#DED5C9] rounded-md text-[#9C8A80] hover:text-red-700 hover:bg-red-50 transition-all cursor-pointer"
                            title="Xóa"
                         >
                            <Trash2 size={10} />
                         </button>
                       </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Add New */}
      <div className="p-2 border-t border-[#DED5C9] bg-[#EFE9DE] space-y-1.5">
         <div className="flex gap-1.5">
            <input
                type="text"
                placeholder="Từ gốc"
                value={newTerm}
               
                onChange={(e) => setNewTerm(e.target.value)}
                className={`w-1/2 px-1.5 py-1 text-[11px] bg-[#FFFEFA] border border-[#DED5C9] rounded-md outline-none focus:border-[#8F5E24] font-serif-sc text-[#2B1D18] placeholder:text-[#B5A89F]`}
            />
            <input
               type="text"
               placeholder="Nghĩa TV"
               value={newMeaning}
              
               onChange={(e) => setNewMeaning(e.target.value)}
               onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
               className={`w-1/2 px-1.5 py-1 text-[11px] bg-[#FFFEFA] border border-[#DED5C9] rounded-md outline-none focus:border-[#8F5E24] text-[#2B1D18] placeholder:text-[#B5A89F]`}
            />
         </div>
         <div className="flex gap-1 items-center">
            {isCreatingCat ? (
              <div className="flex gap-1 items-center w-full">
                <input
                  type="text"
                  placeholder="Tên phân loại mới..."
                  value={newCatInput}
                  onChange={(e) => setNewCatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (newCatInput.trim()) setCategoryVal(newCatInput.trim());
                      setIsCreatingCat(false);
                    }
                  }}
                  className="w-full text-[10px] px-1.5 py-1 border border-[#DED5C9] rounded-md outline-none focus:border-[#8F5E24] bg-[#FFFEFA] text-[#2B1D18]"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newCatInput.trim()) setCategoryVal(newCatInput.trim());
                    setIsCreatingCat(false);
                  }}
                  className="px-2 py-1 bg-[#2B1D18] text-[#F3D598] rounded-md text-[10px] font-bold hover:bg-[#3B2821]"
                >
                  Lưu
                </button>
                <button
                  type="button"
                  onClick={() => setIsCreatingCat(false)}
                  className="px-2 py-1 bg-[#DED5C9] text-[#2B1D18] rounded-md text-[10px] font-bold hover:bg-[#D0C5B6]"
                >
                  Hủy
                </button>
              </div>
            ) : (
              <select
                 value={categoryVal}
                 onChange={(e) => {
                   if (e.target.value === "__new__") {
                     setIsCreatingCat(true);
                     setNewCatInput("");
                   } else {
                     setCategoryVal(e.target.value);
                   }
                 }}
                 className={`w-full text-[10px] px-1.5 py-1 border border-[#DED5C9] rounded-md outline-none focus:border-[#8F5E24] bg-[#FFFEFA] text-[#4A332B] cursor-pointer`}
              >
                 <option value="">-- Chọn phân loại --</option>
                 {allCategories.map(cat => (
                   <option key={cat} value={cat}>{cat}</option>
                 ))}
                 <option value="__new__" className="text-[#8F5E24] font-bold">+ Thêm phân loại mới...</option>
              </select>
            )}
         </div>
         <button 
            onClick={handleAdd}
            disabled={!newTerm.trim() || !newMeaning.trim()}
            className="w-full bg-[#2B1D18] text-[#F3D598] py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-[#3B2821] disabled:opacity-45 flex justify-center items-center gap-1 shadow-xs transition-colors"
         >
            <Plus size={11} /> Thêm
         </button>
      </div>
    </div>
  );
};
