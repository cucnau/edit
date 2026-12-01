import React, { useState, useMemo, useEffect } from 'react';
import { Chapter, CustomTerm } from '../types';
import { X, Search, BookOpen, Trash2, RotateCcw, Calendar, CheckSquare, Square, FolderDown, Edit2, Check, AlertCircle, Clock, Archive } from 'lucide-react';
import { vietphraseEngine } from '../services/vietphraseService';
import JSZip from 'jszip';

interface ChapterArchiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  chapters: Chapter[];
  customTerms: CustomTerm[];
  onSelectChapter: (chapter: Chapter) => void;
  onMoveToTrash: (id: string) => void;
  onRestoreFromTrash: (id: string) => void;
  onPermanentDeleteChapter: (id: string) => void;
  onRenameChapter: (id: string, newName: string) => void;
  onClearAll: () => void;
  onEmptyTrash: () => void;
}

export const ChapterArchiveModal: React.FC<ChapterArchiveModalProps> = ({
  isOpen,
  onClose,
  chapters,
  customTerms,
  onSelectChapter,
  onMoveToTrash,
  onRestoreFromTrash,
  onPermanentDeleteChapter,
  onRenameChapter,
  onClearAll,
  onEmptyTrash
}) => {
  const [activeTab, setActiveTab] = useState<'active' | 'trash'>('active');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [showZipOptions, setShowZipOptions] = useState(false);
  const [optExportTable, setOptExportTable] = useState(true);
  const [optExportParallel, setOptExportParallel] = useState(false);
  const [optExportEdit, setOptExportEdit] = useState(false);

  // Tách biệt chương hoạt động và chương trong thùng rác
  const activeChapters = useMemo(() => {
    return (chapters || []).filter(c => !c.deletedAt);
  }, [chapters]);

  const trashChapters = useMemo(() => {
    return (chapters || []).filter(c => !!c.deletedAt);
  }, [chapters]);

  // Khởi tạo chọn tất cả theo tab hoạt động
  useEffect(() => {
    if (isOpen && activeTab === 'active') {
      setSelectedIds(new Set(activeChapters.map(c => c.id)));
    } else {
      setSelectedIds(new Set());
    }
  }, [isOpen, activeTab, activeChapters.length]);

  // Lọc theo tìm kiếm và tab hiện tại
  const filteredChapters = useMemo(() => {
    const list = activeTab === 'active' ? activeChapters : trashChapters;
    return list.filter(c => {
      const name = (c.name || '').toLowerCase();
      const source = (c.inputText || '').toLowerCase();
      const natural = (c.result?.naturalTranslation || '').toLowerCase();
      return name.includes(searchTerm.toLowerCase()) || 
             source.includes(searchTerm.toLowerCase()) || 
             natural.includes(searchTerm.toLowerCase());
    }).sort((a, b) => (b.deletedAt || b.timestamp) - (a.deletedAt || a.timestamp));
  }, [activeTab, activeChapters, trashChapters, searchTerm]);

  // Toggle chọn 1 chương
  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
  };

  // Toggle chọn tất cả
  const toggleSelectAll = () => {
    const visibleIds = filteredChapters.map(c => c.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every(id => selectedIds.has(id));
    
    const next = new Set(selectedIds);
    if (allSelected) {
      visibleIds.forEach(id => next.delete(id));
    } else {
      visibleIds.forEach(id => next.add(id));
    }
    setSelectedIds(next);
  };

  // Sửa tên
  const startEditing = (c: Chapter) => {
    setEditingId(c.id);
    setEditingName(c.name);
  };

  const saveNameEdit = (id: string) => {
    const trimmed = editingName.trim();
    if (trimmed) {
      onRenameChapter(id, trimmed);
    }
    setEditingId(null);
  };

  const handleExportZipClick = () => {
    const selectedChapters = activeChapters.filter(c => selectedIds.has(c.id));
    if (selectedChapters.length === 0) return;
    setShowZipOptions(true);
  };

  // Xuất file ZIP
  const performExportZip = async () => {
    const selectedChapters = activeChapters.filter(c => selectedIds.has(c.id));
    if (selectedChapters.length === 0) return;

    if (!optExportTable && !optExportParallel && !optExportEdit) {
      alert("Vui lòng chọn ít nhất một định dạng tải về!");
      return;
    }

    setIsExporting(true);
    setShowZipOptions(false);

    try {
      const zip = new JSZip();

      const customMap = new Map<string, string>();
      customTerms.forEach(t => {
        if (t.term && t.meaning) {
          customMap.set(t.term.trim(), t.meaning.trim());
        }
      });

      selectedChapters.forEach(chapter => {
        if (!chapter.result?.segments || chapter.result.segments.length === 0) return;

        let fileWithExt = chapter.name.trim();
        if (!fileWithExt.endsWith('.doc') && !fileWithExt.endsWith('.docx')) {
          fileWithExt += '.doc';
        }

        // 1. Dạng bảng
        if (optExportTable) {
          let tableRowsHtml = "";
          chapter.result.segments.forEach(seg => {
            const cleanSource = (seg.source || '').trim();
            const cleanNatural = (seg.natural || '').trim();
            const cleanDeepl = (seg.deepl || '').trim();
            const cleanQuick = (vietphraseEngine.translate(cleanSource, customMap) || '').trim();

            if (!cleanSource && !cleanNatural) return;

            tableRowsHtml += `
              <tr>
                <td style="border: 1px solid #D7CCC8; padding: 8px; vertical-align: top; font-family: 'SimSun', serif; font-size: 11pt; background-color: #FFFDF7; width: 22%;">${cleanSource}</td>
                <td style="border: 1px solid #D7CCC8; padding: 8px; vertical-align: top; font-family: 'Times New Roman', serif; font-size: 10.5pt; color: #8D6E63; width: 23%;">${cleanQuick}</td>
                <td style="border: 1px solid #D7CCC8; padding: 8px; vertical-align: top; font-family: 'Times New Roman', serif; font-size: 10.5pt; color: #A1887F; width: 23%;">${cleanDeepl}</td>
                <td style="border: 1px solid #D7CCC8; padding: 8px; vertical-align: top; font-family: 'Times New Roman', serif; font-size: 11pt; color: #3E2723; width: 32%;">${cleanNatural}</td>
              </tr>
            `;
          });

          const htmlContent = `
            <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
            <head>
              <meta charset="utf-8">
              <title>${chapter.name}</title>
              <style>
                body { font-family: "Times New Roman", Times, serif; font-size: 11pt; color: #333333; }
                table { border-collapse: collapse; width: 100%; margin-top: 15px; }
                th { background-color: #EFEBE9; color: #3E2723; border: 1px solid #D7CCC8; padding: 10px 8px; font-weight: bold; text-align: left; font-size: 11pt; }
              </style>
            </head>
            <body>
              <table>
                <thead>
                  <tr>
                    <th style="width: 22%; background-color: #EFEBE9; color: #3E2723; border: 1px solid #D7CCC8;">Raw</th>
                    <th style="width: 23%; background-color: #EFEBE9; color: #3E2723; border: 1px solid #D7CCC8;">Vietphrase</th>
                    <th style="width: 23%; background-color: #EFEBE9; color: #3E2723; border: 1px solid #D7CCC8;">DeepL</th>
                    <th style="width: 32%; background-color: #EFEBE9; color: #3E2723; border: 1px solid #D7CCC8;">Edit</th>
                  </tr>
                </thead>
                <tbody>
                  ${tableRowsHtml}
                </tbody>
              </table>
            </body>
            </html>
          `;

          const content = '\ufeff' + htmlContent;
          zip.file(`Bản đối chiếu dạng bảng/${fileWithExt}`, content);
        }

        // 2. Song ngữ
        if (optExportParallel) {
          const parallelHtmlContent = `
            <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
            <head>
              <meta charset="utf-8">
              <title>${chapter.name}</title>
              <style>
                body { font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.6; color: #333333; }
                p.raw { color: #8D6E63; font-family: "SimSun", serif; font-size: 11pt; margin: 0 0 4px 0; }
                p.edit { color: #3E2723; font-weight: bold; margin: 0 0 16px 0; }
              </style>
            </head>
            <body>
              ${chapter.result.segments.map(seg => {
                const raw = (seg.source || '').trim();
                const edit = (seg.natural || '').trim();
                if (!raw && !edit) return '';
                return `<p class="raw">${raw}</p><p class="edit">${edit}</p>`;
              }).join('')}
            </body>
            </html>
          `;
          zip.file(`Song ngữ (Edit & Raw)/${fileWithExt}`, '\ufeff' + parallelHtmlContent);
        }

        // 3. Chỉ Edit
        if (optExportEdit) {
          const editHtmlContent = `
            <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
            <head>
              <meta charset="utf-8">
              <title>${chapter.name}</title>
              <style>
                body { font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.6; color: #3E2723; }
                p { margin: 0 0 12px 0; }
              </style>
            </head>
            <body>
              ${chapter.result.segments.map(seg => {
                const edit = (seg.natural || '').trim();
                if (!edit) return '';
                return `<p>${edit}</p>`;
              }).join('')}
            </body>
            </html>
          `;
          zip.file(`Bản tinh chỉnh (Chỉ Edit)/${fileWithExt}`, '\ufeff' + editHtmlContent);
        }
      });

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Bo_chuong_dich_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error("Lỗi xuất file ZIP", e);
      alert("Đã xảy ra lỗi khi tạo file ZIP. Vui lòng thử lại!");
    } finally {
      setIsExporting(false);
    }
  };

  if (!isOpen) return null;

  const visibleIds = filteredChapters.map(c => c.id);
  const allSelected = visibleIds.length > 0 && visibleIds.every(id => selectedIds.has(id));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1B110D]/55 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[#FFFEFA] rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[85vh] border border-[#DED5C9]">
        
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#3D2922] flex flex-wrap justify-between items-center gap-3 bg-[#2B1D18] text-[#FBF6EC]">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#3B2821] border border-[#5A4238] flex items-center justify-center text-[#F3D598]">
                <Archive size={16} />
              </div>
              <h2 className="font-editorial text-lg font-bold tracking-tight text-[#FBF6EC]">Quản Lý Kho Chương</h2>
            </div>

            {/* Tab chuyển đổi giữa Kho chương và Thùng rác */}
            <div className="flex bg-[#1F1410] p-0.5 rounded-lg border border-[#4D372F]">
              <button
                onClick={() => { setActiveTab('active'); setSearchTerm(''); }}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer tabular-nums ${
                  activeTab === 'active' 
                    ? 'bg-[#F3D598] text-[#2B1D18] shadow-xs' 
                    : 'text-[#C8BCB3] hover:text-[#FBF6EC]'
                }`}
              >
                <BookOpen size={13} />
                <span>Kho lưu trữ ({activeChapters.length})</span>
              </button>
              <button
                onClick={() => { setActiveTab('trash'); setSearchTerm(''); }}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer tabular-nums ${
                  activeTab === 'trash' 
                    ? 'bg-[#8F5E24] text-[#FBF6EC] shadow-xs' 
                    : 'text-[#C8BCB3] hover:text-[#FBF6EC]'
                }`}
              >
                <Trash2 size={13} />
                <span>Thùng rác ({trashChapters.length})</span>
              </button>
            </div>
          </div>

          <button 
            onClick={onClose}
            className="text-[#C8BCB3] hover:text-[#FBF6EC] hover:bg-[#3B2821] p-1.5 rounded-lg transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Toolbar */}
        <div className="p-3.5 border-b border-[#DED5C9] bg-[#EFE9DE] flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9C8A80]" />
            <input 
              type="text" 
              placeholder={activeTab === 'active' ? "Tìm trong kho lưu trữ..." : "Tìm trong thùng rác..."} 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 text-xs bg-[#FFFEFA] border border-[#DED5C9] rounded-lg focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24] outline-none transition-all text-[#2B1D18] placeholder:text-[#B5A89F]"
            />
          </div>

          {activeTab === 'active' ? (
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                onClick={toggleSelectAll}
                className="flex items-center gap-1.5 text-xs font-semibold text-[#4A332B] hover:text-[#2B1D18] bg-[#FFFEFA] border border-[#DED5C9] hover:border-[#8F5E24]/50 px-3 py-1.5 rounded-lg transition-all cursor-pointer tabular-nums"
              >
                {allSelected ? <CheckSquare size={14} className="text-[#8F5E24]" /> : <Square size={14} />}
                <span>Chọn tất cả ({selectedIds.size}/{activeChapters.length})</span>
              </button>
              
              <button
                onClick={handleExportZipClick}
                disabled={selectedIds.size === 0 || isExporting}
                className={`flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all shadow-2xs tabular-nums ${
                  selectedIds.size > 0 && !isExporting
                    ? 'bg-[#2B1D18] text-[#F3D598] hover:bg-[#3B2821] cursor-pointer'
                    : 'bg-[#E5DDD2] text-[#9C8A80] border border-[#DED5C9] cursor-not-allowed'
                }`}
              >
                <FolderDown size={14} />
                <span>{isExporting ? 'Đang tạo ZIP...' : `Tải ZIP (${selectedIds.size} file)`}</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <span className="text-[11px] text-[#7C655A] italic">
                Tự động xóa vĩnh viễn sau 30 ngày
              </span>
            </div>
          )}
        </div>

        {/* Info Tip */}
        {activeTab === 'active' ? (
          <div className="bg-[#FBF9F4] px-5 py-2 border-b border-[#DED5C9] flex items-center gap-2 text-xs text-[#5C4338]">
            <AlertCircle size={14} className="text-[#8F5E24] shrink-0" />
            <span>Lưu trữ vĩnh viễn trên máy và Cloud. Khi xóa, chương sẽ được chuyển vào <strong>Thùng rác</strong> trong 30 ngày để bạn có thể khôi phục bất cứ lúc nào.</span>
          </div>
        ) : (
          <div className="bg-amber-50/70 px-5 py-2 border-b border-amber-200/80 flex items-center gap-2 text-xs text-amber-900">
            <Clock size={14} className="text-[#8F5E24] shrink-0" />
            <span>Các chương trong thùng rác sẽ được lưu giữ tối đa <strong>30 ngày</strong>. Bạn có thể bấm "Khôi phục" để đưa chương trở lại kho lưu trữ.</span>
          </div>
        )}

        {/* Chapter List */}
        <div className="flex-1 overflow-y-auto p-4 bg-[#F6F2EA] space-y-2">
          {filteredChapters.length === 0 ? (
            <div className="text-center py-16 text-[#9C8A80] italic text-xs">
              {activeTab === 'active' 
                ? (searchTerm ? 'Không tìm thấy chương nào phù hợp.' : 'Kho chương trống. Hãy lưu chương từ phần kết quả dịch!')
                : (searchTerm ? 'Không có chương phù hợp trong thùng rác.' : 'Thùng rác đang trống.')
              }
            </div>
          ) : (
            filteredChapters.map(c => {
              const isSelected = selectedIds.has(c.id);
              const isEditing = editingId === c.id;

              // Tính số ngày còn lại trong thùng rác
              const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
              const elapsed = Date.now() - (c.deletedAt || Date.now());
              const daysLeft = Math.max(0, Math.ceil((THIRTY_DAYS_MS - elapsed) / (24 * 60 * 60 * 1000)));

              return (
                <div 
                  key={c.id} 
                  className={`flex items-center justify-between p-3 rounded-xl border transition-all ${
                    activeTab === 'trash'
                      ? 'bg-[#FFFEFA] border-amber-200/90 hover:border-[#8F5E24]/60'
                      : isSelected 
                        ? 'bg-[#FFFEFA] border-[#8F5E24] shadow-sm ring-1 ring-[#8F5E24]/25' 
                        : 'bg-[#FFFEFA] border-[#DED5C9] hover:border-[#8F5E24]/50 hover:shadow-2xs'
                  }`}
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0 pr-4">
                    {/* Checkbox (Chỉ hiện trong tab Kho lưu trữ) */}
                    {activeTab === 'active' && (
                      <button 
                        onClick={() => toggleSelect(c.id)}
                        className="text-[#2B1D18] hover:scale-105 transition-transform shrink-0 cursor-pointer"
                      >
                        {isSelected ? <CheckSquare size={18} className="text-[#8F5E24]" /> : <Square size={18} className="text-[#B5A89F]" />}
                      </button>
                    )}

                    {/* Content info */}
                    <div className="flex-1 min-w-0">
                      {isEditing && activeTab === 'active' ? (
                        <div className="flex items-center gap-1.5">
                          <input 
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveNameEdit(c.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            className="bg-[#FBF9F4] border border-[#8F5E24] rounded-md px-2 py-0.5 text-xs text-[#2B1D18] font-bold outline-none flex-1 max-w-sm focus:ring-1 focus:ring-[#8F5E24]"
                            autoFocus
                          />
                          <button 
                            onClick={() => saveNameEdit(c.id)}
                            className="bg-[#2B1D18] text-[#F3D598] p-1 rounded-md hover:bg-[#3B2821] transition-colors cursor-pointer"
                          >
                            <Check size={12} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className={`font-bold text-xs truncate ${activeTab === 'trash' ? 'text-[#5C4338]' : 'text-[#2B1D18]'}`}>
                            {c.name}
                          </span>
                          {activeTab === 'active' && (
                            <button 
                              onClick={() => startEditing(c)}
                              className="text-[#9C8A80] hover:text-[#2B1D18] transition-colors p-0.5 cursor-pointer"
                              title="Sửa tên chương"
                            >
                              <Edit2 size={11} />
                            </button>
                          )}
                          {activeTab === 'trash' && (
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border tabular-nums ${
                              daysLeft <= 3 
                                ? 'bg-red-50 text-red-700 border-red-200' 
                                : 'bg-amber-50 text-[#8F5E24] border-[#8F5E24]/30'
                            }`}>
                              Còn {daysLeft} ngày
                            </span>
                          )}
                        </div>
                      )}
                      
                      <div className="flex items-center gap-2.5 mt-1 text-[10px] text-[#7C655A] tabular-nums">
                        <span className="flex items-center gap-1">
                          <Calendar size={10} />
                          {activeTab === 'trash' && c.deletedAt ? (
                            <span>Đã xóa: {new Date(c.deletedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</span>
                          ) : (
                            <span>Lưu lúc: {new Date(c.timestamp).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</span>
                          )}
                        </span>
                        <span>•</span>
                        {(() => {
                          const segs = c.result?.segments || [];
                          const visibleIndices: number[] = [];
                          segs.forEach((s, sIdx) => {
                            if ((s.source || '').trim() || (s.natural || '').trim() || (s.quick || '').trim() || (s.deepl || '').trim()) {
                              visibleIndices.push(sIdx);
                            }
                          });
                          const completedSet = new Set(c.completedSegments || []);
                          const doneCount = visibleIndices.filter(sIdx => completedSet.has(sIdx)).length;
                          return (
                            <>
                              <span>{visibleIndices.length} đoạn edit</span>
                              {doneCount > 0 && (
                                <>
                                  <span>•</span>
                                  <span className="text-[#2B6B4F] font-semibold bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-200">
                                    Đã làm {doneCount}/{visibleIndices.length}
                                  </span>
                                </>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {activeTab === 'active' ? (
                      <>
                        <button
                          onClick={() => {
                            if (window.confirm(`Bạn có chắc chắn muốn nạp và tiếp tục sửa "${c.name}"? Bản nháp hiện tại của bạn sẽ được thay thế bằng chương này.`)) {
                              onSelectChapter(c);
                            }
                          }}
                          className="flex items-center gap-1 text-[10px] font-bold text-[#2B1D18] bg-[#EFE9DE] hover:bg-[#E3DBD0] border border-[#DED5C9] px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                          title="Nạp vào editor để edit tiếp"
                        >
                          <RotateCcw size={11} className="text-[#8F5E24]" />
                          <span>Sửa tiếp</span>
                        </button>
                        
                        <button
                          onClick={() => {
                            if (window.confirm(`Chuyển chương "${c.name}" vào thùng rác? (Bạn có thể khôi phục lại bất cứ lúc nào trong vòng 30 ngày)`)) {
                              onMoveToTrash(c.id);
                            }
                          }}
                          className="text-[#9C8A80] hover:text-red-700 p-1.5 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                          title="Chuyển vào thùng rác"
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => onRestoreFromTrash(c.id)}
                          className="flex items-center gap-1 text-[10px] font-bold text-[#2B6B4F] hover:text-emerald-950 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-lg border border-emerald-200 transition-colors cursor-pointer"
                          title="Khôi phục lại vào Kho lưu trữ"
                        >
                          <RotateCcw size={11} />
                          <span>Khôi phục</span>
                        </button>

                        <button
                          onClick={() => {
                            if (window.confirm(`CẢNH BÁO: Xóa vĩnh viễn chương "${c.name}"? Hành động này sẽ không thể khôi phục lại được nữa!`)) {
                              onPermanentDeleteChapter(c.id);
                            }
                          }}
                          className="flex items-center gap-1 text-[10px] font-bold text-red-700 hover:text-red-900 bg-red-50 hover:bg-red-100 px-2 py-1 rounded-lg border border-red-200 transition-colors cursor-pointer"
                          title="Xóa vĩnh viễn ngay lập tức"
                        >
                          <Trash2 size={11} />
                          <span>Xóa vĩnh viễn</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 border-t border-[#DED5C9] bg-[#EFE9DE] flex justify-between items-center">
          {activeTab === 'active' ? (
            <>
              <span className="text-xs text-[#7C655A] font-semibold tabular-nums">Tổng cộng: {activeChapters.length} chương lưu trữ</span>
              {activeChapters.length > 0 && (
                <button 
                  onClick={() => {
                    if (window.confirm("Chuyển TOÀN BỘ chương trong kho vào Thùng rác? (Bạn vẫn có 30 ngày để khôi phục)")) {
                      onClearAll();
                    }
                  }}
                  className="text-[#8F5E24] text-[10px] font-bold bg-[#FFFEFA] hover:bg-amber-50 px-2.5 py-1.5 rounded-lg transition-colors flex items-center gap-1 border border-[#DED5C9] cursor-pointer"
                >
                  <Trash2 size={12} /> Chuyển tất cả vào thùng rác
                </button>
              )}
            </>
          ) : (
            <>
              <span className="text-xs text-[#7C655A] font-semibold tabular-nums">Thùng rác: {trashChapters.length} chương</span>
              {trashChapters.length > 0 && (
                <button 
                  onClick={() => {
                    if (window.confirm("CẢNH BÁO NGUY HIỂM: Bạn có chắc chắn muốn DỌN SẠCH THÙNG RÁC? Toàn bộ chương trong thùng rác sẽ bị XÓA VĨNH VIỄN không thể khôi phục!")) {
                      onEmptyTrash();
                    }
                  }}
                  className="text-red-700 hover:text-white hover:bg-red-700 text-[10px] font-bold bg-red-50 px-2.5 py-1.5 rounded-lg transition-colors flex items-center gap-1 border border-red-200 cursor-pointer"
                >
                  <Trash2 size={12} /> Dọn sạch thùng rác
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {showZipOptions && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#1B110D]/55 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#FFFEFA] rounded-2xl border border-[#DED5C9] shadow-2xl w-full max-w-md overflow-hidden transform animate-in zoom-in-95 duration-150">
            <div className="px-5 py-3.5 border-b border-[#3D2922] bg-[#2B1D18] flex justify-between items-center text-[#FBF6EC]">
              <div className="flex items-center gap-2 font-editorial font-bold text-base">
                <FolderDown size={16} className="text-[#F3D598]" />
                <span>Cấu hình tải bộ chương ZIP</span>
              </div>
              <button onClick={() => setShowZipOptions(false)} className="text-[#C8BCB3] hover:text-[#FBF6EC] hover:bg-[#3B2821] p-1 rounded-lg transition-colors cursor-pointer">
                <X size={16} />
              </button>
            </div>
            
            <div className="p-5 space-y-4 bg-[#F6F2EA]">
              <p className="text-xs text-[#5C4338] font-medium leading-relaxed">
                Hệ thống sẽ nén <strong>{selectedIds.size} chương đã chọn</strong> thành một file ZIP duy nhất. Bạn muốn lấy các định dạng tài liệu Word nào?
              </p>

              <div className="space-y-2.5 bg-[#FFFEFA] p-3.5 rounded-xl border border-[#DED5C9]">
                <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-[#2B1D18]">
                  <input 
                    type="checkbox" 
                    checked={optExportTable}
                    onChange={(e) => setOptExportTable(e.target.checked)}
                    className="w-4 h-4 rounded text-[#2B1D18] focus:ring-[#8F5E24] cursor-pointer accent-[#2B1D18]" 
                  />
                  <span>1. Bản đối chiếu 4 cột (Raw - Vietphrase - DeepL - Edit)</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-[#2B1D18]">
                  <input 
                    type="checkbox" 
                    checked={optExportParallel}
                    onChange={(e) => setOptExportParallel(e.target.checked)}
                    className="w-4 h-4 rounded text-[#2B1D18] focus:ring-[#8F5E24] cursor-pointer accent-[#2B1D18]" 
                  />
                  <span>2. Bản song ngữ song hành (Edit & Raw)</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-[#2B1D18]">
                  <input 
                    type="checkbox" 
                    checked={optExportEdit}
                    onChange={(e) => setOptExportEdit(e.target.checked)}
                    className="w-4 h-4 rounded text-[#2B1D18] focus:ring-[#8F5E24] cursor-pointer accent-[#2B1D18]" 
                  />
                  <span>3. Bản tinh chỉnh hoàn thiện (Chỉ Edit sạch)</span>
                </label>
              </div>
            </div>

            <div className="bg-[#EFE9DE] px-5 py-3 border-t border-[#DED5C9] flex justify-end gap-2">
              <button
                onClick={() => setShowZipOptions(false)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#5C4338] hover:bg-[#E3DBD0] transition-all cursor-pointer"
              >
                Hủy
              </button>
              <button
                onClick={performExportZip}
                disabled={!optExportTable && !optExportParallel && !optExportEdit}
                className="px-4 py-1.5 rounded-lg bg-[#2B1D18] hover:bg-[#3B2821] text-[#F3D598] text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <FolderDown size={14} />
                <span>Bắt đầu tải ZIP</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
