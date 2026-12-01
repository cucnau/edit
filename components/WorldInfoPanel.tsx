
import React, { useState, useEffect, useRef } from 'react';
import { Character, Relationship } from '../types';
import { Users, Network, Plus, Trash2, Search, Settings, Save, Download, Upload, Loader2, RefreshCw, Pencil, Check, X } from 'lucide-react';
import { syncFirestoreData, deleteFirestoreDoc } from '../services/firestoreService';
import { auth } from '../services/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { vietphraseEngine } from '../services/vietphraseService';
import { getScopedStorageItem, setScopedStorageItem } from '../services/storageScope';

interface WorldInfoPanelProps {
  currentNovelId: string;
  characters: Character[];
  onUpdateCharacters: (chars: Character[]) => void;
  relationships: Relationship[];
  onUpdateRelationships: (rels: Relationship[]) => void;
  notes: string;
  onUpdateNotes: (notes: string) => void;
  sheetUrl: string;
  onUpdateSheetUrl: (url: string) => void;
}

export const WorldInfoPanel: React.FC<WorldInfoPanelProps> = ({
  currentNovelId,
  characters,
  onUpdateCharacters,
  relationships,
  onUpdateRelationships,
  notes,
  onUpdateNotes,
  sheetUrl,
  onUpdateSheetUrl
}) => {
  const [activeTab, setActiveTab] = useState<'char' | 'rel'>('char');
  const [searchTerm, setSearchTerm] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [editingCharId, setEditingCharId] = useState<string | null>(null);
  
  // Sync States
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);
  const [isSignedIn, setIsSignedIn] = useState(!!auth.currentUser);

  // Lọc chỉ lấy nhân vật & quan hệ thuộc bộ truyện hiện tại
  const currentNovelCharacters = React.useMemo(() => {
    return characters.filter(c => !currentNovelId || !c.novelId || c.novelId === currentNovelId);
  }, [characters, currentNovelId]);

  const currentNovelRelationships = React.useMemo(() => {
    return relationships.filter(r => !currentNovelId || !r.novelId || r.novelId === currentNovelId);
  }, [relationships, currentNovelId]);

  const charsRef = useRef(currentNovelCharacters);
  const relsRef = useRef(currentNovelRelationships);
  useEffect(() => {
    charsRef.current = currentNovelCharacters;
  }, [currentNovelCharacters]);
  useEffect(() => {
    relsRef.current = currentNovelRelationships;
  }, [currentNovelRelationships]);

  // Auto Sync State
  const [autoSync, setAutoSync] = useState<boolean>(() => {
    const saved = getScopedStorageItem('autoSync_world');
    return saved === null ? true : saved === 'true';
  });
  const isInitialMount = useRef(true);
  const isPullingRef = useRef(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setIsSignedIn(!!user);
    });
    return () => unsubscribe();
  }, []);

  // Fetch when novel changes
  useEffect(() => {
      if (isSignedIn && currentNovelId) {
          const timer = setTimeout(async () => {
              isPullingRef.current = true;
              try {
                await Promise.all([
                  syncData('char', 'GET', true, true),
                  syncData('rel', 'GET', true, true)
                ]);
              } finally {
                setTimeout(() => { isPullingRef.current = false; }, 500);
              }
          }, 300);
          return () => clearTimeout(timer);
      }
  }, [currentNovelId, isSignedIn]);

  // Persist autoSync preference
  useEffect(() => {
    setScopedStorageItem('autoSync_world', String(autoSync));
  }, [autoSync]);

  useEffect(() => {
    isInitialMount.current = false;
  }, []);

  // --- SYNC HANDLERS ---
  const syncData = async (type: 'char' | 'rel', action: 'GET' | 'POST', silent = false, skipLock = false) => {
    if (!isSignedIn) {
      if (!silent) {
          setSyncMessage({ type: 'error', text: 'Bạn cần đăng nhập!' });
          setShowSettings(true);
      }
      return;
    }
    if (!currentNovelId) {
      if (!silent) {
          setSyncMessage({ type: 'error', text: 'Chưa chọn truyện!' });
      }
      return;
    }
    
    if (!skipLock && isSyncing) return; // Prevent overlapping manual clicks

    setIsSyncing(true);
    if (!silent) setSyncMessage(null);
    if (action === 'GET') isPullingRef.current = true;

    try {
      if (action === 'GET') {
        const data = await syncFirestoreData<any>(type, currentNovelId, 'GET');
        
        if (type === 'char') {
          if (data.length > 0 || !silent) {
            onUpdateCharacters(data as Character[]);
          }
        } else {
          if (data.length > 0 || !silent) {
            onUpdateRelationships(data as Relationship[]);
          }
        }
        if (!silent) setSyncMessage({ type: 'success', text: `Đã tải ${data.length} mục!` });
      } else {
        if (type === 'char') {
          const toPush = currentNovelCharacters.map(c => ({ ...c, novelId: currentNovelId }));
          await syncFirestoreData<Character>(type, currentNovelId, 'POST', toPush);
        } else {
          const toPush = currentNovelRelationships.map(r => ({ ...r, novelId: currentNovelId }));
          await syncFirestoreData<Relationship>(type, currentNovelId, 'POST', toPush);
        }
        if (!silent) setSyncMessage({ type: 'success', text: 'Đã lưu lên mây!' });
        else setSyncMessage({ type: 'success', text: `Đã tự động lưu (${type === 'char' ? 'NV' : 'QH'})` });
      }
    } catch (e: any) {
      setSyncMessage({ type: 'error', text: e.message || "Lỗi đồng bộ" });
    } finally {
      setIsSyncing(false);
      if (action === 'GET') {
          setTimeout(() => { isPullingRef.current = false; }, 500);
      }
      if (silent) setTimeout(() => setSyncMessage(null), 2000);
      else setTimeout(() => setSyncMessage(null), 5000);
    }
  };

  // --- CHARACTER HANDLERS ---
  const handleAddChar = () => {
    const newChar: Character = {
      id: Date.now().toString(),
      novelId: currentNovelId || '',
      chineseName: '',
      vietName: '',
      pronouns: '',
      description: ''
    };
    onUpdateCharacters([...currentNovelCharacters, newChar]);
    setEditingCharId(newChar.id);
  };

  const updateChar = (id: string, field: keyof Character, value: string) => {
    onUpdateCharacters(currentNovelCharacters.map(c => c.id === id ? { ...c, [field]: value } : c));
  };

  const handleSaveChar = (id?: string) => {
    const target = id ? currentNovelCharacters.find(c => c.id === id) : null;
    if (target && target.chineseName && target.vietName) {
      vietphraseEngine.addCustomTerm(target.chineseName, target.vietName);
    }
    if (isSignedIn && currentNovelId) {
      const toPush = currentNovelCharacters.map(c => ({ ...c, novelId: currentNovelId }));
      syncFirestoreData<Character>('char', currentNovelId, 'POST', toPush).catch(console.error);
      setSyncMessage({ type: 'success', text: 'Đã lưu nhân vật!' });
      setTimeout(() => setSyncMessage(null), 2000);
    }
    setEditingCharId(null);
  };

  const deleteChar = (id: string) => {
    const target = currentNovelCharacters.find(c => c.id === id);
    if (target?.chineseName) {
      vietphraseEngine.removeCustomTerm(target.chineseName);
    }
    deleteFirestoreDoc('char', id, target?.chineseName);
    const updated = currentNovelCharacters.filter(c => c.id !== id);
    onUpdateCharacters(updated);
    if (isSignedIn && currentNovelId) {
      syncFirestoreData<Character>('char', currentNovelId, 'POST', updated).catch(console.error);
    }
  };

  // --- RELATIONSHIP HANDLERS ---
  const handleAddRel = () => {
    const newRel: Relationship = {
      id: Date.now().toString(),
      novelId: currentNovelId || '',
      charA: '',
      charB: '',
      callAtoB: '',
      callBtoA: '',
      note: ''
    };
    onUpdateRelationships([...currentNovelRelationships, newRel]);
  };

  const updateRel = (id: string, field: keyof Relationship, value: string) => {
    onUpdateRelationships(currentNovelRelationships.map(r => r.id === id ? { ...r, [field]: value } : r));
  };

  const deleteRel = (id: string) => {
    deleteFirestoreDoc('rel', id);
    const updated = currentNovelRelationships.filter(r => r.id !== id);
    onUpdateRelationships(updated);
    if (isSignedIn && currentNovelId) {
      syncFirestoreData<Relationship>('rel', currentNovelId, 'POST', updated).catch(console.error);
    }
  };

  // --- RENDER HELPERS ---
  
  // Group relationships by Character A
  const getGroupedRelationships = () => {
    const sorted = [...currentNovelRelationships].sort((a, b) => a.charA.localeCompare(b.charA));
    const groups: { [key: string]: Relationship[] } = {};
    
    sorted.forEach(rel => {
      const key = rel.charA.trim() || '(Chưa nhập tên)';
      if (!groups[key]) groups[key] = [];
      groups[key].push(rel);
    });

    return groups;
  };

  const filteredCharacters = currentNovelCharacters.filter(c => 
    c.chineseName.toLowerCase().includes(searchTerm.toLowerCase()) || 
    c.vietName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="flex flex-col h-full bg-[#EFE9DE] border-l border-[#DED5C9] w-[360px] shrink-0 transition-all">
      
      {/* Tab Header */}
      <div className="flex border-b border-[#DED5C9] bg-[#F3EEE5]">
        <button
          onClick={() => setActiveTab('char')}
          className={`flex-1 py-2 text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors ${
            activeTab === 'char' ? 'bg-[#FFFEFA] text-[#2B1D18] border-b-2 border-[#8F5E24]' : 'text-[#7C655A] hover:bg-[#E3DBD0]/60'
          }`}
        >
          <Users size={12} /> Nhân Vật
        </button>
        <button
          onClick={() => setActiveTab('rel')}
          className={`flex-1 py-2 text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors ${
            activeTab === 'rel' ? 'bg-[#FFFEFA] text-[#2B1D18] border-b-2 border-[#8F5E24]' : 'text-[#7C655A] hover:bg-[#E3DBD0]/60'
          }`}
        >
          <Network size={12} /> Quan Hệ
        </button>
      </div>
      
      {/* Universal Settings/Message Bar */}
      {(activeTab === 'char' || activeTab === 'rel') && (
        <div className="bg-[#F6F2EA] border-b border-[#DED5C9]">
           {showSettings ? (
             <div className="p-2.5 animate-in slide-in-from-top-2">
                 {/* Auto Sync Toggle */}
                 <div className="flex items-center justify-between bg-[#FFFEFA] border border-[#DED5C9] p-1.5 rounded-lg">
                   <div className="flex items-center gap-2">
                     <RefreshCw size={12} className={autoSync ? "text-[#2B6B4F] animate-spin-slow" : "text-[#9C8A80]"} />
                     <span className="text-[10px] font-medium text-[#5C4338]">Tự động đồng bộ</span>
                   </div>
                   <button 
                     onClick={() => setAutoSync(!autoSync)}
                     className={`w-7 h-3.5 rounded-full relative transition-colors ${autoSync ? 'bg-green-500' : 'bg-[#D7CCC8]'}`}
                   >
                     <div className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${autoSync ? 'left-4' : 'left-0.5'}`} style={{left: autoSync ? '16px' : '2px'}} />
                   </button>
                 </div>
                 {!isSignedIn && <div className="text-[10px] text-red-500 mt-1">Đăng nhập để đồng bộ dữ liệu.</div>}
                 
                 {/* BULK IMPORT */}
                 <div className="mt-2 pt-2 border-t border-[#D7CCC8]">
                   <label className="block text-[10px] font-bold text-[#5D4037] mb-1">
                     Import {activeTab === 'char' ? 'Nhân vật' : 'Quan hệ'} (từ Excel)
                   </label>
                   <textarea
                     value={bulkText}
                     onChange={(e) => setBulkText(e.target.value)}
                     placeholder={activeTab === 'char' 
                       ? "Trung \t Việt \t Ngôi xưng \t Chi tiết" 
                       : "NV A \t NV B \t A gọi B \t B gọi A \t Ghi chú"}
                     className="w-full h-16 text-[10px] p-1 border border-[#D7CCC8] rounded bg-white outline-none resize-none mb-1"
                   />
                   <button 
                     onClick={() => {
                       if (!bulkText.trim() || !currentNovelId) return;
                       const lines = bulkText.split('\n');
                       const getParts = (line: string) => {
                          let p = line.split('\t');
                          if (p.length < 2) p = line.split('|');
                          if (p.length < 2) p = line.split(' = ');
                          if (p.length < 2) p = line.split(/\s{2,}/);
                          if (p.length < 2) {
                              const match = line.match(/^(\S+)\s+(.+)$/);
                              if (match) p = [match[1], match[2]];
                          }
                          return p;
                       };
                       if (activeTab === 'char') {
                         const newItems: Character[] = [];
                         lines.forEach(line => {
                           if (!line.trim()) return;
                           const p = getParts(line);
                           if (p.length >= 2) {
                             newItems.push({
                               id: Date.now().toString() + Math.random().toString(),
                               novelId: currentNovelId,
                               chineseName: p[0]?.trim() || '',
                               vietName: p[1]?.trim() || '',
                               pronouns: p[2]?.trim() || '',
                               description: p.slice(3).join(' ').trim()
                             });
                           }
                         });
                         onUpdateCharacters([...currentNovelCharacters, ...newItems]);
                         setSyncMessage({ type: 'success', text: `Đã thêm ${newItems.length} NV!` });
                       } else {
                         const newItems: Relationship[] = [];
                         lines.forEach(line => {
                           if (!line.trim()) return;
                           const p = getParts(line);
                           if (p.length >= 2) {
                             newItems.push({
                               id: Date.now().toString() + Math.random().toString(),
                               novelId: currentNovelId,
                               charA: p[0]?.trim() || '',
                               charB: p[1]?.trim() || '',
                               callAtoB: p[2]?.trim() || '',
                               callBtoA: p[3]?.trim() || '',
                               note: p.slice(4).join(' ').trim()
                             });
                           }
                         });
                         onUpdateRelationships([...currentNovelRelationships, ...newItems]);
                         setSyncMessage({ type: 'success', text: `Đã thêm ${newItems.length} QH!` });
                       }
                       setBulkText('');
                       setTimeout(() => setSyncMessage(null), 3000);
                     }}
                     className="w-full bg-[#5D4037] text-white text-[10px] py-1 rounded hover:bg-[#4E342E] transition-colors"
                   >
                     Thêm vào
                   </button>
                 </div>
             </div>
           ) : null}

           {syncMessage && (
               <div className={`px-2 py-0.5 text-[10px] font-bold text-center ${syncMessage.type === 'success' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'} transition-all`}>
                  {syncMessage.text}
               </div>
           )}
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-hidden bg-[#FFFEFA] flex flex-col">
        
        {/* --- CHARACTER TAB --- */}
        {activeTab === 'char' && (
          <>
            <div className="p-1.5 border-b border-[#DED5C9] bg-[#EFE9DE] flex gap-2 sticky top-0 z-20 items-center">
               <div className="relative flex-1">
                  <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-[#9C8A80]" />
                  <input 
                    type="text" 
                    placeholder="Tìm nhân vật..." 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-7 pr-2 py-1 text-[10.5px] bg-[#FFFEFA] border border-[#DED5C9] rounded-lg text-[#2B1D18] placeholder:text-[#B5A89F] focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24] outline-none h-7 transition-colors"
                  />
               </div>
               
               {/* Sync Tools */}
               <div className="flex items-center gap-0.5 border-l border-[#DED5C9] pl-1">
                  <button onClick={() => setShowSettings(!showSettings)} className={`p-1.5 rounded-lg hover:bg-[#E3DBD0] text-[#5C4338]`} title="Cài đặt đồng bộ">
                     <Settings size={13} />
                  </button>
                  <button onClick={() => syncData('char', 'GET')} disabled={isSyncing || !isSignedIn} className="p-1.5 text-[#5C4338] hover:text-[#2B1D18] hover:bg-[#E3DBD0] rounded-lg disabled:opacity-50" title="Tải từ Cloud">
                     {isSyncing ? <Loader2 className="animate-spin" size={13} /> : <Download size={13} />}
                  </button>
                  <button onClick={() => syncData('char', 'POST')} disabled={isSyncing || !isSignedIn} className="p-1.5 text-[#2B6B4F] hover:bg-emerald-50 rounded-lg disabled:opacity-50" title="Lưu lên Cloud">
                     {isSyncing ? <Loader2 className="animate-spin" size={13} /> : <Upload size={13} />}
                  </button>
               </div>

               <button onClick={handleAddChar} className="bg-[#2B1D18] text-[#F3D598] px-2.5 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 hover:bg-[#3B2821] ml-0.5 shadow-2xs h-7">
                  <Plus size={11} />
               </button>
            </div>
            
            <div className="flex-1 overflow-auto bg-[#FFFEFA]">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#F3EEE5] sticky top-0 z-10 text-[9.5px] font-bold text-[#5C4338] uppercase border-b border-[#DED5C9]">
                  <tr>
                    <th className="py-1 px-1.5 w-[20%] border-r border-[#DED5C9]">Trung</th>
                    <th className="py-1 px-1.5 w-[25%] border-r border-[#DED5C9]">Tên Việt</th>
                    <th className="py-1 px-1.5 w-[15%] border-r border-[#DED5C9]">Ngôi 3</th>
                    <th className="py-1 px-1.5 w-[40%]">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="bg-[#FFFEFA] divide-y divide-[#EFE9DE]">
                  {filteredCharacters.map(char => {
                    const isEditing = editingCharId === char.id;
                    return (
                      <tr 
                        key={char.id} 
                        onDoubleClick={() => setEditingCharId(char.id)}
                        className={`hover:bg-[#FBF9F4] group transition-colors ${isEditing ? 'bg-amber-50/70 ring-1 ring-inset ring-[#8F5E24]/35' : ''}`}
                        title="Nhấp đúp hoặc bấm cây bút để sửa thông tin nhân vật"
                      >
                        <td className="p-0 border-r border-[#EFEBE9] align-top">
                          <input 
                            type="text" 
                            value={char.chineseName} 
                            onFocus={() => setEditingCharId(char.id)}
                            onChange={(e) => updateChar(char.id, 'chineseName', e.target.value)} 
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveChar(char.id);
                              if (e.key === 'Escape') setEditingCharId(null);
                            }}
                            onBlur={() => handleSaveChar(char.id)}
                            className="w-full text-[10px] font-serif-sc px-1 py-0.5 outline-none bg-transparent focus:bg-white focus:ring-1 focus:ring-[#8D6E63] rounded-xs leading-tight h-full min-h-[22px] transition-all" 
                            placeholder="周随" 
                          />
                        </td>
                        <td className="p-0 border-r border-[#EFEBE9] align-top">
                          <input 
                            type="text" 
                            value={char.vietName} 
                            onFocus={() => setEditingCharId(char.id)}
                            onChange={(e) => updateChar(char.id, 'vietName', e.target.value)} 
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveChar(char.id);
                              if (e.key === 'Escape') setEditingCharId(null);
                            }}
                            onBlur={() => handleSaveChar(char.id)}
                            className="w-full text-[10px] font-bold text-[#3E2723] px-1 py-0.5 outline-none bg-transparent focus:bg-white focus:ring-1 focus:ring-[#8D6E63] rounded-xs leading-tight h-full min-h-[22px] transition-all" 
                            placeholder="Chu Tùy" 
                          />
                        </td>
                        <td className="p-0 border-r border-[#EFEBE9] align-top">
                          <input 
                            type="text" 
                            value={char.pronouns} 
                            onFocus={() => setEditingCharId(char.id)}
                            onChange={(e) => updateChar(char.id, 'pronouns', e.target.value)} 
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveChar(char.id);
                              if (e.key === 'Escape') setEditingCharId(null);
                            }}
                            onBlur={() => handleSaveChar(char.id)}
                            className="w-full text-[10px] px-1 py-0.5 outline-none bg-transparent focus:bg-white focus:ring-1 focus:ring-[#8D6E63] rounded-xs leading-tight h-full min-h-[22px] transition-all" 
                            placeholder="cậu" 
                          />
                        </td>
                        <td className="p-0 align-top relative pr-12">
                          <textarea 
                            value={char.description} 
                            onFocus={() => setEditingCharId(char.id)}
                            onChange={(e) => {
                              updateChar(char.id, 'description', e.target.value);
                              e.target.style.height = 'auto';
                              e.target.style.height = e.target.scrollHeight + 'px';
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setEditingCharId(null);
                            }}
                            onBlur={() => handleSaveChar(char.id)}
                            ref={(el) => {
                              if (el) {
                                el.style.height = 'auto';
                                el.style.height = el.scrollHeight + 'px';
                              }
                            }}
                            className="w-full text-[10px] px-1 py-0.5 outline-none bg-transparent focus:bg-white focus:ring-1 focus:ring-[#8D6E63] rounded-xs resize-none overflow-hidden min-h-[22px] leading-tight transition-all" 
                            placeholder="..." 
                            rows={1} 
                          />
                          {/* Action Buttons */}
                          <div className="absolute top-0.5 right-0.5 flex items-center gap-0.5 z-10">
                            {isEditing ? (
                              <>
                                <button 
                                  onClick={() => handleSaveChar(char.id)} 
                                  className="p-1 bg-[#5D4037] text-white rounded text-[9px] font-bold flex items-center hover:bg-[#3E2723] shadow-xs cursor-pointer"
                                  title="Lưu (Enter)"
                                >
                                  <Check size={9} />
                                </button>
                                <button 
                                  onClick={() => setEditingCharId(null)} 
                                  className="p-1 bg-white border border-[#D7CCC8] rounded text-[#5D4037] hover:bg-[#EFEBE9] shadow-xs cursor-pointer"
                                  title="Đóng (Esc)"
                                >
                                  <X size={9} />
                                </button>
                              </>
                            ) : (
                              <button 
                                onClick={(e) => { e.stopPropagation(); setEditingCharId(char.id); }} 
                                className="p-1 bg-white border border-[#D7CCC8] shadow-xs rounded text-[#8D6E63] hover:text-[#3E2723] hover:bg-[#EFEBE9] opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                                title="Sửa nhân vật"
                              >
                                <Pencil size={9} />
                              </button>
                            )}
                            <button 
                              onClick={(e) => { e.stopPropagation(); deleteChar(char.id); }} 
                              className="p-1 bg-white border border-[#D7CCC8] shadow-xs rounded text-[#BCAAA4] hover:text-[#D32F2F] hover:bg-[#FFEBEE] opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                              title="Xóa nhân vật"
                            >
                              <Trash2 size={9} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredCharacters.length === 0 && (
                     <tr><td colSpan={4} className="py-4 text-center text-[10px] text-[#BCAAA4]">Chưa có nhân vật</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* --- RELATIONSHIP TAB --- */}
        {activeTab === 'rel' && (
          <>
            <div className="p-1.5 border-b border-[#DED5C9] bg-[#EFE9DE] flex justify-end sticky top-0 z-20 items-center gap-1">
               {/* Sync Tools */}
               <div className="flex items-center gap-0.5 border-r border-[#DED5C9] pr-1 mr-0.5">
                  <button onClick={() => setShowSettings(!showSettings)} className={`p-1.5 rounded-lg hover:bg-[#E3DBD0] text-[#5C4338]`} title="Cài đặt đồng bộ">
                     <Settings size={13} />
                  </button>
                  <button onClick={() => syncData('rel', 'GET')} disabled={isSyncing || !isSignedIn} className="p-1.5 text-[#5C4338] hover:text-[#2B1D18] hover:bg-[#E3DBD0] rounded-lg disabled:opacity-50" title="Tải từ Cloud">
                     {isSyncing ? <Loader2 className="animate-spin" size={13} /> : <Download size={13} />}
                  </button>
                  <button onClick={() => syncData('rel', 'POST')} disabled={isSyncing || !isSignedIn} className="p-1.5 text-[#2B6B4F] hover:bg-emerald-50 rounded-lg disabled:opacity-50" title="Lưu lên Cloud">
                     {isSyncing ? <Loader2 className="animate-spin" size={13} /> : <Upload size={13} />}
                  </button>
               </div>

               <button onClick={handleAddRel} className="bg-[#2B1D18] text-[#F3D598] px-2.5 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 hover:bg-[#3B2821] shadow-2xs h-7">
                  <Plus size={11} /> Thêm QH
               </button>
            </div>
            <div className="flex-1 overflow-auto bg-[#FFFEFA]">
               <table className="w-full text-left border-collapse">
                <thead className="bg-[#F3EEE5] sticky top-0 z-10 text-[9.5px] font-bold text-[#5C4338] uppercase border-b border-[#DED5C9]">
                  <tr>
                    <th className="py-1 px-1.5 w-[20%] border-r border-[#DED5C9] text-center">A</th>
                    <th className="py-1 px-1.5 w-[20%] border-r border-[#DED5C9]">B</th>
                    <th className="py-1 px-1.5 w-[25%] border-r border-[#DED5C9] text-center">Xưng hô</th>
                    <th className="py-1 px-1.5 w-[35%]">Note</th>
                  </tr>
                </thead>
                <tbody className="bg-[#FFFEFA] divide-y divide-[#EFE9DE]">
                  {Object.entries(getGroupedRelationships()).map(([charA, rels]) => (
                    <React.Fragment key={charA}>
                       {rels.map((rel, index) => (
                         <tr key={rel.id} className="hover:bg-[#FBF9F4] group border-b border-[#EFE9DE]">
                           {/* Rowspan logic for Char A */}
                           {index === 0 && (
                             <td className="p-0 border-r border-[#DED5C9] bg-[#F3EEE5] align-top text-center" rowSpan={rels.length}>
                                <textarea 
                                  value={rel.charA} 
                                  onChange={(e) => updateRel(rel.id, 'charA', e.target.value)} 
                                  className="w-full text-[10px] font-bold text-center bg-transparent outline-none placeholder:text-[#B5A89F] text-[#2B1D18] h-full min-h-[2rem] py-0.5 resize-none overflow-hidden leading-tight" 
                                  placeholder="Tên A" 
                                />
                             </td>
                           )}
                           
                           <td className="p-0 border-r border-[#EFEBE9] align-top">
                              <input type="text" value={rel.charB} onChange={(e) => updateRel(rel.id, 'charB', e.target.value)} className="w-full text-[10px] font-medium text-[#4E342E] px-0.5 py-0.5 outline-none bg-transparent leading-tight h-full min-h-[2rem]" placeholder="Tên B" />
                           </td>
                           <td className="p-0 border-r border-[#EFEBE9] align-top">
                              <div className="flex flex-col h-full w-full">
                                <div className="flex items-center border-b border-[#EFEBE9] border-dashed last:border-0 h-1/2 min-h-[16px]">
                                    <span className="text-[7px] text-[#A1887F] w-4 text-center bg-[#EFEBE9]/30 h-full flex items-center justify-center select-none">A→</span>
                                    <input type="text" value={rel.callAtoB} onChange={(e) => updateRel(rel.id, 'callAtoB', e.target.value)} className="flex-1 text-[9px] text-[#5D4037] px-0.5 outline-none bg-transparent h-full leading-none" placeholder="tôi-anh" />
                                </div>
                                <div className="flex items-center h-1/2 min-h-[16px]">
                                    <span className="text-[7px] text-[#A1887F] w-4 text-center bg-[#EFEBE9]/30 h-full flex items-center justify-center select-none">B→</span>
                                    <input type="text" value={rel.callBtoA} onChange={(e) => updateRel(rel.id, 'callBtoA', e.target.value)} className="flex-1 text-[9px] text-[#795548] px-0.5 outline-none bg-transparent h-full leading-none" placeholder="tôi-cậu" />
                                </div>
                              </div>
                           </td>
                           <td className="p-0 align-top relative">
                              <textarea 
                                value={rel.note} 
                                onChange={(e) => {
                                  updateRel(rel.id, 'note', e.target.value);
                                  e.target.style.height = 'auto';
                                  e.target.style.height = e.target.scrollHeight + 'px';
                                }} 
                                ref={(el) => {
                                  if (el) {
                                    el.style.height = 'auto';
                                    el.style.height = el.scrollHeight + 'px';
                                  }
                                }}
                                className="w-full text-[10px] px-0.5 py-0.5 outline-none bg-transparent resize-none overflow-hidden min-h-[2rem] leading-tight" 
                                placeholder="..." 
                                rows={1} 
                              />
                              {/* Delete Button */}
                              <button 
                                 onClick={() => deleteRel(rel.id)} 
                                 className="absolute top-0 right-0 p-0.5 bg-white border border-[#D7CCC8] shadow-sm rounded text-[#BCAAA4] hover:text-[#D32F2F] opacity-0 group-hover:opacity-100 transition-all z-10"
                                 title="Xóa quan hệ"
                              >
                                 <Trash2 size={10} />
                              </button>
                           </td>
                         </tr>
                       ))}
                    </React.Fragment>
                  ))}
                   {relationships.length === 0 && (
                     <tr><td colSpan={4} className="py-4 text-center text-[10px] text-[#BCAAA4]">Chưa có quan hệ nào</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
