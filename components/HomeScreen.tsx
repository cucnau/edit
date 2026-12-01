import React, { useState, useMemo } from 'react';
import { Novel, Chapter, CustomTerm } from '../types';
import { AuthPanel } from './AuthPanel';
import { PWAInstallButton } from './PWAControls';
import { vietphraseEngine } from '../services/vietphraseService';
import { useAppTheme } from '../services/themeService';
import { ChristmasLightGarland } from './ThemeBackdrop';
import JSZip from 'jszip';
import {
  BookOpen,
  FileText,
  FolderOpen,
  FolderPlus,
  Plus,
  Search,
  LayoutGrid,
  List,
  Trash2,
  RotateCcw,
  MoreVertical,
  Pencil,
  Check,
  X,
  FileDown,
  FolderDown,
  Loader2,
  ArrowLeft,
  ChevronRight,
  BarChart3,
  Palette
} from 'lucide-react';

interface HomeScreenProps {
  novels: Novel[];
  chapters: Chapter[];
  customTerms: CustomTerm[];
  selectedNovelFilter: string; // '' = Tất cả truyện
  onSelectNovelFilter: (novelId: string) => void;
  onCreateNovel: (name: string) => Promise<Novel | null>;
  onRenameNovel: (id: string, newName: string) => Promise<void>;
  onOpenChapter: (chapter: Chapter) => void;
  onCreateNewChapter: (chapterName: string, novelId?: string) => Promise<void>;
  onRenameChapter: (id: string, newName: string) => Promise<void>;
  onMoveToTrash: (id: string) => Promise<void>;
  onRestoreFromTrash: (id: string) => Promise<void>;
  onPermanentDeleteChapter: (id: string) => Promise<void>;
  onEmptyTrash: () => Promise<void>;
  isLoadingData?: boolean;
  isSignedIn: boolean;
  onOpenProductivityStats?: () => void;
  onOpenThemeStore?: () => void;
  isAdmin?: boolean;
  pendingApprovalCount?: number;
  onOpenAdminApprovals?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  novels,
  chapters,
  customTerms,
  selectedNovelFilter,
  onSelectNovelFilter,
  onCreateNovel,
  onRenameNovel,
  onOpenChapter,
  onCreateNewChapter,
  onRenameChapter,
  onMoveToTrash,
  onRestoreFromTrash,
  onPermanentDeleteChapter,
  onEmptyTrash,
  isLoadingData = false,
  isSignedIn,
  onOpenProductivityStats,
  onOpenThemeStore,
  isAdmin = false,
  pendingApprovalCount = 0,
  onOpenAdminApprovals
}) => {
  const [themeId] = useAppTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'active' | 'trash'>('active');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<'recent' | 'name-asc' | 'name-desc'>('recent');

  // Create Novel dialog state
  const [showCreateNovel, setShowCreateNovel] = useState(false);
  const [newNovelName, setNewNovelName] = useState('');
  const [isCreatingNovel, setIsCreatingNovel] = useState(false);
  const [novelError, setNovelError] = useState<string | null>(null);

  // Create Chapter dialog state
  const [showCreateChapter, setShowCreateChapter] = useState(false);
  const [createChapterNovelId, setCreateChapterNovelId] = useState<string | undefined>(undefined);
  const [newChapterName, setNewChapterName] = useState('');
  const [isCreatingChapter, setIsCreatingChapter] = useState(false);
  const [chapterError, setChapterError] = useState<string | null>(null);

  // Rename Novel state
  const [editingNovelId, setEditingNovelId] = useState<string | null>(null);
  const [editingNovelName, setEditingNovelName] = useState('');

  // Rename Chapter state
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [editingChapterName, setEditingChapterName] = useState('');

  // Card dropdown menu
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Confirm Empty Trash / Permanent Delete
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);

  // Batch ZIP export
  const [showZipModal, setShowZipModal] = useState(false);
  const [zipSelectedIds, setZipSelectedIds] = useState<Set<string>>(new Set());
  const [optExportTable, setOptExportTable] = useState(true);
  const [optExportParallel, setOptExportParallel] = useState(false);
  const [optExportEdit, setOptExportEdit] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);

  const novelMap = useMemo(() => {
    const map = new Map<string, string>();
    novels.forEach(n => map.set(n.id, n.name));
    return map;
  }, [novels]);

  const activeChaptersAll = useMemo(() => {
    return (chapters || []).filter(c => !c.deletedAt);
  }, [chapters]);

  const trashChaptersAll = useMemo(() => {
    return (chapters || []).filter(c => !!c.deletedAt);
  }, [chapters]);

  const getEffectiveNovelBucket = (c: Chapter): string => {
    if (c.novelId && novelMap.has(c.novelId)) return c.novelId;
    return '__uncategorized__';
  };

  // Count active & trash chapters and latest timestamp per novel
  const novelStats = useMemo(() => {
    const activeCounts = new Map<string, number>();
    const trashCounts = new Map<string, number>();
    const latestTs = new Map<string, number>();
    (chapters || []).forEach(c => {
      const nid = getEffectiveNovelBucket(c);
      const ts = c.deletedAt || c.timestamp || 0;
      if (ts > (latestTs.get(nid) || 0)) latestTs.set(nid, ts);
      if (c.deletedAt) {
        trashCounts.set(nid, (trashCounts.get(nid) || 0) + 1);
      } else {
        activeCounts.set(nid, (activeCounts.get(nid) || 0) + 1);
      }
    });
    return { activeCounts, trashCounts, latestTs };
  }, [chapters, novelMap]);

  const uncategorizedCount = (novelStats.activeCounts.get('__uncategorized__') || 0) + (novelStats.trashCounts.get('__uncategorized__') || 0);

  const filteredNovels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = novels.filter(n => !q || (n.name || '').toLowerCase().includes(q));
    return [...list].sort((a, b) => {
      if (sortBy === 'name-asc') {
        return (a.name || '').localeCompare(b.name || '', 'vi', { numeric: true });
      }
      if (sortBy === 'name-desc') {
        return (b.name || '').localeCompare(a.name || '', 'vi', { numeric: true });
      }
      const tsA = novelStats.latestTs.get(a.id) || 0;
      const tsB = novelStats.latestTs.get(b.id) || 0;
      return tsB - tsA;
    });
  }, [novels, searchQuery, sortBy, novelStats]);

  const currentNovelActiveCount = useMemo(() => {
    if (!selectedNovelFilter) return 0;
    return activeChaptersAll.filter(c => getEffectiveNovelBucket(c) === selectedNovelFilter).length;
  }, [activeChaptersAll, selectedNovelFilter, novelMap]);

  const currentNovelTrashCount = useMemo(() => {
    if (!selectedNovelFilter) return 0;
    return trashChaptersAll.filter(c => getEffectiveNovelBucket(c) === selectedNovelFilter).length;
  }, [trashChaptersAll, selectedNovelFilter, novelMap]);

  const filteredChapters = useMemo(() => {
    if (!selectedNovelFilter) return [];
    const base = activeTab === 'active' ? activeChaptersAll : trashChaptersAll;
    const q = searchQuery.trim().toLowerCase();

    const list = base.filter(c => {
      if (getEffectiveNovelBucket(c) !== selectedNovelFilter) {
        return false;
      }
      if (!q) return true;
      const chapName = (c.name || '').toLowerCase();
      const raw = (c.inputText || '').toLowerCase();
      const edited = (c.result?.naturalTranslation || '').toLowerCase();
      return chapName.includes(q) || raw.includes(q) || edited.includes(q);
    });

    return list.sort((a, b) => {
      if (sortBy === 'name-asc') {
        return (a.name || '').localeCompare(b.name || '', 'vi', { numeric: true });
      }
      if (sortBy === 'name-desc') {
        return (b.name || '').localeCompare(a.name || '', 'vi', { numeric: true });
      }
      const timeA = activeTab === 'trash' ? (a.deletedAt || a.timestamp || 0) : (a.timestamp || 0);
      const timeB = activeTab === 'trash' ? (b.deletedAt || b.timestamp || 0) : (b.timestamp || 0);
      return timeB - timeA;
    });
  }, [activeTab, activeChaptersAll, trashChaptersAll, selectedNovelFilter, searchQuery, sortBy, novelMap]);

  const formatTimestamp = (ts?: number) => {
    if (!ts) return 'Chưa rõ';
    const d = new Date(ts);
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  };

  const getDaysRemaining = (deletedAt?: number) => {
    if (!deletedAt) return 30;
    const diffMs = Date.now() - deletedAt;
    const daysPassed = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    return Math.max(0, 30 - daysPassed);
  };

  const getChapterProgressStats = (chapter: Chapter) => {
    const segs = chapter.result?.segments || [];
    const visibleIndices: number[] = [];
    segs.forEach((s, idx) => {
      if ((s.source || '').trim() || (s.natural || '').trim() || (s.quick || '').trim() || (s.deepl || '').trim()) {
        visibleIndices.push(idx);
      }
    });
    const completedSet = new Set(chapter.completedSegments || []);
    const doneCount = visibleIndices.filter(idx => completedSet.has(idx)).length;
    return { totalSegs: visibleIndices.length, doneCount };
  };

  const getChapterPreview = (chapter: Chapter) => {
    const segments = chapter.result?.segments || [];
    const lines = segments
      .slice(0, 4)
      .map(s => (s.natural || s.source || '').trim())
      .filter(Boolean);
    if (lines.length > 0) return lines.join('\n');
    return (chapter.inputText || '').trim().split('\n').slice(0, 3).join('\n') || '(Chưa có nội dung)';
  };

  const handleSubmitCreateNovel = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newNovelName.trim();
    if (!trimmed) return;
    setIsCreatingNovel(true);
    setNovelError(null);
    try {
      const created = await onCreateNovel(trimmed);
      if (created) {
        onSelectNovelFilter(created.id);
        setShowCreateNovel(false);
        setNewNovelName('');
      }
    } catch (err: any) {
      setNovelError(err?.message || 'Không thể tạo truyện mới.');
    } finally {
      setIsCreatingNovel(false);
    }
  };

  const openCreateChapterModal = (novelId?: string) => {
    setCreateChapterNovelId(novelId);
    setNewChapterName('');
    setChapterError(null);
    setShowCreateChapter(true);
  };

  const handleSubmitCreateChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newChapterName.trim();
    if (!trimmed) return;

    const duplicate = activeChaptersAll.find(c => {
      const sameNovel = createChapterNovelId
        ? c.novelId === createChapterNovelId
        : !c.novelId;
      return sameNovel && c.name.trim().toLowerCase() === trimmed.toLowerCase();
    });

    if (duplicate) {
      setChapterError(`Chương "${trimmed}" đã tồn tại trong bộ truyện này. Vui lòng đặt tên khác.`);
      return;
    }

    setIsCreatingChapter(true);
    setChapterError(null);
    try {
      await onCreateNewChapter(trimmed, createChapterNovelId);
      setShowCreateChapter(false);
      setNewChapterName('');
    } catch (err: any) {
      setChapterError(err?.message || 'Không thể tạo chương mới.');
    } finally {
      setIsCreatingChapter(false);
    }
  };

  const handleSaveChapterRename = async (id: string) => {
    const trimmed = editingChapterName.trim();
    setEditingChapterId(null);
    if (trimmed) {
      await onRenameChapter(id, trimmed);
    }
  };

  const handleSaveNovelRename = async (id: string) => {
    const trimmed = editingNovelName.trim();
    setEditingNovelId(null);
    if (trimmed) {
      await onRenameNovel(id, trimmed);
    }
  };

  const exportSingleChapterWord = (chapter: Chapter) => {
    if (!chapter.result?.segments || chapter.result.segments.length === 0) return;
    const htmlContent = `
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
          return edit ? `<p>${edit}</p>` : '';
        }).join('')}
      </body>
      </html>
    `;
    const blob = new Blob(['\ufeff' + htmlContent], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    let fileName = chapter.name.trim();
    if (!fileName.endsWith('.doc') && !fileName.endsWith('.docx')) fileName += '.doc';
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const openZipExportModal = () => {
    const visibleActive = filteredChapters.filter(c => !c.deletedAt);
    setZipSelectedIds(new Set(visibleActive.map(c => c.id)));
    setShowZipModal(true);
  };

  const performExportZip = async () => {
    const selectedChapters = activeChaptersAll.filter(c => zipSelectedIds.has(c.id));
    if (selectedChapters.length === 0) return;
    if (!optExportTable && !optExportParallel && !optExportEdit) return;

    setIsExportingZip(true);
    try {
      const zip = new JSZip();
      const customMap = new Map<string, string>();
      customTerms.forEach(t => {
        if (t.term && t.meaning) customMap.set(t.term.trim(), t.meaning.trim());
      });

      selectedChapters.forEach(chapter => {
        if (!chapter.result?.segments || chapter.result.segments.length === 0) return;
        let fileWithExt = chapter.name.trim();
        if (!fileWithExt.endsWith('.doc') && !fileWithExt.endsWith('.docx')) {
          fileWithExt += '.doc';
        }

        if (optExportTable) {
          let tableRowsHtml = '';
          chapter.result.segments.forEach(seg => {
            const cleanSource = (seg.source || '').trim();
            const cleanNatural = (seg.natural || '').trim();
            const cleanDeepl = (seg.deepl || '').trim();
            const cleanQuick = (vietphraseEngine.translate(cleanSource, customMap) || seg.quick || '').trim();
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
            <head><meta charset="utf-8"><title>${chapter.name}</title></head>
            <body>
              <table style="border-collapse: collapse; width: 100%;">
                <thead>
                  <tr>
                    <th style="border: 1px solid #D7CCC8; padding: 8px; background-color: #EFEBE9;">Raw</th>
                    <th style="border: 1px solid #D7CCC8; padding: 8px; background-color: #EFEBE9;">Vietphrase</th>
                    <th style="border: 1px solid #D7CCC8; padding: 8px; background-color: #EFEBE9;">DeepL</th>
                    <th style="border: 1px solid #D7CCC8; padding: 8px; background-color: #EFEBE9;">Edit</th>
                  </tr>
                </thead>
                <tbody>${tableRowsHtml}</tbody>
              </table>
            </body>
            </html>
          `;
          zip.file(`Bản đối chiếu dạng bảng/${fileWithExt}`, '\ufeff' + htmlContent);
        }

        if (optExportParallel) {
          const parallelHtml = `
            <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
            <head><meta charset="utf-8"><title>${chapter.name}</title></head>
            <body style="font-family: 'Times New Roman', serif; font-size: 12pt; line-height: 1.6;">
              ${chapter.result.segments.map(seg => {
                const raw = (seg.source || '').trim();
                const edit = (seg.natural || '').trim();
                if (!raw && !edit) return '';
                return `<p style="color:#8D6E63;margin:0 0 4px 0;">${raw}</p><p style="color:#3E2723;font-weight:bold;margin:0 0 14px 0;">${edit}</p>`;
              }).join('')}
            </body>
            </html>
          `;
          zip.file(`Song ngữ (Edit & Raw)/${fileWithExt}`, '\ufeff' + parallelHtml);
        }

        if (optExportEdit) {
          const editHtml = `
            <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
            <head><meta charset="utf-8"><title>${chapter.name}</title></head>
            <body style="font-family: 'Times New Roman', serif; font-size: 12pt; line-height: 1.6; color: #3E2723;">
              ${chapter.result.segments.map(seg => {
                const edit = (seg.natural || '').trim();
                return edit ? `<p style="margin:0 0 12px 0;">${edit}</p>` : '';
              }).join('')}
            </body>
            </html>
          `;
          zip.file(`Bản Edit/${fileWithExt}`, '\ufeff' + editHtml);
        }
      });

      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const novelLabel = selectedNovelFilter
        ? (selectedNovelFilter === '__uncategorized__' ? 'Chua_phan_loai' : (novelMap.get(selectedNovelFilter) || 'Truyen'))
        : 'Tat_ca_chuong';
      a.href = url;
      a.download = `${novelLabel}_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setShowZipModal(false);
    } finally {
      setIsExportingZip(false);
    }
  };

  const openNovelFolder = (novelId: string) => {
    setSearchQuery('');
    setActiveTab('active');
    setConfirmEmptyTrash(false);
    setOpenMenuId(null);
    onSelectNovelFilter(novelId);
  };

  const backToNovelList = () => {
    setSearchQuery('');
    setActiveTab('active');
    setConfirmEmptyTrash(false);
    setOpenMenuId(null);
    onSelectNovelFilter('');
  };

  const selectedNovelName = selectedNovelFilter === '__uncategorized__'
    ? 'Chưa phân loại'
    : (novelMap.get(selectedNovelFilter) || 'Bộ truyện');

  return (
    <div
      className="min-h-screen flex flex-col bg-[#F5E6D3] text-[#3E2723] font-sans"
      onClick={() => openMenuId && setOpenMenuId(null)}
    >
      {/* HEADER BAR (1-row Google Docs Style) */}
      <header className="sticky top-0 z-30 h-14 bg-[#4E342E] text-[#F5E6D3] border-b border-[#3E2723] px-3 sm:px-6 flex items-center justify-between gap-3 shadow-sm">
        <button
          onClick={backToNovelList}
          className="flex items-center gap-2.5 shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
          title="Về danh sách bộ truyện"
        >
          <div className="w-8 h-8 rounded-lg bg-[#3E2723] border border-[#5D4037] flex items-center justify-center text-[#FFECB3]">
            <BookOpen size={17} />
          </div>
          <span className="font-bold text-sm sm:text-base tracking-tight text-[#FFECB3] whitespace-nowrap">
            Kho Truyện
          </span>
        </button>

        {/* Search */}
        <div className="flex-1 max-w-xl">
          <div className="relative flex items-center">
            <Search size={15} className="absolute left-3 text-[#D7CCC8] pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={selectedNovelFilter ? `Tìm chương trong "${selectedNovelName}"...` : 'Tìm kiếm bộ truyện...'}
              className="w-full h-9 pl-9 pr-8 rounded-lg bg-[#3E2723] border border-[#5D4037] text-xs sm:text-sm text-[#FFFDF7] placeholder:text-[#BCAAA4] outline-none focus:border-[#FFECB3]/60 transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 text-[#D7CCC8] hover:text-white"
                title="Xóa tìm kiếm"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenThemeStore && (
            <button
              type="button"
              onClick={onOpenThemeStore}
              className="h-8 px-2.5 rounded-lg bg-[#3E2723] hover:bg-[#5D4037] border border-[#5D4037] text-[#FFECB3] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              title="Kho Theme giao diện"
            >
              <Palette size={14} />
              <span className="hidden sm:inline">Kho theme</span>
            </button>
          )}
          {onOpenProductivityStats && (
            <button
              type="button"
              onClick={onOpenProductivityStats}
              className="h-8 px-2.5 rounded-lg bg-[#3E2723] hover:bg-[#5D4037] border border-[#5D4037] text-[#FFECB3] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              title="Thống kê năng suất edit (Ngày / Tuần / Tháng / Năm)"
            >
              <BarChart3 size={14} />
              <span className="hidden sm:inline">Năng suất</span>
            </button>
          )}
          <PWAInstallButton />
          <AuthPanel
            isAdmin={isAdmin}
            pendingApprovalCount={pendingApprovalCount}
            onOpenAdminApprovals={onOpenAdminApprovals}
          />
        </div>
      </header>

      {themeId === 'christmas' && <ChristmasLightGarland />}

      {/* UPPER BAND: CẤP 1 (BỘ TRUYỆN) HOẶC CẤP 2 (BÊN TRONG 1 TRUYỆN) */}
      <section className="bg-[#EFE5D9] border-b border-[#D7CCC8]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4">
          {!selectedNovelFilter ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-sm sm:text-base font-bold text-[#3E2723]">
                  Các bộ truyện của bạn
                </h1>
                <p className="text-xs text-[#795548] mt-0.5">
                  Chọn một bộ truyện để xem và mở các chương bên trong.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {isSignedIn && (
                  <button
                    onClick={() => {
                      setNewNovelName('');
                      setNovelError(null);
                      setShowCreateNovel(true);
                    }}
                    className="h-9 px-4 rounded-lg bg-[#3E2723] hover:bg-[#4E342E] text-[#FFECB3] text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <FolderPlus size={15} />
                    <span>Tạo truyện mới</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  onClick={backToNovelList}
                  className="h-8 px-2.5 rounded-lg border border-[#BCAAA4] bg-[#FFFDF7] hover:bg-white text-[#4E342E] text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Các bộ truyện</span>
                </button>
                <ChevronRight size={15} className="text-[#8D6E63] shrink-0" />
                {editingNovelId === selectedNovelFilter ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={editingNovelName}
                      onChange={(e) => setEditingNovelName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveNovelRename(selectedNovelFilter);
                        if (e.key === 'Escape') setEditingNovelId(null);
                      }}
                      autoFocus
                      className="w-44 px-2 py-1 text-sm font-bold rounded border border-[#8D6E63] bg-white text-[#3E2723] outline-none"
                    />
                    <button
                      onClick={() => handleSaveNovelRename(selectedNovelFilter)}
                      className="p-1 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                      title="Lưu tên"
                    >
                      <Check size={14} />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h1 className="text-sm sm:text-base font-bold text-[#3E2723] truncate">
                      {selectedNovelName}
                    </h1>
                    {isSignedIn && selectedNovelFilter !== '__uncategorized__' && (
                      <button
                        onClick={() => {
                          setEditingNovelId(selectedNovelFilter);
                          setEditingNovelName(selectedNovelName);
                        }}
                        className="p-1 rounded text-[#8D6E63] hover:text-[#3E2723] hover:bg-white/60 transition-colors cursor-pointer"
                        title="Đổi tên truyện"
                      >
                        <Pencil size={13} />
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => openCreateChapterModal(selectedNovelFilter === '__uncategorized__' ? undefined : selectedNovelFilter)}
                  className="h-9 px-4 rounded-lg bg-[#3E2723] hover:bg-[#4E342E] text-[#FFECB3] text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus size={16} />
                  <span>Tạo chương mới</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* MAIN CONTENT */}
      <main
        className={`relative z-[1] flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 ${
          themeId === 'christmas' ? 'pt-5 pb-40 sm:pb-48' : themeId === 'winter' ? 'py-5 pb-20 sm:pb-24' : 'py-5'
        }`}
      >
        {!selectedNovelFilter ? (
          /* CẤP 1: HIỂN THỊ DANH SÁCH CÁC BỘ TRUYỆN TRƯỚC */
          <>
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="text-xs font-bold text-[#6D4C41] uppercase tracking-wider tabular-nums">
                Tổng cộng {filteredNovels.length + (uncategorizedCount > 0 ? 1 : 0)} bộ truyện
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'recent' | 'name-asc' | 'name-desc')}
                  className="h-8 px-2.5 rounded-lg border border-[#D7CCC8] bg-[#FFFDF7] text-xs font-medium text-[#3E2723] outline-none cursor-pointer"
                >
                  <option value="recent">Hoạt động gần đây</option>
                  <option value="name-asc">Tên truyện A → Z</option>
                  <option value="name-desc">Tên truyện Z → A</option>
                </select>

                <div className="flex bg-[#EFE5D9] p-0.5 rounded-lg border border-[#D7CCC8]">
                  <button
                    onClick={() => setViewMode('grid')}
                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                      viewMode === 'grid' ? 'bg-[#FFFDF7] text-[#3E2723] shadow-xs' : 'text-[#8D6E63] hover:text-[#3E2723]'
                    }`}
                    title="Dạng lưới"
                  >
                    <LayoutGrid size={15} />
                  </button>
                  <button
                    onClick={() => setViewMode('list')}
                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                      viewMode === 'list' ? 'bg-[#FFFDF7] text-[#3E2723] shadow-xs' : 'text-[#8D6E63] hover:text-[#3E2723]'
                    }`}
                    title="Dạng danh sách"
                  >
                    <List size={15} />
                  </button>
                </div>
              </div>
            </div>

            {isLoadingData && novels.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map(i => (
                  <div key={i} className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl p-4 animate-pulse space-y-3">
                    <div className="h-9 w-9 rounded-lg bg-[#EFEBE9]" />
                    <div className="h-4 bg-[#D7CCC8]/80 rounded w-2/3" />
                    <div className="h-3 bg-[#D7CCC8]/50 rounded w-1/2" />
                  </div>
                ))}
              </div>
            ) : filteredNovels.length === 0 && uncategorizedCount === 0 ? (
              <div className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl py-16 px-6 text-center max-w-lg mx-auto mt-6">
                <div className="w-12 h-12 rounded-xl bg-[#EFE5D9] text-[#5D4037] flex items-center justify-center mx-auto mb-3">
                  <FolderOpen size={22} />
                </div>
                <h2 className="text-base font-bold text-[#3E2723] mb-1">
                  {searchQuery ? 'Không tìm thấy bộ truyện phù hợp' : 'Chưa có bộ truyện nào'}
                </h2>
                <p className="text-xs text-[#795548] mb-5 leading-relaxed">
                  {searchQuery
                    ? 'Thử nhập từ khóa khác để tìm bộ truyện.'
                    : isSignedIn
                      ? 'Tạo bộ truyện đầu tiên để bắt đầu quản lý các chương và bản edit của bạn.'
                      : 'Đăng nhập để tải các bộ truyện đã đồng bộ hoặc tạo chương mới trực tiếp.'}
                </p>
                {isSignedIn && !searchQuery ? (
                  <button
                    onClick={() => {
                      setNewNovelName('');
                      setNovelError(null);
                      setShowCreateNovel(true);
                    }}
                    className="h-9 px-4 rounded-lg bg-[#3E2723] hover:bg-[#4E342E] text-[#FFECB3] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FolderPlus size={15} />
                    <span>Tạo truyện đầu tiên</span>
                  </button>
                ) : !isSignedIn && !searchQuery ? (
                  <button
                    onClick={() => openCreateChapterModal(undefined)}
                    className="h-9 px-4 rounded-lg bg-[#3E2723] hover:bg-[#4E342E] text-[#FFECB3] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus size={15} />
                    <span>Tạo chương mới</span>
                  </button>
                ) : null}
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {filteredNovels.map(novel => {
                  const activeCount = novelStats.activeCounts.get(novel.id) || 0;
                  const trashCount = novelStats.trashCounts.get(novel.id) || 0;
                  const lastTs = novelStats.latestTs.get(novel.id);
                  const isEditingThis = editingNovelId === novel.id;

                  return (
                    <div
                      key={novel.id}
                      onClick={() => !isEditingThis && openNovelFolder(novel.id)}
                      className="group bg-[#FFFDF7] border border-[#D7CCC8] hover:border-[#8D6E63] hover:shadow-md rounded-xl p-4 transition-all cursor-pointer flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-10 h-10 rounded-lg bg-[#EFE5D9] text-[#4E342E] flex items-center justify-center shrink-0">
                          <BookOpen size={20} />
                        </div>
                        {isSignedIn && !isEditingThis && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingNovelId(novel.id);
                              setEditingNovelName(novel.name);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md text-[#8D6E63] hover:text-[#3E2723] hover:bg-[#EFEBE9] transition-all cursor-pointer"
                            title="Đổi tên truyện"
                          >
                            <Pencil size={13} />
                          </button>
                        )}
                      </div>

                      <div className="min-w-0">
                        {isEditingThis ? (
                          <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                            <input
                              type="text"
                              value={editingNovelName}
                              onChange={(e) => setEditingNovelName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveNovelRename(novel.id);
                                if (e.key === 'Escape') setEditingNovelId(null);
                              }}
                              autoFocus
                              className="w-full px-2 py-1 text-sm font-bold rounded border border-[#8D6E63] bg-white text-[#3E2723] outline-none"
                            />
                            <button
                              onClick={() => handleSaveNovelRename(novel.id)}
                              className="p-1 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                            >
                              <Check size={14} />
                            </button>
                          </div>
                        ) : (
                          <h2 className="text-sm font-bold text-[#3E2723] truncate" title={novel.name}>
                            {novel.name}
                          </h2>
                        )}
                        <div className="text-xs text-[#795548] mt-1 tabular-nums truncate">
                          {activeCount} chương{trashCount > 0 ? ` · ${trashCount} trong thùng rác` : ''}
                          {lastTs ? ` · ${formatTimestamp(lastTs)}` : ''}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {uncategorizedCount > 0 && !searchQuery && (
                  <div
                    onClick={() => openNovelFolder('__uncategorized__')}
                    className="group bg-[#FFFDF7] border border-[#D7CCC8] hover:border-[#8D6E63] hover:shadow-md rounded-xl p-4 transition-all cursor-pointer flex flex-col justify-between gap-4"
                  >
                    <div className="w-10 h-10 rounded-lg bg-[#EFE5D9] text-[#795548] flex items-center justify-center shrink-0">
                      <FolderOpen size={20} />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-[#3E2723] truncate">Chưa phân loại</h2>
                      <div className="text-xs text-[#795548] mt-1 tabular-nums">
                        {novelStats.activeCounts.get('__uncategorized__') || 0} chương
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl overflow-hidden divide-y divide-[#EFEBE9]">
                <div className="hidden sm:grid grid-cols-12 gap-3 px-4 py-2.5 bg-[#EFE5D9]/60 text-[11px] font-bold text-[#6D4C41] uppercase tracking-wider">
                  <div className="col-span-6">Tên bộ truyện</div>
                  <div className="col-span-3 text-right">Số chương</div>
                  <div className="col-span-3 text-right">Cập nhật</div>
                </div>
                {filteredNovels.map(novel => {
                  const activeCount = novelStats.activeCounts.get(novel.id) || 0;
                  const lastTs = novelStats.latestTs.get(novel.id);
                  const isEditingThis = editingNovelId === novel.id;

                  return (
                    <div
                      key={novel.id}
                      onClick={() => !isEditingThis && openNovelFolder(novel.id)}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 items-center px-4 py-3 min-h-[46px] hover:bg-[#F5E6D3]/50 transition-colors cursor-pointer"
                    >
                      <div className="sm:col-span-6 flex items-center gap-2.5 min-w-0">
                        <BookOpen size={16} className="text-[#5D4037] shrink-0" />
                        {isEditingThis ? (
                          <div className="flex items-center gap-1 flex-1" onClick={e => e.stopPropagation()}>
                            <input
                              type="text"
                              value={editingNovelName}
                              onChange={(e) => setEditingNovelName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveNovelRename(novel.id);
                                if (e.key === 'Escape') setEditingNovelId(null);
                              }}
                              autoFocus
                              className="w-full px-2 py-0.5 text-xs font-bold rounded border border-[#8D6E63] bg-white text-[#3E2723] outline-none"
                            />
                            <button
                              onClick={() => handleSaveNovelRename(novel.id)}
                              className="p-1 text-emerald-700"
                            >
                              <Check size={13} />
                            </button>
                          </div>
                        ) : (
                          <span className="text-sm font-bold text-[#3E2723] truncate">{novel.name}</span>
                        )}
                      </div>
                      <div className="sm:col-span-3 text-xs text-[#5D4037] sm:text-right font-mono tabular-nums">
                        {activeCount} chương
                      </div>
                      <div className="sm:col-span-3 flex items-center justify-between sm:justify-end gap-2" onClick={e => e.stopPropagation()}>
                        <span className="text-xs text-[#795548] font-mono tabular-nums">
                          {lastTs ? formatTimestamp(lastTs) : '—'}
                        </span>
                        {isSignedIn && (
                          <button
                            onClick={() => {
                              setEditingNovelId(novel.id);
                              setEditingNovelName(novel.name);
                            }}
                            className="p-1.5 rounded text-[#8D6E63] hover:text-[#3E2723] hover:bg-[#EFEBE9] cursor-pointer"
                            title="Đổi tên"
                          >
                            <Pencil size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {uncategorizedCount > 0 && !searchQuery && (
                  <div
                    onClick={() => openNovelFolder('__uncategorized__')}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 items-center px-4 py-3 min-h-[46px] hover:bg-[#F5E6D3]/50 transition-colors cursor-pointer"
                  >
                    <div className="sm:col-span-6 flex items-center gap-2.5 min-w-0">
                      <FolderOpen size={16} className="text-[#8D6E63] shrink-0" />
                      <span className="text-sm font-bold text-[#3E2723] truncate">Chưa phân loại</span>
                    </div>
                    <div className="sm:col-span-3 text-xs text-[#5D4037] sm:text-right font-mono tabular-nums">
                      {novelStats.activeCounts.get('__uncategorized__') || 0} chương
                    </div>
                    <div className="sm:col-span-3 text-xs text-[#795548] sm:text-right font-mono tabular-nums">—</div>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          /* CẤP 2: ĐÃ BẤM VÀO 1 BỘ TRUYỆN -> HIỆN CÁC CHƯƠNG CỦA TRUYỆN ĐÓ */
          <>
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                {/* Active / Trash Tab */}
                <div className="flex bg-[#EFE5D9] p-0.5 rounded-lg border border-[#D7CCC8]">
                  <button
                    onClick={() => {
                      setActiveTab('active');
                      setConfirmEmptyTrash(false);
                    }}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                      activeTab === 'active'
                        ? 'bg-[#FFFDF7] text-[#3E2723] shadow-xs'
                        : 'text-[#795548] hover:text-[#3E2723]'
                    }`}
                  >
                    Đang hoạt động
                    <span className="ml-1.5 font-mono tabular-nums opacity-70">
                      {currentNovelActiveCount}
                    </span>
                  </button>
                  <button
                    onClick={() => setActiveTab('trash')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      activeTab === 'trash'
                        ? 'bg-[#FFFDF7] text-[#C62828] shadow-xs'
                        : 'text-[#795548] hover:text-[#3E2723]'
                    }`}
                  >
                    <Trash2 size={13} />
                    <span>Thùng rác</span>
                    <span className="font-mono tabular-nums opacity-75">{currentNovelTrashCount}</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {activeTab === 'active' && filteredChapters.length > 0 && (
                  <button
                    onClick={openZipExportModal}
                    className="h-8 px-3 rounded-lg border border-[#D7CCC8] bg-[#FFFDF7] hover:bg-white text-[#4E342E] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Xuất nhiều chương ra file ZIP"
                  >
                    <FolderDown size={14} />
                    <span className="hidden sm:inline">Xuất ZIP</span>
                  </button>
                )}

                {activeTab === 'trash' && currentNovelTrashCount > 0 && (
                  confirmEmptyTrash ? (
                    <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1">
                      <span className="text-xs text-red-800 font-medium">Xóa vĩnh viễn tất cả?</span>
                      <button
                        onClick={async () => {
                          setConfirmEmptyTrash(false);
                          await onEmptyTrash();
                        }}
                        className="px-2 py-0.5 rounded bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer"
                      >
                        Xóa hết
                      </button>
                      <button
                        onClick={() => setConfirmEmptyTrash(false)}
                        className="px-2 py-0.5 rounded bg-white text-[#3E2723] border border-[#D7CCC8] text-xs font-medium cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmEmptyTrash(true)}
                      className="h-8 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 size={13} />
                      <span>Dọn sạch thùng rác</span>
                    </button>
                  )
                )}

                {/* Sort */}
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'recent' | 'name-asc' | 'name-desc')}
                  className="h-8 px-2.5 rounded-lg border border-[#D7CCC8] bg-[#FFFDF7] text-xs font-medium text-[#3E2723] outline-none cursor-pointer"
                >
                  <option value="recent">Mở gần đây nhất</option>
                  <option value="name-asc">Tên chương A → Z</option>
                  <option value="name-desc">Tên chương Z → A</option>
                </select>

                {/* View mode toggle */}
                <div className="flex bg-[#EFE5D9] p-0.5 rounded-lg border border-[#D7CCC8]">
                  <button
                    onClick={() => setViewMode('grid')}
                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                      viewMode === 'grid' ? 'bg-[#FFFDF7] text-[#3E2723] shadow-xs' : 'text-[#8D6E63] hover:text-[#3E2723]'
                    }`}
                    title="Dạng lưới (Google Docs)"
                  >
                    <LayoutGrid size={15} />
                  </button>
                  <button
                    onClick={() => setViewMode('list')}
                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                      viewMode === 'list' ? 'bg-[#FFFDF7] text-[#3E2723] shadow-xs' : 'text-[#8D6E63] hover:text-[#3E2723]'
                    }`}
                    title="Dạng danh sách"
                  >
                    <List size={15} />
                  </button>
                </div>
              </div>
            </div>

            {/* CONTENT STATES */}
            {isLoadingData && chapters.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map(i => (
                  <div key={i} className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl overflow-hidden animate-pulse">
                    <div className="h-36 bg-[#EFEBE9]/60 p-4 space-y-2">
                      <div className="h-3 bg-[#D7CCC8]/70 rounded w-3/4" />
                      <div className="h-3 bg-[#D7CCC8]/50 rounded w-full" />
                      <div className="h-3 bg-[#D7CCC8]/50 rounded w-5/6" />
                    </div>
                    <div className="p-3.5 border-t border-[#EFEBE9] space-y-2">
                      <div className="h-4 bg-[#D7CCC8]/80 rounded w-2/3" />
                      <div className="h-3 bg-[#D7CCC8]/50 rounded w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredChapters.length === 0 ? (
              <div className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl py-16 px-6 text-center max-w-lg mx-auto mt-6">
                <div className="w-12 h-12 rounded-xl bg-[#EFE5D9] text-[#5D4037] flex items-center justify-center mx-auto mb-3">
                  {activeTab === 'trash' ? <Trash2 size={22} /> : <FileText size={22} />}
                </div>
                <h2 className="text-base font-bold text-[#3E2723] mb-1">
                  {activeTab === 'trash'
                    ? 'Thùng rác đang trống'
                    : searchQuery
                      ? 'Không tìm thấy chương phù hợp'
                      : 'Truyện này chưa có chương nào'}
                </h2>
                <p className="text-xs text-[#795548] mb-5 leading-relaxed">
                  {activeTab === 'trash'
                    ? 'Các chương chuyển vào thùng rác sẽ được giữ lại 30 ngày trước khi xóa vĩnh viễn.'
                    : searchQuery
                      ? 'Thử đổi từ khóa tìm kiếm.'
                      : 'Tạo chương mới để dán Raw, phân tích và lưu lại trong bộ truyện này.'}
                </p>
                {activeTab === 'active' && !searchQuery && (
                  <button
                    onClick={() => openCreateChapterModal(selectedNovelFilter === '__uncategorized__' ? undefined : selectedNovelFilter)}
                    className="h-9 px-4 rounded-lg bg-[#3E2723] hover:bg-[#4E342E] text-[#FFECB3] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus size={15} />
                    <span>Tạo chương đầu tiên</span>
                  </button>
                )}
              </div>
            ) : viewMode === 'grid' ? (
          /* GRID VIEW (Google Docs Cards) */
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filteredChapters.map(chapter => {
              const { totalSegs, doneCount } = getChapterProgressStats(chapter);
              const progressPct = totalSegs > 0 ? Math.round((doneCount / totalSegs) * 100) : 0;
              const novelName = chapter.novelId ? (novelMap.get(chapter.novelId) || 'Truyện khác') : 'Chưa phân loại';
              const isEditing = editingChapterId === chapter.id;
              const menuOpen = openMenuId === chapter.id;

              return (
                <div
                  key={chapter.id}
                  onClick={() => {
                    if (activeTab === 'active' && !isEditing) {
                      onOpenChapter(chapter);
                    }
                  }}
                  className={`group relative bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl transition-all flex flex-col ${
                    activeTab === 'active'
                      ? 'hover:border-[#8D6E63] hover:shadow-md cursor-pointer'
                      : 'opacity-90'
                  }`}
                >
                  {/* Document Paper Preview */}
                  <div className="h-36 p-4 bg-[#FFFDF7] rounded-t-xl border-b border-[#EFEBE9] overflow-hidden relative">
                    <p className="text-xs leading-relaxed text-[#5D4037] whitespace-pre-line line-clamp-5 select-none">
                      {getChapterPreview(chapter)}
                    </p>
                    <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#FFFDF7] to-transparent pointer-events-none" />
                  </div>

                  {/* Card Footer */}
                  <div className="p-3.5 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <FileText size={16} className={activeTab === 'trash' ? 'text-[#BCAAA4] shrink-0' : 'text-[#5D4037] shrink-0'} />
                        {isEditing ? (
                          <div className="flex items-center gap-1 flex-1" onClick={e => e.stopPropagation()}>
                            <input
                              type="text"
                              value={editingChapterName}
                              onChange={(e) => setEditingChapterName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveChapterRename(chapter.id);
                                if (e.key === 'Escape') setEditingChapterId(null);
                              }}
                              autoFocus
                              className="w-full px-1.5 py-0.5 text-xs font-bold rounded border border-[#8D6E63] bg-white text-[#3E2723] outline-none"
                            />
                            <button
                              onClick={() => handleSaveChapterRename(chapter.id)}
                              className="p-1 text-emerald-700 hover:bg-emerald-50 rounded"
                              title="Lưu"
                            >
                              <Check size={13} />
                            </button>
                          </div>
                        ) : (
                          <h3 className="text-sm font-bold text-[#3E2723] truncate" title={chapter.name}>
                            {chapter.name}
                          </h3>
                        )}
                      </div>

                      {/* Menu button */}
                      <div className="relative shrink-0" onClick={e => e.stopPropagation()}>
                        <button
                          onClick={() => setOpenMenuId(menuOpen ? null : chapter.id)}
                          className="p-1 rounded-md text-[#8D6E63] hover:text-[#3E2723] hover:bg-[#EFEBE9] transition-colors cursor-pointer"
                          title="Tùy chọn"
                        >
                          <MoreVertical size={15} />
                        </button>

                        {menuOpen && (
                          <div className="absolute right-0 bottom-8 w-44 bg-white border border-[#D7CCC8] rounded-lg shadow-lg py-1 z-30 text-xs">
                            {activeTab === 'active' ? (
                              <>
                                <button
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onOpenChapter(chapter);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-[#F5E6D3] text-[#3E2723] font-medium flex items-center gap-2 cursor-pointer"
                                >
                                  <BookOpen size={13} /> Mở để edit
                                </button>
                                <button
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setEditingChapterId(chapter.id);
                                    setEditingChapterName(chapter.name);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-[#F5E6D3] text-[#3E2723] font-medium flex items-center gap-2 cursor-pointer"
                                >
                                  <Pencil size={13} /> Đổi tên chương
                                </button>
                                <button
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    exportSingleChapterWord(chapter);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-[#F5E6D3] text-[#3E2723] font-medium flex items-center gap-2 cursor-pointer"
                                >
                                  <FileDown size={13} /> Xuất Word (.doc)
                                </button>
                                <div className="my-1 border-t border-[#EFEBE9]" />
                                <button
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onMoveToTrash(chapter.id);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-red-50 text-red-700 font-medium flex items-center gap-2 cursor-pointer"
                                >
                                  <Trash2 size={13} /> Chuyển vào thùng rác
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onRestoreFromTrash(chapter.id);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-emerald-50 text-emerald-800 font-medium flex items-center gap-2 cursor-pointer"
                                >
                                  <RotateCcw size={13} /> Khôi phục chương
                                </button>
                                <button
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onPermanentDeleteChapter(chapter.id);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-red-50 text-red-700 font-medium flex items-center gap-2 cursor-pointer"
                                >
                                  <Trash2 size={13} /> Xóa vĩnh viễn
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Metadata line (zero-pill, middot separated, tabular numerals) */}
                    <div className="text-[11px] text-[#795548] truncate tabular-nums">
                      {activeTab === 'trash' ? (
                        <span className="text-red-700 font-medium">
                          {novelName} · Còn {getDaysRemaining(chapter.deletedAt)} ngày
                        </span>
                      ) : (
                        <span>
                          {novelName} · {doneCount}/{totalSegs} đoạn · {formatTimestamp(chapter.timestamp)}
                        </span>
                      )}
                    </div>

                    {/* Thin Progress Track */}
                    {activeTab === 'active' && (
                      <div className="w-full h-1 bg-[#EFEBE9] rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${progressPct === 100 && totalSegs > 0 ? 'bg-emerald-600' : 'bg-[#8D6E63]'}`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* LIST VIEW (Compact Table Rows) */
          <div className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl overflow-hidden">
            <div className="divide-y divide-[#EFEBE9]">
              <div className="hidden sm:grid grid-cols-12 gap-3 px-4 py-2.5 bg-[#EFE5D9]/60 text-[11px] font-bold text-[#6D4C41] uppercase tracking-wider">
                <div className="col-span-5">Tên chương</div>
                <div className="col-span-3">Bộ truyện</div>
                <div className="col-span-2 text-right">Tiến độ</div>
                <div className="col-span-2 text-right">Cập nhật</div>
              </div>

              {filteredChapters.map(chapter => {
                const { totalSegs, doneCount } = getChapterProgressStats(chapter);
                const novelName = chapter.novelId ? (novelMap.get(chapter.novelId) || 'Truyện khác') : 'Chưa phân loại';
                const isEditing = editingChapterId === chapter.id;

                return (
                  <div
                    key={chapter.id}
                    onClick={() => activeTab === 'active' && !isEditing && onOpenChapter(chapter)}
                    className={`grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 items-center px-4 py-2.5 min-h-[44px] transition-colors ${
                      activeTab === 'active' ? 'hover:bg-[#F5E6D3]/50 cursor-pointer' : ''
                    }`}
                  >
                    <div className="sm:col-span-5 flex items-center gap-2.5 min-w-0">
                      <FileText size={16} className="text-[#5D4037] shrink-0" />
                      {isEditing ? (
                        <div className="flex items-center gap-1 flex-1" onClick={e => e.stopPropagation()}>
                          <input
                            type="text"
                            value={editingChapterName}
                            onChange={(e) => setEditingChapterName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveChapterRename(chapter.id);
                              if (e.key === 'Escape') setEditingChapterId(null);
                            }}
                            autoFocus
                            className="w-full px-2 py-0.5 text-xs font-bold rounded border border-[#8D6E63] bg-white text-[#3E2723] outline-none"
                          />
                          <button
                            onClick={() => handleSaveChapterRename(chapter.id)}
                            className="p-1 text-emerald-700"
                          >
                            <Check size={13} />
                          </button>
                        </div>
                      ) : (
                        <span className="text-sm font-bold text-[#3E2723] truncate">{chapter.name}</span>
                      )}
                    </div>

                    <div className="sm:col-span-3 text-xs text-[#6D4C41] truncate">
                      {novelName}
                    </div>

                    <div className="sm:col-span-2 text-xs text-[#5D4037] sm:text-right font-mono tabular-nums">
                      {activeTab === 'trash'
                        ? `Còn ${getDaysRemaining(chapter.deletedAt)} ngày`
                        : `${doneCount}/${totalSegs} đoạn`}
                    </div>

                    <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2" onClick={e => e.stopPropagation()}>
                      <span className="text-xs text-[#795548] font-mono tabular-nums">
                        {formatTimestamp(activeTab === 'trash' ? chapter.deletedAt : chapter.timestamp)}
                      </span>
                      {activeTab === 'active' ? (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              setEditingChapterId(chapter.id);
                              setEditingChapterName(chapter.name);
                            }}
                            className="p-1.5 rounded text-[#8D6E63] hover:text-[#3E2723] hover:bg-[#EFEBE9] cursor-pointer"
                            title="Đổi tên"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            onClick={() => onMoveToTrash(chapter.id)}
                            className="p-1.5 rounded text-[#8D6E63] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                            title="Chuyển vào thùng rác"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => onRestoreFromTrash(chapter.id)}
                            className="p-1.5 rounded text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                            title="Khôi phục"
                          >
                            <RotateCcw size={13} />
                          </button>
                          <button
                            onClick={() => onPermanentDeleteChapter(chapter.id)}
                            className="p-1.5 rounded text-red-700 hover:bg-red-50 cursor-pointer"
                            title="Xóa vĩnh viễn"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
          </>
        )}
      </main>

      {/* TUYẾT ĐỌNG DƯỚI ĐÁY MÀN HÌNH NGOÀI GIAO DIỆN EDIT (THEME MÙA ĐÔNG) */}
      {themeId === 'winter' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 bottom-0 h-16 sm:h-20 z-0 select-none overflow-hidden"
        >
          {/* Lớp tuyết nền phồng mềm sát đáy */}
          <svg
            viewBox="0 0 1200 90"
            preserveAspectRatio="none"
            className="w-full h-full block"
          >
            <defs>
              <linearGradient id="snow-pile-back" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#DDEFFF" />
                <stop offset="100%" stopColor="#CBE4FA" />
              </linearGradient>
              <linearGradient id="snow-pile-front" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="55%" stopColor="#F5FAFF" />
                <stop offset="100%" stopColor="#E4F2FF" />
              </linearGradient>
              <filter id="snow-soft-glow" x="-5%" y="-20%" width="110%" height="140%">
                <feDropShadow dx="0" dy="-2" stdDeviation="3" floodColor="#BAE6FD" floodOpacity="0.45" />
              </filter>
            </defs>
            {/* Gờ tuyết đọng phía sau tạo chiều sâu dày dặn */}
            <path
              d="M0,48 Q60,34 125,44 Q190,54 260,40 Q340,26 420,44 Q490,58 565,45 Q645,30 725,46 Q805,58 885,41 Q970,25 1055,44 Q1130,56 1200,42 L1200,90 L0,90 Z"
              fill="url(#snow-pile-back)"
              opacity="0.72"
            />
            {/* Lớp tuyết trắng phồng mịn đọng sát mép dưới */}
            <path
              d="M0,56 Q55,42 115,52 Q175,62 240,49 Q305,36 375,51 Q445,64 520,53 Q595,42 665,54 Q740,66 820,50 Q895,35 975,52 Q1050,65 1125,51 Q1165,44 1200,50 L1200,90 L0,90 Z"
              fill="url(#snow-pile-front)"
              filter="url(#snow-soft-glow)"
            />
            {/* Bóng râm xốp nhẹ dưới các ụ tuyết */}
            <path
              d="M0,74 Q140,66 280,75 Q440,84 610,73 Q780,63 950,75 Q1080,82 1200,72 L1200,90 L0,90 Z"
              fill="#D9ECFF"
              opacity="0.55"
            />
          </svg>
        </div>
      )}

      {/* CÂY THÔNG NOEL NGOÀI GIAO DIỆN EDIT (CHỈ HIỆN Ở THEME CHRISTMAS, Z-0 KHÔNG CHE NỘI DUNG) */}
      {themeId === 'christmas' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed bottom-0 right-2 sm:right-7 z-0 select-none flex items-end"
        >
          <svg
            viewBox="0 0 240 305"
            className="w-40 h-52 sm:w-52 sm:h-64 drop-shadow-[0_14px_26px_rgba(24,2,7,0.62)]"
            fill="none"
          >
            <defs>
              {/* Tán thông xanh đậm nhiều sắc độ có chiều sâu */}
              <linearGradient id="xmas-t-bough5" x1="0.15" y1="0" x2="0.85" y2="1">
                <stop offset="0%" stopColor="#135A32" />
                <stop offset="55%" stopColor="#0C4123" />
                <stop offset="100%" stopColor="#062614" />
              </linearGradient>
              <linearGradient id="xmas-t-bough4" x1="0.15" y1="0" x2="0.85" y2="1">
                <stop offset="0%" stopColor="#16683A" />
                <stop offset="55%" stopColor="#0F4B29" />
                <stop offset="100%" stopColor="#082D18" />
              </linearGradient>
              <linearGradient id="xmas-t-bough3" x1="0.15" y1="0" x2="0.85" y2="1">
                <stop offset="0%" stopColor="#1A7541" />
                <stop offset="55%" stopColor="#125530" />
                <stop offset="100%" stopColor="#0A361D" />
              </linearGradient>
              <linearGradient id="xmas-t-bough2" x1="0.15" y1="0" x2="0.85" y2="1">
                <stop offset="0%" stopColor="#1D8249" />
                <stop offset="55%" stopColor="#156137" />
                <stop offset="100%" stopColor="#0C3F22" />
              </linearGradient>
              <linearGradient id="xmas-t-bough1" x1="0.15" y1="0" x2="0.85" y2="1">
                <stop offset="0%" stopColor="#229152" />
                <stop offset="60%" stopColor="#176C3D" />
                <stop offset="100%" stopColor="#0E4828" />
              </linearGradient>

              {/* Quả châu đỏ đậm & xanh ngọc */}
              <radialGradient id="xmas-bauble-red" cx="34%" cy="28%" r="68%">
                <stop offset="0%" stopColor="#FECACA" />
                <stop offset="32%" stopColor="#EF4444" />
                <stop offset="76%" stopColor="#991B1B" />
                <stop offset="100%" stopColor="#4C0510" />
              </radialGradient>
              <radialGradient id="xmas-bauble-green" cx="34%" cy="28%" r="68%">
                <stop offset="0%" stopColor="#BBF7D0" />
                <stop offset="35%" stopColor="#16A34A" />
                <stop offset="78%" stopColor="#14532D" />
                <stop offset="100%" stopColor="#062614" />
              </radialGradient>

              {/* Dải ruy-băng đỏ nhung */}
              <linearGradient id="xmas-ribbon-grad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#7F1D1D" />
                <stop offset="45%" stopColor="#DC2626" />
                <stop offset="100%" stopColor="#881324" />
              </linearGradient>

              {/* Hào quang ngôi sao đỉnh cây */}
              <radialGradient id="xmas-star-halo" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#EF4444" stopOpacity="0.65" />
                <stop offset="55%" stopColor="#B91C1C" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#7F1D1D" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Thảm tròn đỏ nhung dưới gốc cây */}
            <ellipse cx="120" cy="291" rx="92" ry="12" fill="#4C0611" />
            <ellipse cx="120" cy="289" rx="84" ry="9.5" fill="#780E1E" />
            <ellipse cx="120" cy="288" rx="74" ry="7" fill="none" stroke="#145331" strokeWidth="2.5" strokeDasharray="6 4" />

            {/* Thân cây vững chãi */}
            <path d="M107 248 L133 248 L136 289 Q120 293 104 289 Z" fill="#3D040D" />
            <path d="M111 248 L119 248 L118 290 L108 289 Z" fill="#5E0916" opacity="0.65" />

            {/* TẦNG 5 (ĐÁY): Rậm rạp với viền lá uốn cong tự nhiên */}
            <path
              d="M120 165 C92 198 62 222 26 244 Q39 253 56 247 Q74 257 94 250 Q120 261 146 250 Q166 257 184 247 Q201 253 214 244 C178 222 148 198 120 165 Z"
              fill="url(#xmas-t-bough5)"
            />
            <path
              d="M36 239 Q55 247 72 241 M168 241 Q185 247 204 239"
              stroke="#1E7B47"
              strokeOpacity="0.45"
              strokeWidth="1.4"
              strokeLinecap="round"
            />

            {/* TẦNG 4 */}
            <path
              d="M120 128 C94 157 68 179 40 200 Q54 209 72 203 Q95 213 120 206 Q145 213 168 203 Q186 209 200 200 C172 179 146 157 120 128 Z"
              fill="url(#xmas-t-bough4)"
            />

            {/* TẦNG 3 */}
            <path
              d="M120 93 C98 119 76 140 54 159 Q69 167 88 161 Q104 169 120 164 Q136 169 152 161 Q171 167 186 159 C164 140 142 119 120 93 Z"
              fill="url(#xmas-t-bough3)"
            />

            {/* TẦNG 2 */}
            <path
              d="M120 60 C103 83 86 102 68 118 Q84 125 102 120 Q120 126 138 120 Q156 125 172 118 C154 102 137 83 120 60 Z"
              fill="url(#xmas-t-bough2)"
            />

            {/* TẦNG 1 (NGỌN) */}
            <path
              d="M120 29 C108 50 96 67 84 82 Q98 88 120 84 Q142 88 156 82 C144 67 132 50 120 29 Z"
              fill="url(#xmas-t-bough1)"
            />

            {/* Dải ruy-băng lụa đỏ uốn mềm vắt qua các tầng */}
            <g>
              {/* Ruy băng tầng 1-2 */}
              <path d="M90 73 Q122 89 151 79" stroke="#450610" strokeOpacity="0.35" strokeWidth="6" strokeLinecap="round" />
              <path d="M90 72 Q122 88 151 78" stroke="url(#xmas-ribbon-grad)" strokeWidth="4.4" strokeLinecap="round" />
              <path d="M92 70.6 Q122 86 149 76.8" stroke="#FCA5A5" strokeOpacity="0.45" strokeWidth="1" strokeLinecap="round" />

              {/* Ruy băng tầng 2-3 */}
              <path d="M71 112 Q122 137 171 117" stroke="#450610" strokeOpacity="0.35" strokeWidth="6.5" strokeLinecap="round" />
              <path d="M71 111 Q122 136 171 116" stroke="url(#xmas-ribbon-grad)" strokeWidth="4.8" strokeLinecap="round" />
              <path d="M74 109.5 Q122 134 168 114.6" stroke="#FCA5A5" strokeOpacity="0.45" strokeWidth="1" strokeLinecap="round" />

              {/* Ruy băng tầng 3-4 */}
              <path d="M56 154 Q122 186 187 159" stroke="#450610" strokeOpacity="0.35" strokeWidth="7" strokeLinecap="round" />
              <path d="M56 153 Q122 185 187 158" stroke="url(#xmas-ribbon-grad)" strokeWidth="5.2" strokeLinecap="round" />
              <path d="M59 151.3 Q122 182.8 184 156.4" stroke="#FCA5A5" strokeOpacity="0.42" strokeWidth="1.1" strokeLinecap="round" />

              {/* Ruy băng tầng 4-5 */}
              <path d="M40 198 Q122 234 202 201" stroke="#450610" strokeOpacity="0.35" strokeWidth="7.2" strokeLinecap="round" />
              <path d="M40 197 Q122 233 202 200" stroke="url(#xmas-ribbon-grad)" strokeWidth="5.4" strokeLinecap="round" />
              <path d="M44 195.2 Q122 230.6 198 198.2" stroke="#FCA5A5" strokeOpacity="0.42" strokeWidth="1.1" strokeLinecap="round" />
            </g>

            {/* Quả châu thủy tinh bóng (đỏ đậm chủ đạo xen xanh lá) */}
            {[
              { cx: 112, cy: 62, r: 4.5, red: true },
              { cx: 132, cy: 68, r: 4.2, red: false },
              { cx: 92, cy: 100, r: 5.5, red: true },
              { cx: 124, cy: 96, r: 5.2, red: true },
              { cx: 150, cy: 104, r: 5, red: false },
              { cx: 74, cy: 141, r: 6.2, red: true },
              { cx: 108, cy: 136, r: 5.8, red: false },
              { cx: 142, cy: 142, r: 6.2, red: true },
              { cx: 168, cy: 146, r: 5.6, red: true },
              { cx: 56, cy: 184, r: 6.6, red: true },
              { cx: 94, cy: 180, r: 6.4, red: true },
              { cx: 132, cy: 184, r: 6.2, red: false },
              { cx: 174, cy: 186, r: 6.5, red: true },
              { cx: 48, cy: 230, r: 7, red: true },
              { cx: 88, cy: 226, r: 6.8, red: false },
              { cx: 124, cy: 234, r: 7.2, red: true },
              { cx: 162, cy: 228, r: 6.8, red: true },
              { cx: 194, cy: 232, r: 6.4, red: false },
            ].map((b, idx) => (
              <g key={idx} transform={`translate(${b.cx}, ${b.cy})`}>
                <rect x="-1.6" y={-b.r - 1.8} width="3.2" height="2.2" rx="0.6" fill="#0B3B21" />
                <circle
                  cx="0"
                  cy="0"
                  r={b.r}
                  fill={`url(#${b.red ? 'xmas-bauble-red' : 'xmas-bauble-green'})`}
                />
                <ellipse
                  cx={-b.r * 0.34}
                  cy={-b.r * 0.34}
                  rx={b.r * 0.22}
                  ry={b.r * 0.34}
                  transform={`rotate(-25 ${-b.r * 0.34} ${-b.r * 0.34})`}
                  fill={b.red ? '#FCA5A5' : '#86EFAC'}
                  fillOpacity="0.58"
                />
              </g>
            ))}

            {/* Đèn nhấp nháy đỏ & xanh lá dịu ấm trên tán thông */}
            {[
              { cx: 120, cy: 48, red: false, delay: '0s' },
              { cx: 102, cy: 84, red: true, delay: '0.35s' },
              { cx: 138, cy: 89, red: false, delay: '0.7s' },
              { cx: 84, cy: 125, red: false, delay: '0.2s' },
              { cx: 118, cy: 120, red: true, delay: '0.55s' },
              { cx: 156, cy: 127, red: true, delay: '0.95s' },
              { cx: 66, cy: 167, red: true, delay: '0.15s' },
              { cx: 106, cy: 162, red: false, delay: '0.6s' },
              { cx: 148, cy: 166, red: true, delay: '1.05s' },
              { cx: 184, cy: 170, red: false, delay: '0.4s' },
              { cx: 68, cy: 212, red: false, delay: '0.8s' },
              { cx: 112, cy: 214, red: true, delay: '0.25s' },
              { cx: 152, cy: 210, red: false, delay: '0.65s' },
              { cx: 188, cy: 216, red: true, delay: '1.1s' },
            ].map((l, idx) => (
              <g
                key={idx}
                className="theme-fairy-bulb-svg"
                style={{ animationDelay: l.delay }}
              >
                <circle
                  cx={l.cx}
                  cy={l.cy}
                  r="6"
                  fill={l.red ? '#EF4444' : '#22C55E'}
                  fillOpacity="0.3"
                />
                <circle
                  cx={l.cx}
                  cy={l.cy}
                  r="2.6"
                  fill={l.red ? '#FCA5A5' : '#86EFAC'}
                />
              </g>
            ))}

            {/* Ngôi sao đỉnh cây đa giác cắt khối đỏ ruby */}
            <g transform="translate(120, 20)">
              <circle cx="0" cy="0" r="22" fill="url(#xmas-star-halo)" />
              <path
                d="M0 -15 L4.2 -4.6 L15.4 -4.6 L6.4 2.2 L9.8 13 L0 6.6 L-9.8 13 L-6.4 2.2 L-15.4 -4.6 L-4.2 -4.6 Z"
                fill="#DC2626"
                stroke="#FCA5A5"
                strokeWidth="0.9"
                strokeLinejoin="round"
              />
              {/* Mặt cắt tạo khối 3D trên ngôi sao */}
              <path d="M0 -15 L0 6.6 L9.8 13 L6.4 2.2 L15.4 -4.6 L4.2 -4.6 Z" fill="#991B1B" fillOpacity="0.45" />
              <circle cx="0" cy="0" r="2.2" fill="#FCA5A5" fillOpacity="0.85" />
            </g>

            {/* Hộp quà 3D đỏ đậm - xanh lá dưới gốc cây */}
            {/* Hộp trái (Đỏ đậm thắt nơ xanh lá) */}
            <g transform="translate(46, 256)">
              <rect x="2" y="8" width="38" height="28" rx="2.5" fill="#881324" />
              <rect x="28" y="8" width="12" height="28" rx="1.5" fill="#5E0916" />
              <rect x="0" y="3" width="42" height="7" rx="2" fill="#B91C1C" />
              <rect x="18" y="3" width="6" height="33" fill="#15803D" />
              <rect x="2" y="18" width="38" height="5" fill="#15803D" />
              {/* Nơ */}
              <path d="M21 3 C14 -4, 9 1, 18 3 M21 3 C28 -4, 33 1, 24 3" stroke="#22C55E" strokeWidth="2.4" strokeLinecap="round" />
            </g>

            {/* Hộp phải (Xanh lá thắt nơ đỏ) */}
            <g transform="translate(152, 252)">
              <rect x="2" y="8" width="40" height="31" rx="2.5" fill="#145331" />
              <rect x="29" y="8" width="13" height="31" rx="1.5" fill="#0B331D" />
              <rect x="0" y="3" width="44" height="7" rx="2" fill="#166534" />
              <rect x="19" y="3" width="6" height="36" fill="#DC2626" />
              <rect x="2" y="20" width="40" height="5" fill="#DC2626" />
              {/* Nơ */}
              <path d="M22 3 C15 -4, 10 1, 19 3 M22 3 C29 -4, 34 1, 25 3" stroke="#EF4444" strokeWidth="2.4" strokeLinecap="round" />
            </g>

            {/* Hộp nhỏ phía trước bên trái thân cây */}
            <g transform="translate(88, 268)">
              <rect x="1" y="5" width="26" height="20" rx="2" fill="#991B1B" />
              <rect x="0" y="2" width="28" height="5" rx="1.5" fill="#DC2626" />
              <rect x="11.5" y="2" width="5" height="23" fill="#16A34A" />
              <path d="M14 2 C9 -3, 6 0.5, 12 2 M14 2 C19 -3, 22 0.5, 16 2" stroke="#22C55E" strokeWidth="2" strokeLinecap="round" />
            </g>
          </svg>
        </div>
      )}

      {/* CREATE NOVEL MODAL */}
      {showCreateNovel && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowCreateNovel(false)}
        >
          <form
            onSubmit={handleSubmitCreateNovel}
            onClick={e => e.stopPropagation()}
            className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#3E2723] flex items-center gap-2">
                <FolderPlus size={18} className="text-[#5D4037]" />
                Tạo bộ truyện mới
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateNovel(false)}
                className="p-1 rounded hover:bg-[#EFEBE9] text-[#8D6E63]"
              >
                <X size={16} />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5D4037] mb-1.5">
                Tên bộ truyện
              </label>
              <input
                type="text"
                value={newNovelName}
                onChange={(e) => setNewNovelName(e.target.value)}
                placeholder="Ví dụ: Quỷ Bí Chi Chủ..."
                autoFocus
                className="w-full px-3 py-2 rounded-lg border border-[#D7CCC8] bg-white text-sm text-[#3E2723] outline-none focus:border-[#4E342E]"
              />
              {novelError && (
                <p className="text-xs text-red-600 mt-1.5">{novelError}</p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateNovel(false)}
                className="px-4 py-2 rounded-lg border border-[#D7CCC8] text-xs font-bold text-[#5D4037] hover:bg-[#EFEBE9] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isCreatingNovel || !newNovelName.trim()}
                className="px-4 py-2 rounded-lg bg-[#3E2723] hover:bg-[#4E342E] disabled:opacity-50 text-[#FFECB3] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {isCreatingNovel && <Loader2 size={13} className="animate-spin" />}
                Tạo truyện
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE CHAPTER MODAL */}
      {showCreateChapter && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowCreateChapter(false)}
        >
          <form
            onSubmit={handleSubmitCreateChapter}
            onClick={e => e.stopPropagation()}
            className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#3E2723] flex items-center gap-2">
                  <FileText size={18} className="text-[#5D4037]" />
                  Tạo chương mới
                </h2>
                <p className="text-xs text-[#795548] mt-0.5">
                  Bộ truyện: <span className="font-semibold text-[#3E2723]">{createChapterNovelId ? (novelMap.get(createChapterNovelId) || 'Bộ truyện') : 'Chưa phân loại'}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateChapter(false)}
                className="p-1 rounded hover:bg-[#EFEBE9] text-[#8D6E63]"
              >
                <X size={16} />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5D4037] mb-1.5">
                Tên chương
              </label>
              <input
                type="text"
                value={newChapterName}
                onChange={(e) => {
                  setNewChapterName(e.target.value);
                  if (chapterError) setChapterError(null);
                }}
                placeholder="Ví dụ: Chương 1: Khởi đầu..."
                autoFocus
                className="w-full px-3 py-2 rounded-lg border border-[#D7CCC8] bg-white text-sm text-[#3E2723] outline-none focus:border-[#4E342E]"
              />
              {chapterError && (
                <p className="text-xs text-red-600 mt-1.5">{chapterError}</p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateChapter(false)}
                className="px-4 py-2 rounded-lg border border-[#D7CCC8] text-xs font-bold text-[#5D4037] hover:bg-[#EFEBE9] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isCreatingChapter || !newChapterName.trim()}
                className="px-4 py-2 rounded-lg bg-[#3E2723] hover:bg-[#4E342E] disabled:opacity-50 text-[#FFECB3] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {isCreatingChapter && <Loader2 size={13} className="animate-spin" />}
                Tạo & lưu kho
              </button>
            </div>
          </form>
        </div>
      )}

      {/* BATCH ZIP EXPORT MODAL */}
      {showZipModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowZipModal(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="bg-[#FFFDF7] border border-[#D7CCC8] rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#3E2723] flex items-center gap-2">
                <FolderDown size={18} />
                Xuất file ZIP ({zipSelectedIds.size} chương)
              </h2>
              <button
                onClick={() => setShowZipModal(false)}
                className="p-1 rounded hover:bg-[#EFEBE9] text-[#8D6E63]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2 text-xs text-[#3E2723]">
              <label className="flex items-center gap-2 cursor-pointer p-2 rounded-lg border border-[#EFEBE9] hover:bg-[#F5E6D3]/40">
                <input
                  type="checkbox"
                  checked={optExportTable}
                  onChange={(e) => setOptExportTable(e.target.checked)}
                />
                <span className="font-medium">Bản đối chiếu dạng bảng (Raw / VP / DeepL / Edit)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer p-2 rounded-lg border border-[#EFEBE9] hover:bg-[#F5E6D3]/40">
                <input
                  type="checkbox"
                  checked={optExportParallel}
                  onChange={(e) => setOptExportParallel(e.target.checked)}
                />
                <span className="font-medium">Bản song ngữ (Raw + Edit)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer p-2 rounded-lg border border-[#EFEBE9] hover:bg-[#F5E6D3]/40">
                <input
                  type="checkbox"
                  checked={optExportEdit}
                  onChange={(e) => setOptExportEdit(e.target.checked)}
                />
                <span className="font-medium">Chỉ bản Edit hoàn chỉnh</span>
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowZipModal(false)}
                className="px-4 py-2 rounded-lg border border-[#D7CCC8] text-xs font-bold text-[#5D4037] hover:bg-[#EFEBE9] cursor-pointer"
              >
                Hủy
              </button>
              <button
                onClick={performExportZip}
                disabled={isExportingZip || (!optExportTable && !optExportParallel && !optExportEdit)}
                className="px-4 py-2 rounded-lg bg-[#3E2723] hover:bg-[#4E342E] disabled:opacity-50 text-[#FFECB3] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {isExportingZip && <Loader2 size={13} className="animate-spin" />}
                Tải ZIP ngay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
