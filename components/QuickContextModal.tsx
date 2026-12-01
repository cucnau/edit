import React, { useState, useMemo, useEffect } from 'react';
import { Chapter } from '../types';
import { sortChaptersNatural } from '../services/productivityService';
import {
  X,
  BookOpen,
  Search,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  FileText,
  Columns2,
  Replace,
  Globe,
  Loader2
} from 'lucide-react';

export interface QuickReplaceParams {
  findText: string;
  replaceText: string;
  matchCase: boolean;
  targetChapterIds?: string[];
  targetSegment?: { chapterId: string; segmentIndex: number };
}

interface QuickContextModalProps {
  isOpen: boolean;
  onClose: () => void;
  chapters: Chapter[];
  currentChapterId?: string;
  currentNovelName?: string;
  onReplaceInChapters?: (params: QuickReplaceParams) => Promise<{ updatedChapters: number; replacedCount: number }>;
}

const escapeRegExp = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getChapterSegments = (chap: Chapter) => {
  if (chap.result?.segments && chap.result.segments.length > 0) {
    return chap.result.segments;
  }
  const rawLines = (chap.inputText || '').split('\n').filter(Boolean);
  const editLines = (chap.preEditedText || chap.result?.naturalTranslation || '').split('\n').filter(Boolean);
  const maxLen = Math.max(rawLines.length, editLines.length);
  const list = [];
  for (let i = 0; i < maxLen; i++) {
    list.push({
      source: rawLines[i] || '',
      natural: editLines[i] || '',
      quick: '',
      deepl: ''
    });
  }
  return list;
};

const countMatchesInText = (text: string, findText: string, matchCase: boolean): number => {
  if (!text || !findText) return 0;
  try {
    const regex = new RegExp(escapeRegExp(findText), matchCase ? 'g' : 'gi');
    const matches = text.match(regex);
    return matches ? matches.length : 0;
  } catch {
    return 0;
  }
};

export const QuickContextModal: React.FC<QuickContextModalProps> = ({
  isOpen,
  onClose,
  chapters,
  currentChapterId,
  currentNovelName,
  onReplaceInChapters
}) => {
  const [selectedChapterId, setSelectedChapterId] = useState<string>('');
  const [chapterSearch, setChapterSearch] = useState('');
  const [contentSearch, setContentSearch] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [searchAllChapters, setSearchAllChapters] = useState(true);
  const [showReplaceBar, setShowReplaceBar] = useState(false);
  const [displayMode, setDisplayMode] = useState<'edit-only' | 'bilingual'>('edit-only');
  const [copied, setCopied] = useState(false);
  const [isReplacing, setIsReplacing] = useState(false);
  const [replaceStatus, setReplaceStatus] = useState<string | null>(null);

  // Sắp xếp tự nhiên theo tên chương (Chương 1, 2, ..., 10)
  const orderedChapters = useMemo(() => {
    const active = (chapters || []).filter(c => !c.deletedAt);
    return sortChaptersNatural(active);
  }, [chapters]);

  // Mặc định chọn chương đứng ngay trước chương đang edit (chỉ reset khi vừa mở modal hoặc đổi chương đang edit)
  useEffect(() => {
    if (!isOpen) return;
    if (orderedChapters.length === 0) {
      setSelectedChapterId('');
      return;
    }

    const currentIdx = currentChapterId
      ? orderedChapters.findIndex(c => c.id === currentChapterId)
      : -1;

    if (currentIdx > 0) {
      setSelectedChapterId(orderedChapters[currentIdx - 1].id);
    } else if (currentIdx === 0 && orderedChapters.length > 1) {
      setSelectedChapterId(orderedChapters[1].id);
    } else {
      const byRecent = [...orderedChapters].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setSelectedChapterId(byRecent[0].id);
    }
    setContentSearch('');
    setReplaceText('');
    setReplaceStatus(null);
  }, [isOpen, currentChapterId]);

  // Đảm bảo selectedChapterId vẫn hợp lệ nếu danh sách chương thay đổi
  useEffect(() => {
    if (!isOpen || orderedChapters.length === 0) return;
    if (!selectedChapterId || !orderedChapters.some(c => c.id === selectedChapterId)) {
      setSelectedChapterId(orderedChapters[0].id);
    }
  }, [isOpen, orderedChapters, selectedChapterId]);

  const selectedIndex = useMemo(() => {
    return orderedChapters.findIndex(c => c.id === selectedChapterId);
  }, [orderedChapters, selectedChapterId]);

  const selectedChapter = selectedIndex >= 0 ? orderedChapters[selectedIndex] : null;

  const selectedSegments = useMemo(() => {
    if (!selectedChapter) return [];
    return getChapterSegments(selectedChapter);
  }, [selectedChapter]);

  // Tìm kiếm trên tất cả các chương
  const globalMatches = useMemo(() => {
    const q = contentSearch.trim();
    if (!q) return [];

    return orderedChapters
      .map(chap => {
        const segs = getChapterSegments(chap);
        const matchedSegments: {
          segmentIndex: number;
          source: string;
          natural: string;
          editHitCount: number;
          sourceHitCount: number;
        }[] = [];

        let chapterEditHits = 0;
        let chapterTotalHits = 0;

        segs.forEach((seg, idx) => {
          const editHitCount = countMatchesInText(seg.natural || '', q, matchCase);
          const sourceHitCount = countMatchesInText(seg.source || '', q, matchCase);
          if (editHitCount > 0 || sourceHitCount > 0) {
            chapterEditHits += editHitCount;
            chapterTotalHits += editHitCount + sourceHitCount;
            matchedSegments.push({
              segmentIndex: idx,
              source: seg.source || '',
              natural: seg.natural || '',
              editHitCount,
              sourceHitCount
            });
          }
        });

        return {
          chapter: chap,
          matchedSegments,
          chapterEditHits,
          chapterTotalHits
        };
      })
      .filter(item => item.matchedSegments.length > 0);
  }, [orderedChapters, contentSearch, matchCase]);

  const globalMatchMap = useMemo(() => {
    const map = new Map<string, { editHits: number; totalHits: number }>();
    globalMatches.forEach(item => {
      map.set(item.chapter.id, {
        editHits: item.chapterEditHits,
        totalHits: item.chapterTotalHits
      });
    });
    return map;
  }, [globalMatches]);

  const totalGlobalEditHits = useMemo(() => {
    return globalMatches.reduce((sum, m) => sum + m.chapterEditHits, 0);
  }, [globalMatches]);

  const currentChapterEditHits = useMemo(() => {
    const q = contentSearch.trim();
    if (!q || !selectedChapter) return 0;
    return selectedSegments.reduce((sum, seg) => sum + countMatchesInText(seg.natural || '', q, matchCase), 0);
  }, [selectedChapter, selectedSegments, contentSearch, matchCase]);

  const filteredList = useMemo(() => {
    const qName = chapterSearch.trim().toLowerCase();
    let list = orderedChapters;
    if (qName) {
      list = list.filter(c => (c.name || '').toLowerCase().includes(qName));
    }
    return list;
  }, [orderedChapters, chapterSearch]);

  const displayedCurrentSegments = useMemo(() => {
    const q = contentSearch.trim();
    if (!q) {
      return selectedSegments.map((seg, idx) => ({ ...seg, segmentIndex: idx }));
    }
    return selectedSegments
      .map((seg, idx) => ({ ...seg, segmentIndex: idx }))
      .filter(seg =>
        countMatchesInText(seg.natural || '', q, matchCase) > 0 ||
        countMatchesInText(seg.source || '', q, matchCase) > 0
      );
  }, [selectedSegments, contentSearch, matchCase]);

  const handleCopyChapterText = async () => {
    if (!selectedChapter) return;
    const text = selectedSegments.map(s => (s.natural || '').trim()).filter(Boolean).join('\n');
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const runReplace = async (params: Omit<QuickReplaceParams, 'findText' | 'replaceText' | 'matchCase'>) => {
    const q = contentSearch;
    if (!q || !onReplaceInChapters || isReplacing) return;
    setIsReplacing(true);
    setReplaceStatus(null);
    try {
      const res = await onReplaceInChapters({
        findText: q,
        replaceText,
        matchCase,
        ...params
      });
      if (res.replacedCount > 0) {
        setReplaceStatus(`Đã thay ${res.replacedCount} vị trí trong ${res.updatedChapters} chương.`);
      } else {
        setReplaceStatus('Không có vị trí nào khớp trong bản Edit để thay.');
      }
    } catch {
      setReplaceStatus('Có lỗi khi thay thế. Vui lòng thử lại.');
    } finally {
      setIsReplacing(false);
    }
  };

  const highlightText = (text: string, query: string) => {
    const q = query;
    if (!q.trim() || !text) return text;
    try {
      const escaped = escapeRegExp(q);
      const splitRegex = new RegExp(`(${escaped})`, matchCase ? 'g' : 'gi');
      const testRegex = new RegExp(`^${escaped}$`, matchCase ? '' : 'i');
      const parts = text.split(splitRegex);
      return parts.map((part, idx) =>
        part && testRegex.test(part) ? (
          <mark key={idx} className="bg-amber-200 text-[#3E2723] rounded-xs px-0.5 font-semibold">
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      );
    } catch {
      return text;
    }
  };

  if (!isOpen) return null;

  const isGlobalSearchView = searchAllChapters && contentSearch.trim().length > 0;
  const globalMatchedChapterIds = globalMatches
    .filter(m => m.chapterEditHits > 0)
    .map(m => m.chapter.id);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1B110D]/55 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#FFFEFA] border border-[#DED5C9] rounded-2xl shadow-2xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#2B1D18] text-[#FBF6EC] px-4 py-3 flex items-center justify-between gap-3 shrink-0 border-b border-[#3D2922]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#3B2821] border border-[#5A4238] flex items-center justify-center text-[#F3D598] shrink-0">
              <BookOpen size={16} />
            </div>
            <div className="min-w-0">
              <h2 className="font-editorial text-lg font-bold truncate text-[#FBF6EC]">Xem nhanh chương</h2>
              {currentNovelName && (
                <p className="text-[11px] text-[#C8BCB3] truncate">{currentNovelName}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#3B2821] text-[#C8BCB3] hover:text-[#FBF6EC] transition-colors cursor-pointer"
            title="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        {orderedChapters.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#7C655A] bg-[#F6F2EA]">
            <BookOpen size={36} className="opacity-40 mb-2 text-[#8F5E24]" />
            <p className="text-sm font-semibold text-[#2B1D18]">Chưa có chương nào khác trong truyện này</p>
            <p className="text-xs mt-1">Khi bạn lưu nhiều chương vào Kho chương, có thể mở đối chiếu nhanh ngay tại đây.</p>
          </div>
        ) : (
          <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
            {/* Sidebar danh sách chương (Desktop) */}
            <aside className="hidden md:flex md:w-64 lg:w-72 border-r border-[#DED5C9] bg-[#F6F2EA] flex-col shrink-0">
              <div className="p-2.5 border-b border-[#DED5C9] bg-[#EFE9DE]">
                <div className="relative flex items-center">
                  <Search size={13} className="absolute left-2.5 text-[#9C8A80] pointer-events-none" />
                  <input
                    type="text"
                    value={chapterSearch}
                    onChange={(e) => setChapterSearch(e.target.value)}
                    placeholder="Lọc tên chương..."
                    className="w-full h-8 pl-8 pr-7 text-xs rounded-lg border border-[#DED5C9] bg-[#FFFEFA] text-[#2B1D18] outline-none focus:border-[#8F5E24] placeholder:text-[#B5A89F]"
                  />
                  {chapterSearch && (
                    <button
                      type="button"
                      onClick={() => setChapterSearch('')}
                      className="absolute right-2 text-[#7C655A] hover:text-[#2B1D18]"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
                {filteredList.map(chap => {
                  const isSelected = chap.id === selectedChapterId && !isGlobalSearchView;
                  const isCurrentEditing = chap.id === currentChapterId;
                  const segCount = chap.result?.segments?.length || 0;
                  const hitInfo = contentSearch.trim() ? globalMatchMap.get(chap.id) : undefined;
                  return (
                    <button
                      key={chap.id}
                      type="button"
                      onClick={() => {
                        setSelectedChapterId(chap.id);
                        if (isGlobalSearchView) setSearchAllChapters(false);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer border ${
                        isSelected
                          ? 'bg-[#2B1D18] text-[#F3D598] border-[#2B1D18] shadow-2xs'
                          : hitInfo
                            ? 'bg-amber-50 hover:bg-amber-100/70 text-[#2B1D18] border-[#8F5E24]/35'
                            : 'bg-[#FFFEFA] hover:bg-[#EFE9DE]/60 text-[#2B1D18] border-[#DED5C9]/70 hover:border-[#DED5C9]'
                      }`}
                    >
                      <div className="font-semibold truncate flex items-center justify-between gap-1.5">
                        <span className="truncate">{chap.name}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          {hitInfo && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-[#8F5E24] text-[#FBF6EC] font-bold tabular-nums">
                              {hitInfo.totalHits} khớp
                            </span>
                          )}
                          {isCurrentEditing && (
                            <span className={`text-[9px] px-1.5 py-0.5 rounded-md font-bold ${
                              isSelected ? 'bg-[#F3D598]/20 text-[#F3D598]' : 'bg-[#EFE9DE] text-[#5C4338]'
                            }`}>
                              Đang sửa
                            </span>
                          )}
                        </div>
                      </div>
                      <div className={`text-[10px] mt-0.5 tabular-nums ${isSelected ? 'text-[#C8BCB3]' : 'text-[#7C655A]'}`}>
                        {segCount} đoạn
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Vùng đọc & tìm/thay thế */}
            <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#F6F2EA]">
              {/* Top Controls bar */}
              <div className="px-3 py-2 bg-[#F3EEE5] border-b border-[#DED5C9] flex flex-wrap items-center justify-between gap-2 shrink-0">
                {/* Mobile dropdown + Prev/Next */}
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <button
                    type="button"
                    disabled={selectedIndex <= 0}
                    onClick={() => {
                      if (selectedIndex > 0) {
                        setSelectedChapterId(orderedChapters[selectedIndex - 1].id);
                        setSearchAllChapters(false);
                      }
                    }}
                    className="p-1.5 rounded-lg border border-[#DED5C9] bg-[#FFFEFA] text-[#4A332B] hover:bg-[#EFE9DE] disabled:opacity-35 cursor-pointer shrink-0"
                    title="Chương trước"
                  >
                    <ChevronLeft size={14} />
                  </button>

                  <select
                    value={selectedChapterId}
                    onChange={(e) => {
                      setSelectedChapterId(e.target.value);
                      setSearchAllChapters(false);
                    }}
                    className="md:hidden flex-1 min-w-0 h-8 px-2 rounded-lg border border-[#DED5C9] bg-[#FFFEFA] text-xs font-bold text-[#2B1D18] outline-none"
                  >
                    {orderedChapters.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name}{c.id === currentChapterId ? ' (Đang sửa)' : ''}
                      </option>
                    ))}
                  </select>

                  <div className="hidden md:block font-editorial font-bold text-sm sm:text-base text-[#2B1D18] truncate px-1">
                    {isGlobalSearchView
                      ? `Tìm trên tất cả ${orderedChapters.length} chương`
                      : (selectedChapter?.name || 'Chọn chương')}
                  </div>

                  <button
                    type="button"
                    disabled={selectedIndex < 0 || selectedIndex >= orderedChapters.length - 1}
                    onClick={() => {
                      if (selectedIndex >= 0 && selectedIndex < orderedChapters.length - 1) {
                        setSelectedChapterId(orderedChapters[selectedIndex + 1].id);
                        setSearchAllChapters(false);
                      }
                    }}
                    className="p-1.5 rounded-lg border border-[#DED5C9] bg-[#FFFEFA] text-[#4A332B] hover:bg-[#EFE9DE] disabled:opacity-35 cursor-pointer shrink-0"
                    title="Chương tiếp theo"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>

                {/* Mode toggle + Copy + Toggle Replace */}
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <div className="flex bg-[#E5DDD2] p-0.5 rounded-lg border border-[#DED5C9]">
                    <button
                      type="button"
                      onClick={() => setDisplayMode('edit-only')}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                        displayMode === 'edit-only' ? 'bg-[#FFFEFA] text-[#2B1D18] shadow-2xs' : 'text-[#5C4338]'
                      }`}
                      title="Chỉ xem bản Edit"
                    >
                      <FileText size={12} />
                      <span className="hidden sm:inline">Chỉ Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDisplayMode('bilingual')}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                        displayMode === 'bilingual' ? 'bg-[#FFFEFA] text-[#2B1D18] shadow-2xs' : 'text-[#5C4338]'
                      }`}
                      title="Xem đối chiếu Raw và Edit"
                    >
                      <Columns2 size={12} />
                      <span className="hidden sm:inline">Song ngữ</span>
                    </button>
                  </div>

                  {onReplaceInChapters && (
                    <button
                      type="button"
                      onClick={() => setShowReplaceBar(prev => !prev)}
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                        showReplaceBar
                          ? 'bg-[#2B1D18] text-[#F3D598] border-[#2B1D18]'
                          : 'bg-[#FFFEFA] hover:bg-[#EFE9DE] text-[#2B1D18] border-[#DED5C9]'
                      }`}
                      title="Bật/tắt thanh thay thế nhanh"
                    >
                      <Replace size={12} />
                      <span>Thay thế</span>
                    </button>
                  )}

                  {!isGlobalSearchView && (
                    <button
                      type="button"
                      onClick={handleCopyChapterText}
                      className="h-7 px-2.5 rounded-lg border border-[#DED5C9] bg-[#FFFEFA] hover:bg-[#EFE9DE] text-[#2B1D18] text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                      title="Sao chép toàn bộ bản Edit của chương này"
                    >
                      {copied ? <Check size={12} className="text-[#2B6B4F]" /> : <Copy size={12} />}
                      <span className="hidden sm:inline">{copied ? 'Đã chép' : 'Chép'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Search & Replace Bar */}
              <div className="px-3 py-2 bg-[#EFE9DE]/80 border-b border-[#DED5C9] space-y-2 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex items-center flex-1 min-w-[180px]">
                    <Search size={13} className="absolute left-2.5 text-[#9C8A80] pointer-events-none" />
                    <input
                      type="text"
                      value={contentSearch}
                      onChange={(e) => {
                        setContentSearch(e.target.value);
                        setReplaceStatus(null);
                      }}
                      placeholder={searchAllChapters ? 'Tìm trong tất cả các chương...' : 'Tìm trong chương đang chọn...'}
                      className="w-full h-8 pl-8 pr-7 text-xs rounded-lg border border-[#DED5C9] bg-[#FFFEFA] text-[#2B1D18] outline-none focus:border-[#8F5E24] placeholder:text-[#B5A89F]"
                    />
                    {contentSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setContentSearch('');
                          setReplaceStatus(null);
                        }}
                        className="absolute right-2 text-[#7C655A] hover:text-[#2B1D18]"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>

                  {/* Scope toggle: All chapters vs Current chapter */}
                  <div className="flex bg-[#E5DDD2] p-0.5 rounded-lg border border-[#DED5C9] shrink-0">
                    <button
                      type="button"
                      onClick={() => setSearchAllChapters(true)}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                        searchAllChapters ? 'bg-[#2B1D18] text-[#F3D598] shadow-2xs' : 'text-[#5C4338] hover:text-[#2B1D18]'
                      }`}
                      title="Tìm kiếm trên tất cả các chương"
                    >
                      <Globe size={11} />
                      <span>Tất cả chương</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchAllChapters(false)}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                        !searchAllChapters ? 'bg-[#2B1D18] text-[#F3D598] shadow-2xs' : 'text-[#5C4338] hover:text-[#2B1D18]'
                      }`}
                      title="Chỉ tìm trong chương đang chọn"
                    >
                      <span>Chương này</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setMatchCase(prev => !prev)}
                    className={`h-7 px-2 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                      matchCase
                        ? 'bg-[#2B1D18] text-[#F3D598] border-[#2B1D18]'
                        : 'bg-[#FFFEFA] text-[#4A332B] border-[#DED5C9] hover:bg-[#EFE9DE]'
                    }`}
                    title="Phân biệt chữ HOA / thường"
                  >
                    Aa
                  </button>
                </div>

                {/* Replace input row */}
                {showReplaceBar && onReplaceInChapters && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <div className="relative flex items-center flex-1 min-w-[180px]">
                      <Replace size={13} className="absolute left-2.5 text-[#9C8A80] pointer-events-none" />
                      <input
                        type="text"
                        value={replaceText}
                        onChange={(e) => {
                          setReplaceText(e.target.value);
                          setReplaceStatus(null);
                        }}
                        placeholder="Thay thế trong bản Edit bằng..."
                        className="w-full h-8 pl-8 pr-2 text-xs rounded-lg border border-[#DED5C9] bg-[#FFFEFA] text-[#2B1D18] outline-none focus:border-[#8F5E24] placeholder:text-[#B5A89F]"
                      />
                    </div>

                    {selectedChapter && !isGlobalSearchView && (
                      <button
                        type="button"
                        disabled={!contentSearch.trim() || currentChapterEditHits === 0 || isReplacing}
                        onClick={() => runReplace({ targetChapterIds: [selectedChapter.id] })}
                        className="h-8 px-3 rounded-lg bg-[#3B2821] hover:bg-[#2B1D18] disabled:opacity-40 text-[#F3D598] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors tabular-nums"
                      >
                        {isReplacing && <Loader2 size={12} className="animate-spin" />}
                        <span>Thay chương này ({currentChapterEditHits})</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!contentSearch.trim() || globalMatchedChapterIds.length === 0 || isReplacing}
                      onClick={() => runReplace({ targetChapterIds: globalMatchedChapterIds })}
                      className="h-8 px-3 rounded-lg bg-[#2B1D18] hover:bg-[#3B2821] disabled:opacity-40 text-[#F3D598] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors tabular-nums"
                      title="Thay thế toàn bộ các vị trí khớp trong bản Edit của tất cả các chương"
                    >
                      {isReplacing && <Loader2 size={12} className="animate-spin" />}
                      <span>
                        Thay tất cả ({totalGlobalEditHits} chỗ / {globalMatchedChapterIds.length} chương)
                      </span>
                    </button>
                  </div>
                )}

                {/* Status / summary */}
                {(replaceStatus || contentSearch.trim()) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5C4338] tabular-nums">
                    <div>
                      {isGlobalSearchView ? (
                        <span>
                          Tìm thấy <strong>{globalMatches.length}</strong> chương khớp (
                          <strong>{totalGlobalEditHits}</strong> vị trí trong bản Edit)
                        </span>
                      ) : contentSearch.trim() ? (
                        <span>
                          Tìm thấy <strong>{displayedCurrentSegments.length}</strong> đoạn khớp trong{' '}
                          <strong>{selectedChapter?.name}</strong> (<strong>{currentChapterEditHits}</strong> vị trí bản Edit)
                        </span>
                      ) : null}
                    </div>
                    {replaceStatus && (
                      <span className="font-semibold text-[#2B6B4F]">{replaceStatus}</span>
                    )}
                  </div>
                )}
              </div>

              {/* Nội dung */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 select-text">
                {isGlobalSearchView ? (
                  globalMatches.length === 0 ? (
                    <div className="text-center py-12 text-xs text-[#7C655A]">
                      Không tìm thấy nội dung nào khớp với “{contentSearch}” trong tất cả các chương.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {globalMatches.map(({ chapter, matchedSegments, chapterEditHits }) => {
                        const isCurrEdit = chapter.id === currentChapterId;
                        return (
                          <div
                            key={chapter.id}
                            className="rounded-xl border border-[#DED5C9] bg-[#FFFEFA] overflow-hidden shadow-2xs"
                          >
                            <div className="px-3.5 py-2 bg-[#F3EEE5] border-b border-[#DED5C9] flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs font-bold text-[#2B1D18] truncate">
                                  {chapter.name}
                                </span>
                                {isCurrEdit && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-[#2B1D18] text-[#F3D598] font-bold">
                                    Đang sửa
                                  </span>
                                )}
                                <span className="text-[10px] text-[#7C655A] tabular-nums">
                                  {matchedSegments.length} đoạn khớp ({chapterEditHits} chỗ bản Edit)
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {showReplaceBar && onReplaceInChapters && chapterEditHits > 0 && (
                                  <button
                                    type="button"
                                    disabled={isReplacing}
                                    onClick={() => runReplace({ targetChapterIds: [chapter.id] })}
                                    className="px-2.5 py-1 rounded-md bg-[#2B1D18] hover:bg-[#3B2821] text-[#F3D598] text-[11px] font-bold cursor-pointer transition-colors tabular-nums"
                                  >
                                    Thay chương này ({chapterEditHits})
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedChapterId(chapter.id);
                                    setSearchAllChapters(false);
                                  }}
                                  className="px-2.5 py-1 rounded-md border border-[#DED5C9] bg-[#FFFEFA] hover:bg-[#EFE9DE] text-[#2B1D18] text-[11px] font-semibold cursor-pointer transition-colors"
                                >
                                  Mở đọc
                                </button>
                              </div>
                            </div>

                            <div className="divide-y divide-[#EFE9DE]">
                              {matchedSegments.map(seg => (
                                <div key={seg.segmentIndex} className="p-3 space-y-1.5 text-xs sm:text-sm">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[10px] font-mono font-bold text-[#7C655A] tabular-nums">
                                      Đoạn #{seg.segmentIndex + 1}
                                    </span>
                                    {showReplaceBar && onReplaceInChapters && seg.editHitCount > 0 && (
                                      <button
                                        type="button"
                                        disabled={isReplacing}
                                        onClick={() =>
                                          runReplace({
                                            targetSegment: { chapterId: chapter.id, segmentIndex: seg.segmentIndex }
                                          })
                                        }
                                        className="px-2 py-0.5 rounded-md border border-[#DED5C9] bg-[#EFE9DE] hover:bg-[#2B1D18] hover:text-[#F3D598] text-[#2B1D18] text-[10px] font-bold cursor-pointer transition-colors tabular-nums"
                                      >
                                        Thay đoạn này ({seg.editHitCount})
                                      </button>
                                    )}
                                  </div>

                                  {displayMode === 'bilingual' ? (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                      <div className="text-[#5C4338] font-serif-sc leading-relaxed border-b md:border-b-0 md:border-r border-[#EFE9DE] pb-2 md:pb-0 md:pr-3">
                                        {highlightText(seg.source || '(Không có raw)', contentSearch)}
                                      </div>
                                      <div className="text-[#2B1D18] leading-relaxed font-medium">
                                        {highlightText(seg.natural || '(Chưa edit)', contentSearch)}
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="text-[#2B1D18] leading-relaxed whitespace-pre-wrap">
                                      {highlightText(seg.natural || '(Chưa edit)', contentSearch)}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : displayedCurrentSegments.length === 0 ? (
                  <div className="text-center py-12 text-xs text-[#7C655A]">
                    {contentSearch
                      ? `Không tìm thấy đoạn nào khớp với "${contentSearch}".`
                      : 'Chương này chưa có nội dung để xem.'}
                  </div>
                ) : displayMode === 'edit-only' ? (
                  <div className="max-w-3xl mx-auto bg-[#FFFEFA] border border-[#DED5C9] rounded-xl p-5 sm:p-6 shadow-2xs space-y-3 text-sm sm:text-[15px] leading-relaxed text-[#2B1D18]">
                    {displayedCurrentSegments.map(seg => (
                      <div key={seg.segmentIndex} className="group flex items-start gap-2">
                        <p className="flex-1 whitespace-pre-wrap">
                          {highlightText(seg.natural || '(Đoạn chưa edit)', contentSearch)}
                        </p>
                        {showReplaceBar &&
                          onReplaceInChapters &&
                          selectedChapter &&
                          contentSearch.trim() &&
                          countMatchesInText(seg.natural || '', contentSearch, matchCase) > 0 && (
                            <button
                              type="button"
                              disabled={isReplacing}
                              onClick={() =>
                                runReplace({
                                  targetSegment: { chapterId: selectedChapter.id, segmentIndex: seg.segmentIndex }
                                })
                              }
                              className="shrink-0 mt-0.5 px-2 py-0.5 rounded-md border border-[#DED5C9] bg-[#EFE9DE] hover:bg-[#2B1D18] hover:text-[#F3D598] text-[#2B1D18] text-[10px] font-bold cursor-pointer transition-colors"
                            >
                              Thay
                            </button>
                          )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {displayedCurrentSegments.map(seg => (
                      <div
                        key={seg.segmentIndex}
                        className="p-3 rounded-xl border border-[#DED5C9] bg-[#FFFEFA] grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs sm:text-sm"
                      >
                        <div className="text-[#5C4338] font-serif-sc leading-relaxed border-b md:border-b-0 md:border-r border-[#EFE9DE] pb-2 md:pb-0 md:pr-3">
                          {highlightText(seg.source || '(Không có raw)', contentSearch)}
                        </div>
                        <div className="text-[#2B1D18] leading-relaxed font-medium flex items-start justify-between gap-2">
                          <span className="flex-1">
                            {highlightText(seg.natural || '(Chưa edit)', contentSearch)}
                          </span>
                          {showReplaceBar &&
                            onReplaceInChapters &&
                            selectedChapter &&
                            contentSearch.trim() &&
                            countMatchesInText(seg.natural || '', contentSearch, matchCase) > 0 && (
                              <button
                                type="button"
                                disabled={isReplacing}
                                onClick={() =>
                                  runReplace({
                                    targetSegment: { chapterId: selectedChapter.id, segmentIndex: seg.segmentIndex }
                                  })
                                }
                                className="shrink-0 px-2 py-0.5 rounded-md border border-[#DED5C9] bg-[#EFE9DE] hover:bg-[#2B1D18] hover:text-[#F3D598] text-[#2B1D18] text-[10px] font-bold cursor-pointer transition-colors"
                              >
                                Thay
                              </button>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
