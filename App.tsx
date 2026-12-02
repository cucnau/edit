
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { AppStatus, TranslationSession, HistoryItem, TranslationResponse, Chapter, CustomTerm, Character, Relationship, TranslationSegment, Novel, ChapterSnapshot, ChapterSnapshotReason, EditProductivityStats } from './types';
import { translateText } from './services/geminiService';
import { alignTextWithAI } from './services/geminiService';
import { exportToExcel } from './services/excelService';
import {
  getNovels,
  createNovel,
  renameNovel,
  listenToNovelsRealtime,
  getChaptersFromCloud,
  getAllChaptersFromCloud,
  listenToAllChaptersRealtime,
  saveChapterToCloud,
  bulkSaveChaptersToCloud,
  deleteChapterFromCloud,
  clearNovelChaptersFromCloud,
  syncFirestoreData,
  listenToFirestoreBundleRealtime,
  getDocCollabSessionFromCloud,
  listenToDocCollabSession,
  saveDocCollabFullSession,
  updateDocCollabFields,
  updateDocCollabSegment,
  updateDocCollabCompleted,
  mergeCollabIntoChapterSnapshot,
  DocCollabCloudData,
  getAllUserCustomTermsFromCloud,
  deleteFirestoreDoc,
  getEditStatsFromCloud,
  saveEditStatsToCloud,
  listenToEditStatsRealtime
} from './services/firestoreService';
import { auth } from './services/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { vietphraseEngine } from './services/vietphraseService';
import { db } from './services/db'; // Import db service
import {
  createEmptyEditStats,
  countWords,
  recordEditActivity,
  mergeEditStats,
  backfillLegacyChaptersIntoStats,
  CURRENT_BACKFILL_VERSION,
  createChapterSnapshotObject,
  appendChapterSnapshot
} from './services/productivityService';
import { TranslationOutput } from './components/TranslationOutput';
import { DictionarySidebar } from './components/DictionarySidebar';
import { WorldInfoPanel } from './components/WorldInfoPanel';
import { HistoryModal } from './components/HistoryModal'; 
import { ChapterArchiveModal } from './components/ChapterArchiveModal';
import { ShortcutModal } from './components/ShortcutModal';
import { QuickContextModal, QuickReplaceParams } from './components/QuickContextModal';
import { ProductivityStatsModal } from './components/ProductivityStatsModal';
import { ChapterVersionsModal } from './components/ChapterVersionsModal';
import { ThemeStoreModal } from './components/ThemeStoreModal';
import { ChristmasLightGarland } from './components/ThemeBackdrop';
import { useAppTheme } from './services/themeService';
import { AuthPanel } from './components/AuthPanel';
import { AdminApprovalModal } from './components/AdminApprovalModal';
import { NovelSelector } from './components/NovelSelector';
import { HomeScreen } from './components/HomeScreen';
import { PWAInstallButton, OfflineIndicator } from './components/PWAControls';
import { BookOpen, Loader2, Eraser, Quote, Layout, History, AlertTriangle, Layers, PenLine, FolderOpen, Keyboard, X, Users, RefreshCw, Smartphone, Laptop, AlignJustify, Type, RotateCcw, ArrowLeft, BarChart3, ScrollText, Palette } from 'lucide-react';
import {
  AccessApprovalRecord,
  isVerifiedAdminUser,
  subscribeAllAccessRequests,
} from './services/accessControlService';
import { checkAndApplyShortcut, getStoredShortcuts, isShortcutsEnabled, syncShortcutsFromCloud, saveStoredShortcuts } from './services/shortcutService';
import { convertToSmartQuotes, cleanTextArtifacts } from './services/textUtils';
import { getScopedStorageItem, setScopedStorageItem, getScopedSessionItem, setScopedSessionItem } from './services/storageScope';

const EXAMPLE_TEXT = "路遥知马力，日久见人心。";

// --- ERROR BOUNDARY COMPONENT ---
class ErrorBoundary extends React.Component<{children: React.ReactNode}, {hasError: boolean, error: any}> {
  state: any;
  props: any;
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }
  componentDidCatch(error: any, errorInfo: any) {
    console.error("ErrorBoundary caught error:", error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
       return (
         <div className="relative z-[1] h-screen flex flex-col items-center justify-center bg-[#F5E6D3] text-[#3E2723] p-8 text-center font-sans">
            <div className="bg-red-100 p-4 rounded-full mb-4">
                <AlertTriangle size={48} className="text-red-600" />
            </div>
            <h1 className="text-2xl font-bold mb-2">Rất tiếc, đã xảy ra lỗi!</h1>
            <p className="mb-6 opacity-80 max-w-md">Ứng dụng gặp sự cố bất ngờ. Vui lòng tải lại trang hoặc kiểm tra lại kết nối.</p>
            
            <div className="bg-white p-4 rounded-lg shadow-sm border border-red-200 text-left overflow-auto max-w-lg w-full max-h-60 mb-6 relative">
                <div className="absolute top-2 right-2 text-[10px] text-red-400 font-bold uppercase tracking-wider">Chi tiết lỗi</div>
                <code className="text-xs text-red-800 font-mono whitespace-pre-wrap block pt-4">{this.state.error?.toString()}</code>
            </div>

            <button 
                onClick={() => window.location.reload()} 
                className="bg-[#3E2723] text-white px-6 py-2.5 rounded-lg hover:bg-[#4E342E] font-bold shadow-lg transition-all active:scale-95"
            >
               Tải lại ứng dụng
            </button>
         </div>
       )
    }
    return this.props.children;
  }
}

// Hàm căn lề bản dịch (nhất là GG Translate thường xuyên gộp đoạn)
const alignTranslation = (rawLines: string[], translation: string): string[] => {
    if (!translation.trim()) return new Array(rawLines.length).fill("");
    
    const tLines = translation.split('\n').map(l => l.trim()).filter(l => l);
    const rLinesWithIndices = rawLines.map((l, i) => ({ text: l.trim(), index: i }));
    const validRLines = rLinesWithIndices.filter(l => l.text);
    
    const result = new Array(rawLines.length).fill("");
    if (validRLines.length === 0 || tLines.length === 0) return result;
    
    // TRƯỜNG HỢP 1: Bản dịch dán vào đã có cấu trúc phân dòng tốt (số dòng dịch dán vào nhiều hoặc gần bằng số dòng raw)
    // Ta ưu tiên map 1-1 theo dòng gốc để giữ nguyên vẹn cấu trúc xuống dòng cực chuẩn của người dùng dán vào
    if (tLines.length === validRLines.length || Math.abs(tLines.length - validRLines.length) <= 1 && tLines.length >= validRLines.length * 0.9) {
        let tIdx = 0;
        validRLines.forEach((rLine, i) => {
            if (tIdx < tLines.length) {
                // Nếu đây là dòng cuối cùng, gom hết các dòng dịch dán vào còn thừa (nếu có)
                if (i === validRLines.length - 1) {
                    result[rLine.index] = tLines.slice(tIdx).join(" ");
                } else {
                    result[rLine.index] = tLines[tIdx++];
                }
            }
        });
        return result;
    }
    
    // TRƯỜNG HỢP 2: Bản dịch thực sự bị dính cục (ví dụ chỉ có 1 hoặc 2 dòng dính liền, trong khi raw có nhiều dòng)
    // Lúc này mới áp dụng thuật toán tách câu thông minh dựa trên tỷ lệ độ dài ký tự của dòng gốc
    const translationText = tLines.join(" ");
    // Tách thành các câu bằng regex mạnh mẽ hỗ trợ cả dấu câu dịch tiếng Trung lẫn tiếng Việt
    const sentences = translationText.match(/[^.!?。！？]+(?:[.!?。！？]+(?:['"”\] \t])*?|(?=\s*$))/g) || [translationText];
    const cleanSentences = sentences.map(s => s.trim()).filter(s => s);
    
    if (cleanSentences.length === 0) return result;
    
    // Tính toán trọng số dựa trên độ dài ký tự thô của dòng gốc (bỏ dấu cách và dấu câu Trung)
    const rawCleanLengths = validRLines.map(r => {
        const cleanText = r.text.replace(/[\s\p{P}]/gu, '');
        return cleanText.length || 1;
    });
    
    const totalRawLength = rawCleanLengths.reduce((sum, l) => sum + l, 0) || 1;
    const targetProportions = rawCleanLengths.map(l => l / totalRawLength);
    
    // Tổng chiều dài ký tự tiếng Việt đã dịch
    const totalTransLength = cleanSentences.reduce((sum, s) => sum + s.length, 0) || 1;
    
    let sentenceIdx = 0;
    
    validRLines.forEach((rLine, i) => {
        // Dòng cuối cùng nhận toàn bộ những câu còn lại
        if (i === validRLines.length - 1) {
            const assigned = cleanSentences.slice(sentenceIdx);
            result[rLine.index] = assigned.join(" ");
            return;
        }
        
        const lineTarget = totalTransLength * targetProportions[i];
        const lineSentences: string[] = [];
        let currentLineLength = 0;
        
        while (sentenceIdx < cleanSentences.length) {
            const sentence = cleanSentences[sentenceIdx];
            
            // Bắt buộc lấy ít nhất 1 câu đầu tiên cho dòng này để tránh bị trống dòng vô lý
            if (lineSentences.length === 0) {
                lineSentences.push(sentence);
                currentLineLength += sentence.length;
                sentenceIdx++;
                continue;
            }
            
            // RÀO CHẮN BẢO VỆ: Đảm bảo chừa đủ số câu tối thiểu cho các dòng còn lại tiếp theo
            const remainingSentencesAfterThis = cleanSentences.length - sentenceIdx - 1;
            const remainingLinesAfterThis = validRLines.length - 1 - i;
            if (remainingSentencesAfterThis < remainingLinesAfterThis) {
                break;
            }
            
            // Tính khoảng cách tới độ dài mục tiêu để quyết định xem có nên lấy câu này không
            const distWithout = Math.abs(lineTarget - currentLineLength);
            const distWith = Math.abs(lineTarget - (currentLineLength + sentence.length));
            
            if (distWith > distWithout) {
                // cân bằng tối ưu hơn nếu dừng trước khi lấy câu này
                break;
            }
            
            lineSentences.push(sentence);
            currentLineLength += sentence.length;
            sentenceIdx++;
        }
        
        result[rLine.index] = lineSentences.join(" ");
    });
    
    return result;
};

const sanitizeResult = (result: TranslationResponse | null): TranslationResponse | null => {
    if (!result) return null;
    try {
        return {
            ...result,
            segments: (result.segments || []).map(s => ({
                source: (s.source || "").trim(),
                natural: convertToSmartQuotes(cleanTextArtifacts(s.natural || "").replace(/\n+$/, "")),
                quick: cleanTextArtifacts(s.quick || "").replace(/\n+$/, ""),
                deepl: (s.deepl || "").trim().replace(/\n+$/, "")
            })),
            naturalTranslation: convertToSmartQuotes(cleanTextArtifacts(result.naturalTranslation || "").replace(/\n+$/, "")),
            quickTrans: cleanTextArtifacts(result.quickTrans || "").replace(/\n+$/, ""),
            deeplTranslation: (result.deeplTranslation || "").trim().replace(/\n+$/, ""),
            vocabulary: result.vocabulary || []
        };
    } catch (e) {
        console.warn("Sanitize failed, keeping original", e);
        return result;
    }
};

const createNewSession = (docKey?: string, novelId?: string): TranslationSession => ({
  id: 'session_main',
  docKey: docKey || `draft_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
  name: `Edit`,
  inputText: '',
  deeplText: '',
  preEditedText: '',
  status: AppStatus.IDLE,
  result: null,
  resultUpdatedAt: 0,
  error: null,
  modelId: 'auto',
  currentHistoryId: undefined,
  currentChapterId: undefined,
  customTerms: [],
  sheetUrl: '',
  currentNovelId: novelId,
  characters: [],    
  relationships: [], 
  notes: '',
  completedSegments: []
});

function AppContent() {
  // --- STATE ---
  const [appThemeId] = useAppTheme();
  const [activeView, setActiveView] = useState<'home' | 'editor'>(() => {
    try {
      const savedTabView = getScopedSessionItem('tab_active_view');
      return savedTabView === 'editor' ? 'editor' : 'home';
    } catch {
      return 'home';
    }
  });

  useEffect(() => {
    try {
      setScopedSessionItem('tab_active_view', activeView);
    } catch {}
  }, [activeView]);

  const [novels, setNovels] = useState<Novel[]>(() => {
    try {
      const cached = getScopedStorageItem('app_novels_cache');
      const parsed = cached ? JSON.parse(cached) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [homeNovelFilter, setHomeNovelFilter] = useState<string>('');
  const [isSignedIn, setIsSignedIn] = useState<boolean>(() => !!auth.currentUser);
  const [isAdminUser, setIsAdminUser] = useState<boolean>(() => isVerifiedAdminUser(auth.currentUser));
  const [showAdminApprovals, setShowAdminApprovals] = useState<boolean>(false);
  const [adminAccessRequests, setAdminAccessRequests] = useState<AccessApprovalRecord[]>([]);
  const [adminApprovalError, setAdminApprovalError] = useState<string | null>(null);
  const [isLoadingHomeData, setIsLoadingHomeData] = useState<boolean>(false);

  const [mode, setMode] = useState<'edit' | 'beta'>(() => {
    try {
      const savedMode = getScopedStorageItem('app_mode');
      return (savedMode === 'beta' || savedMode === 'edit') ? savedMode : 'edit';
    } catch (e) {
      return 'edit';
    }
  });

  useEffect(() => {
    try {
      setScopedStorageItem('app_mode', mode);
    } catch (e) {}
  }, [mode]);

  const [session, setSession] = useState<TranslationSession>(() => {
    try {
      const savedTabSnapshot = getScopedSessionItem('tab_session_snapshot');
      if (savedTabSnapshot) {
        const parsed = JSON.parse(savedTabSnapshot);
        const sanitizedRes = sanitizeResult(parsed.result);
        const hasSegments = Boolean(sanitizedRes?.segments && sanitizedRes.segments.length > 0);
        return {
          ...createNewSession(parsed.docKey, parsed.currentNovelId),
          ...parsed,
          status: hasSegments ? AppStatus.SUCCESS : (parsed.status === AppStatus.ERROR ? AppStatus.ERROR : AppStatus.IDLE),
          customTerms: [],
          result: sanitizedRes
        };
      }
      return createNewSession();
    } catch (e) {
      console.error("Failed to load session", e);
      return createNewSession();
    }
  });

  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try {
      const saved = getScopedStorageItem('app_history');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  });
  const [showHistory, setShowHistory] = useState(false);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [showChapters, setShowChapters] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showQuickContext, setShowQuickContext] = useState(false);
  const [showProductivityStats, setShowProductivityStats] = useState(false);
  const [showChapterVersions, setShowChapterVersions] = useState(false);
  const [showThemeStore, setShowThemeStore] = useState(false);
  const [editStats, setEditStats] = useState<EditProductivityStats>(() => createEmptyEditStats());
  const editStatsRef = useRef<EditProductivityStats>(editStats);
  editStatsRef.current = editStats;
  const statsSyncTimerRef = useRef<any>(null);
  const [localStatsLoaded, setLocalStatsLoaded] = useState(false);
  const [cloudStatsLoaded, setCloudStatsLoaded] = useState(false);
  const [showMobileDict, setShowMobileDict] = useState(false);
  const [showMobileWorld, setShowMobileWorld] = useState(false);
  const [shortcuts, setShortcuts] = useState(() => getStoredShortcuts(session.currentNovelId));
  const [shortcutsEnabled, setShortcutsEnabled] = useState(() => isShortcutsEnabled());
  const [vpLoaded, setVpLoaded] = useState(false);
  const [currentFont, setCurrentFont] = useState<string>(() => {
    return getScopedStorageItem('app_font') || 'default';
  });

  useEffect(() => {
    document.body.setAttribute('data-app-font', currentFont);
    setScopedStorageItem('app_font', currentFont);
    
    // Phát sự kiện để tất cả các ô textarea trong bảng tự động tính lại chiều cao (tránh khoảng trống thừa)
    window.dispatchEvent(new Event('app_font_changed'));
    window.dispatchEvent(new Event('resize'));
    const t1 = setTimeout(() => {
      window.dispatchEvent(new Event('app_font_changed'));
      window.dispatchEvent(new Event('resize'));
    }, 50);
    const t2 = setTimeout(() => {
      window.dispatchEvent(new Event('app_font_changed'));
      window.dispatchEvent(new Event('resize'));
    }, 150);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [currentFont]);

  useEffect(() => {
    const novelId = session.currentNovelId;
    setShortcuts(getStoredShortcuts(novelId));
    if (!novelId || !isSignedIn || !auth.currentUser) return;

    syncShortcutsFromCloud(novelId).then(cloudList => {
      if (cloudList) setShortcuts(cloudList);
    }).catch(console.warn);

    const unsubShortcuts = listenToFirestoreBundleRealtime<any>('shortcut', novelId, (liveShortcuts, meta) => {
      if (meta.hasPendingWrites) return;
      const scopedList = liveShortcuts.map(s => ({ ...s, novelId }));
      saveStoredShortcuts(scopedList, novelId, true);
      setShortcuts(scopedList);
    });

    return () => {
      if (unsubShortcuts) unsubShortcuts();
    };
  }, [session.currentNovelId, isSignedIn]);

  // Khi đổi truyện hoặc đăng nhập xong: Tải & lắng nghe realtime Nhân vật, Xưng hô & Từ vựng của đúng truyện này
  useEffect(() => {
    const novelId = session.currentNovelId;
    if (!novelId || !isSignedIn || !auth.currentUser) return;

    let isMounted = true;

    const applyNovelBundlesToState = (updates: {
      chars?: Character[];
      rels?: Relationship[];
      terms?: CustomTerm[];
    }) => {
      if (!isMounted) return;
      const snapshot = sessionRef.current;
      if (snapshot.currentNovelId !== novelId) return;

      const buildUpdatedLists = (base: TranslationSession) => {
        const nextChars = updates.chars !== undefined
          ? [
              ...(base.characters || []).filter(c => c.novelId && c.novelId !== novelId),
              ...updates.chars.map(c => ({ ...c, novelId }))
            ]
          : base.characters || [];

        const nextRels = updates.rels !== undefined
          ? [
              ...(base.relationships || []).filter(r => r.novelId && r.novelId !== novelId),
              ...updates.rels.map(r => ({ ...r, novelId }))
            ]
          : base.relationships || [];

        const nextTerms = updates.terms !== undefined
          ? [
              ...(base.customTerms || []).filter(t => t.novelId && t.novelId !== novelId),
              ...updates.terms.map(t => ({ ...t, novelId }))
            ]
          : base.customTerms || [];

        const novelChars = nextChars.filter(c => c.novelId === novelId);
        const novelTerms = nextTerms.filter(t => t.novelId === novelId);
        const customMap = new Map<string, string>();
        novelChars.forEach(c => {
          if (c.chineseName && c.vietName) customMap.set(c.chineseName.trim(), c.vietName.trim());
        });
        novelTerms.forEach(t => {
          if (t.term && t.meaning) customMap.set(t.term.trim(), t.meaning.trim());
        });

        return { nextChars, nextRels, nextTerms, customMap };
      };

      const sideEffectData = buildUpdatedLists(snapshot);
      if (updates.terms !== undefined) {
        db.bulkSaveCustomTerms(sideEffectData.nextTerms).catch(console.warn);
      }
      vietphraseEngine.setCustomMap(sideEffectData.customMap);
      vietphraseEngine.notify();

      setSession(prev => {
        if (prev.currentNovelId !== novelId) return prev;

        const { nextChars, nextRels, nextTerms, customMap } = buildUpdatedLists(prev);

        let updatedResult = prev.result;
        if (prev.result?.segments && prev.result.segments.length > 0) {
          const updatedSegments = prev.result.segments.map(seg => ({
            ...seg,
            quick: seg.source ? (vietphraseEngine.translate(seg.source, customMap) || seg.quick || '') : (seg.quick || '')
          }));
          updatedResult = {
            ...prev.result,
            segments: updatedSegments,
            quickTrans: updatedSegments.map(s => s.quick).join('\n')
          };
        }

        return {
          ...prev,
          characters: nextChars,
          relationships: nextRels,
          customTerms: nextTerms,
          result: updatedResult
        };
      });
    };

    (async () => {
      try {
        const [cloudChars, cloudRels, cloudVocab] = await Promise.all([
          syncFirestoreData<Character>('char', novelId, 'GET').catch(() => [] as Character[]),
          syncFirestoreData<Relationship>('rel', novelId, 'GET').catch(() => [] as Relationship[]),
          syncFirestoreData<CustomTerm>('vocab', novelId, 'GET').catch(() => [] as CustomTerm[])
        ]);

        applyNovelBundlesToState({
          chars: cloudChars,
          rels: cloudRels,
          terms: cloudVocab
        });
      } catch (err) {
        console.warn("Lỗi tải dữ liệu truyện từ Cloud:", err);
      }
    })();

    const unsubChars = listenToFirestoreBundleRealtime<Character>('char', novelId, (items, meta) => {
      if (meta.hasPendingWrites) return;
      applyNovelBundlesToState({ chars: items });
    });
    const unsubRels = listenToFirestoreBundleRealtime<Relationship>('rel', novelId, (items, meta) => {
      if (meta.hasPendingWrites) return;
      applyNovelBundlesToState({ rels: items });
    });
    const unsubVocab = listenToFirestoreBundleRealtime<CustomTerm>('vocab', novelId, (items, meta) => {
      if (meta.hasPendingWrites) return;
      applyNovelBundlesToState({ terms: items });
    });

    return () => {
      isMounted = false;
      if (unsubChars) unsubChars();
      if (unsubRels) unsubRels();
      if (unsubVocab) unsubVocab();
    };
  }, [session.currentNovelId, isSignedIn]);

  useEffect(() => {
    const handleUpdate = () => {
      setShortcuts(getStoredShortcuts(session.currentNovelId));
      setShortcutsEnabled(isShortcutsEnabled());
    };
    window.addEventListener('shortcuts_updated', handleUpdate);
    window.addEventListener('shortcuts_toggle', handleUpdate);
    return () => {
      window.removeEventListener('shortcuts_updated', handleUpdate);
      window.removeEventListener('shortcuts_toggle', handleUpdate);
    };
  }, [session.currentNovelId]);
  
  // Undo/Redo/Focus states
  const [undoStack, setUndoStack] = useState<string[][]>([]);
  const [redoStack, setRedoStack] = useState<string[][]>([]);
  const [isFocusMode, setIsFocusMode] = useState(false);

  // --- REAL-TIME DEVICE IDENTIFIER & LEVEL 1 + LEVEL 2 SYNC STATE ---
  const deviceId = useMemo(() => {
    try {
      let id = getScopedSessionItem('app_device_id');
      if (!id) {
        id = 'dev_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 7);
        setScopedSessionItem('app_device_id', id);
      }
      return id;
    } catch (e) {
      return 'dev_' + Math.random().toString(36).substring(2, 9);
    }
  }, []);

  const [realtimeNotify, setRealtimeNotify] = useState<string | null>(null);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const chaptersRef = useRef(chapters);
  chaptersRef.current = chapters;
  const historyRef = useRef(history);
  historyRef.current = history;

  // Level 2 timestamp tracking (per-document, per-segment, per-field)
  const localResultResetAtRef = useRef<number>(0);
  const localSegmentTsRef = useRef<Record<number, number>>({});
  const localCompletedTsRef = useRef<Record<number, number>>({});
  const localFieldTsRef = useRef<Record<string, number>>({});
  const fieldSyncTimerRef = useRef<any>(null);
  const pendingFieldsRef = useRef<{ inputText?: string; deeplText?: string; preEditedText?: string }>({});
  const chapterSaveTimerRef = useRef<any>(null);

  const activeDocKey = useMemo(() => {
    if (activeView !== 'editor') return '';
    return session.currentChapterId || session.docKey || '';
  }, [activeView, session.currentChapterId, session.docKey]);

  const showSyncToast = (msg = "Đã đồng bộ từ thiết bị khác") => {
    setRealtimeNotify(msg);
    setTimeout(() => setRealtimeNotify(null), 2400);
  };

  const saveChapterOfflineSafe = async (chapter: Chapter, waitForCloud = true) => {
    const localPending: Chapter = { ...chapter, pendingSync: true };
    setChapters(prev => [localPending, ...prev.filter(c => c.id !== localPending.id)].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)));
    const localSavePromise = db.saveChapter(localPending).catch(console.warn);
    if (waitForCloud) {
      await localSavePromise;
    } else {
      await Promise.race([localSavePromise, new Promise<void>(res => setTimeout(res, 80))]);
    }

    if (auth.currentUser && (typeof navigator === 'undefined' || navigator.onLine)) {
      const cloudSavePromise = (async () => {
        try {
          await saveChapterToCloud(localPending);
          const syncedChap: Chapter = { ...chapter, pendingSync: false };
          await db.saveChapter(syncedChap).catch(console.warn);
          setChapters(prev => prev.map(c => (c.id === syncedChap.id ? syncedChap : c)));
        } catch (err) {
          console.warn("Lưu chương lên Cloud thất bại (đã giữ bản ngoại tuyến để đồng bộ lại sau):", err);
        }
      })();
      if (waitForCloud) {
        await cloudSavePromise;
      }
    }
  };

  // --- THEO DÕI & ĐỒNG BỘ THỐNG KÊ NĂNG SUẤT EDIT ---
  useEffect(() => {
    db.getEditStats().then(localStats => {
      if (localStats) {
        setEditStats(prev => {
          const merged = mergeEditStats(prev, localStats);
          editStatsRef.current = merged;
          return merged;
        });
      }
    }).catch(console.warn).finally(() => {
      setLocalStatsLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (!isSignedIn || !auth.currentUser) {
      setCloudStatsLoaded(false);
      return;
    }
    let unsubStats: (() => void) | null = null;
    setCloudStatsLoaded(false);

    (async () => {
      try {
        const [localStats, cloudStats] = await Promise.all([
          db.getEditStats().catch(() => null),
          getEditStatsFromCloud().catch(() => null)
        ]);
        const baseLocal = mergeEditStats(editStatsRef.current, localStats);
        const merged = mergeEditStats(baseLocal, cloudStats);
        editStatsRef.current = merged;
        setEditStats(merged);
        db.saveEditStats(merged).catch(console.warn);

        if ((baseLocal.updatedAt || 0) > (cloudStats?.updatedAt || 0)) {
          saveEditStatsToCloud(merged).catch(console.warn);
        }
      } finally {
        setCloudStatsLoaded(true);
      }
    })();

    unsubStats = listenToEditStatsRealtime((cloudStats) => {
      const merged = mergeEditStats(editStatsRef.current, cloudStats);
      if (
        (merged.updatedAt || 0) !== (editStatsRef.current.updatedAt || 0) ||
        (merged.legacyBackfilledAt || 0) !== (editStatsRef.current.legacyBackfilledAt || 0)
      ) {
        editStatsRef.current = merged;
        setEditStats(merged);
        db.saveEditStats(merged).catch(console.warn);
      }
    });

    return () => {
      if (unsubStats) unsubStats();
    };
  }, [isSignedIn]);

  // Tự động quét 1 lần duy nhất số liệu từ các chương cũ đã lưu (chỉ tính đoạn đã tick)
  useEffect(() => {
    if (!localStatsLoaded) return;
    if (isSignedIn && (!cloudStatsLoaded || isLoadingHomeData)) return;
    if ((editStatsRef.current.backfillVersion || 0) >= CURRENT_BACKFILL_VERSION && editStatsRef.current.legacyBackfilledAt) return;

    const activeChapters = (chapters || []).filter(c => c && !c.deletedAt);
    if (activeChapters.length === 0) return;

    const backfilled = backfillLegacyChaptersIntoStats(editStatsRef.current, activeChapters);
    if (backfilled.legacyBackfilledAt) {
      editStatsRef.current = backfilled;
      setEditStats(backfilled);
      db.saveEditStats(backfilled).catch(console.warn);
      if (auth.currentUser) {
        saveEditStatsToCloud(backfilled).catch(console.warn);
      }
    }
  }, [localStatsLoaded, isSignedIn, cloudStatsLoaded, isLoadingHomeData, chapters]);

  const trackEditActivity = (params: { wordsDelta?: number; segmentsDelta?: number; chapterId?: string }) => {
    const nextStats = recordEditActivity(editStatsRef.current, {
      deviceId,
      wordsDelta: params.wordsDelta,
      segmentsDelta: params.segmentsDelta,
      chapterId: params.chapterId
    });
    if (nextStats === editStatsRef.current) return;

    editStatsRef.current = nextStats;
    setEditStats(nextStats);
    db.saveEditStats(nextStats).catch(console.warn);

    if (auth.currentUser) {
      if (statsSyncTimerRef.current) clearTimeout(statsSyncTimerRef.current);
      statsSyncTimerRef.current = setTimeout(() => {
        saveEditStatsToCloud(editStatsRef.current).catch(console.warn);
      }, 1500);
    }
  };

  // --- QUẢN LÝ LỊCH SỬ PHIÊN BẢN TỪNG CHƯƠNG ---
  const attachSnapshotToChapter = async (
    chapterId: string,
    label: string,
    reason: ChapterSnapshotReason,
    segmentsOverride?: TranslationSegment[],
    completedOverride?: number[]
  ) => {
    const targetChap = chaptersRef.current.find(c => c.id === chapterId && !c.deletedAt);
    if (!targetChap) return;
    const segs = segmentsOverride || targetChap.result?.segments || [];
    if (segs.length === 0) return;
    const comp = completedOverride !== undefined ? completedOverride : (targetChap.completedSegments || []);

    const newSnap = createChapterSnapshotObject({
      segments: segs,
      completedSegments: comp,
      label,
      reason
    });
    const nextSnapshots = appendChapterSnapshot(targetChap.snapshots, newSnap);
    if (nextSnapshots === targetChap.snapshots) return;

    const updatedChap: Chapter = {
      ...targetChap,
      snapshots: nextSnapshots,
      timestamp: Date.now()
    };
    await saveChapterOfflineSafe(updatedChap);
  };

  const handleCreateManualSnapshot = async (label: string) => {
    if (!session.currentChapterId || !session.result?.segments?.length) return;
    const finalLabel = label.trim() || `Mốc lưu lúc ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
    await attachSnapshotToChapter(
      session.currentChapterId,
      finalLabel,
      'manual',
      session.result.segments,
      session.completedSegments || []
    );
  };

  const handleDeleteSnapshot = async (snapshotId: string) => {
    if (!session.currentChapterId) return;
    const targetChap = chaptersRef.current.find(c => c.id === session.currentChapterId);
    if (!targetChap) return;
    const nextSnapshots = (targetChap.snapshots || []).filter(s => s.id !== snapshotId);
    const updatedChap: Chapter = {
      ...targetChap,
      snapshots: nextSnapshots,
      timestamp: Date.now()
    };
    await saveChapterOfflineSafe(updatedChap);
  };

  const handleRestoreSnapshot = async (snapshot: ChapterSnapshot) => {
    const curr = sessionRef.current;
    if (!curr.result) return;

    // Tạo bản sao lưu an toàn của trạng thái hiện tại trước khi khôi phục mốc cũ
    if (curr.currentChapterId && curr.result.segments?.length) {
      await attachSnapshotToChapter(
        curr.currentChapterId,
        `Trước khi khôi phục "${snapshot.label}"`,
        'pre-restore',
        curr.result.segments,
        curr.completedSegments || []
      );
    }

    const currentNaturals = curr.result.segments.map(s => s.natural);
    setUndoStack(prev => [...prev, currentNaturals].slice(-100));
    setRedoStack([]);

    const restoredSegments = snapshot.segments.map(s => ({ ...s }));
    const restoredResult: TranslationResponse = {
      ...curr.result,
      segments: restoredSegments,
      naturalTranslation: restoredSegments.map(s => s.natural || '').join('\n'),
      quickTrans: restoredSegments.map(s => s.quick || '').join('\n'),
      deeplTranslation: restoredSegments.map(s => s.deepl || '').join('\n')
    };
    const restoredCompleted = [...(snapshot.completedSegments || [])];
    const now = Date.now();
    localResultResetAtRef.current = now;

    setSession(prev => ({
      ...prev,
      result: restoredResult,
      completedSegments: restoredCompleted,
      preEditedText: restoredResult.naturalTranslation,
      resultUpdatedAt: now
    }));

    pushFullDocCollabToCloud({
      result: restoredResult,
      completedSegments: restoredCompleted,
      preEditedText: restoredResult.naturalTranslation,
      resultUpdatedAt: now
    });
    await flushChapterProgressNow(restoredResult, restoredCompleted, {
      preEditedText: restoredResult.naturalTranslation
    });
    showSyncToast(`Đã khôi phục mốc "${snapshot.label}"`);
  };

  // Thay thế nhanh nội dung bản Edit trên 1 đoạn, 1 chương, hoặc nhiều chương từ hộp thoại Xem nhanh
  const handleReplaceInChapters = async (
    params: QuickReplaceParams
  ): Promise<{ updatedChapters: number; replacedCount: number }> => {
    const { findText, replaceText, matchCase, targetChapterIds, targetSegment } = params;
    if (!findText) return { updatedChapters: 0, replacedCount: 0 };

    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, matchCase ? 'g' : 'gi');

    const targetIds = targetSegment
      ? [targetSegment.chapterId]
      : (targetChapterIds || []);

    if (targetIds.length === 0) return { updatedChapters: 0, replacedCount: 0 };

    let updatedChapters = 0;
    let totalReplacedCount = 0;
    const now = Date.now();
    const currSession = sessionRef.current;

    for (const chapId of targetIds) {
      const chap = chaptersRef.current.find(c => c.id === chapId && !c.deletedAt);
      if (!chap) continue;

      const isActiveEditing = currSession.currentChapterId === chap.id;
      const baseResult =
        isActiveEditing && currSession.result?.segments?.length
          ? currSession.result
          : chap.result;
      const baseSegments = Array.isArray(baseResult?.segments) ? baseResult.segments : [];
      const baseCompleted = isActiveEditing ? (currSession.completedSegments || []) : (chap.completedSegments || []);
      const completedSet = new Set(baseCompleted);

      let chapterReplacedCount = 0;
      let chapterTickedWordsDiff = 0;
      let nextSegments = baseSegments;
      let nextPreEdited = isActiveEditing ? (currSession.preEditedText || '') : (chap.preEditedText || '');

      if (baseSegments.length > 0) {
        nextSegments = baseSegments.map((seg, idx) => {
          if (targetSegment && idx !== targetSegment.segmentIndex) {
            return seg;
          }
          const orig = seg.natural || '';
          const matches = orig.match(regex);
          if (!matches || matches.length === 0) return seg;

          const updatedNatural = orig.replace(regex, () => replaceText);
          if (updatedNatural === orig) return seg;

          chapterReplacedCount += matches.length;
          if (completedSet.has(idx)) {
            chapterTickedWordsDiff += countWords(updatedNatural) - countWords(orig);
          }
          return { ...seg, natural: updatedNatural };
        });

        if (chapterReplacedCount > 0) {
          nextPreEdited = nextSegments.map(s => s.natural || '').join('\n');
        }
      } else if (nextPreEdited) {
        const matches = nextPreEdited.match(regex);
        if (matches && matches.length > 0) {
          const updatedPre = nextPreEdited.replace(regex, () => replaceText);
          if (updatedPre !== nextPreEdited) {
            chapterReplacedCount += matches.length;
            nextPreEdited = updatedPre;
          }
        }
      }

      if (chapterReplacedCount === 0) continue;

      // Lưu mốc phiên bản trước khi thay thế hàng loạt ở chương này
      let nextSnapshots = chap.snapshots;
      if (baseSegments.length > 0) {
        const preSnap = createChapterSnapshotObject({
          segments: baseSegments,
          completedSegments: baseCompleted,
          label: `Trước thay thế "${findText}" (${new Date(now).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })})`,
          reason: 'pre-replace',
          timestamp: now
        });
        nextSnapshots = appendChapterSnapshot(nextSnapshots, preSnap);
      }

      const nextResult: TranslationResponse = baseResult
        ? {
            ...baseResult,
            segments: nextSegments,
            naturalTranslation: nextSegments.length > 0
              ? nextSegments.map(s => s.natural || '').join('\n')
              : nextPreEdited
          }
        : {
            naturalTranslation: nextPreEdited,
            quickTrans: '',
            sinoVietnamese: '',
            deeplTranslation: '',
            segments: [],
            vocabulary: []
          };

      const updatedChapter: Chapter = {
        ...chap,
        result: nextResult,
        preEditedText: nextPreEdited,
        completedSegments: baseCompleted,
        resultUpdatedAt: now,
        timestamp: now,
        ...(nextSnapshots ? { snapshots: nextSnapshots } : {})
      };

      await saveChapterOfflineSafe(updatedChapter);
      if (chapterTickedWordsDiff !== 0) {
        trackEditActivity({ wordsDelta: chapterTickedWordsDiff, chapterId: chap.id });
      }

      // Nếu chương vừa thay thế đang mở trên trình soạn thảo, đồng bộ ngay vào session
      if (isActiveEditing) {
        if (baseSegments.length > 0) {
          setUndoStack(prev => [...prev, baseSegments.map(s => s.natural || '')].slice(-100));
          setRedoStack([]);
        }
        localResultResetAtRef.current = now;
        setSession(prev => ({
          ...prev,
          result: nextResult,
          preEditedText: nextPreEdited,
          resultUpdatedAt: now
        }));
        pushFullDocCollabToCloud({
          result: nextResult,
          preEditedText: nextPreEdited,
          resultUpdatedAt: now
        });
      }

      updatedChapters += 1;
      totalReplacedCount += chapterReplacedCount;
    }

    return { updatedChapters, replacedCount: totalReplacedCount };
  };

  // Đồng bộ chương hiện tại vào IndexedDB & Cloud dựa trên trạng thái đã hợp nhất mới nhất
  const flushChapterProgressNow = async (
    overrideResult?: TranslationResponse,
    overrideCompleted?: number[],
    overrideFields?: { inputText?: string; deeplText?: string; preEditedText?: string },
    waitForCloud = true
  ) => {
    if (chapterSaveTimerRef.current) {
      clearTimeout(chapterSaveTimerRef.current);
      chapterSaveTimerRef.current = null;
    }
    const curr = sessionRef.current;
    const chapId = curr.currentChapterId;
    if (!chapId) return;

    const targetChap = chaptersRef.current.find(c => c.id === chapId);
    if (!targetChap) return;

    const resToSave = overrideResult || curr.result || targetChap.result || {
      naturalTranslation: '',
      quickTrans: '',
      sinoVietnamese: '',
      deeplTranslation: '',
      segments: [],
      vocabulary: []
    };

    const compToSave = overrideCompleted !== undefined ? overrideCompleted : (curr.completedSegments || []);
    const now = Date.now();
    const updatedChap: Chapter = {
      ...targetChap,
      inputText: overrideFields?.inputText !== undefined ? overrideFields.inputText : curr.inputText,
      deeplText: overrideFields?.deeplText !== undefined ? overrideFields.deeplText : curr.deeplText,
      preEditedText: overrideFields?.preEditedText !== undefined ? overrideFields.preEditedText : curr.preEditedText,
      result: resToSave,
      completedSegments: compToSave,
      resultUpdatedAt: localResultResetAtRef.current || targetChap.resultUpdatedAt || now,
      timestamp: now
    };

    await saveChapterOfflineSafe(updatedChap, waitForCloud);
  };

  const scheduleChapterProgressSave = () => {
    if (!sessionRef.current.currentChapterId) return;
    if (chapterSaveTimerRef.current) clearTimeout(chapterSaveTimerRef.current);
    chapterSaveTimerRef.current = setTimeout(() => {
      flushChapterProgressNow().catch(console.warn);
    }, 1200);
  };

  // Áp dụng cập nhật Level 2 từ thiết bị/tab khác đang mở CÙNG 1 chương/tài liệu
  const applyIncomingDocCollab = (incoming: DocCollabCloudData, showNotify = true) => {
    if (!incoming) return;
    const curr = sessionRef.current;
    const expectedKey = curr.currentChapterId || curr.docKey || '';
    if (incoming.docKey && expectedKey && incoming.docKey !== expectedKey) return;

    const incomingResetTs = incoming.resultUpdatedAt || 0;
    let changed = false;

    // Trường hợp 1: Thiết bị khác vừa phân tích lại, xóa đoạn, hoặc Undo/Redo toàn bộ
    if (incoming.result && incomingResetTs > localResultResetAtRef.current) {
      const sanitizedBase = sanitizeResult(incoming.result);
      if (sanitizedBase) {
        localResultResetAtRef.current = incomingResetTs;
        localSegmentTsRef.current = {};
        localCompletedTsRef.current = {};

        const mergedSegments = sanitizedBase.segments.map(s => ({ ...s }));
        const segEdits = incoming.segmentEdits || {};
        Object.keys(segEdits).forEach(key => {
          const idx = parseInt(key, 10);
          const entry = segEdits[key];
          if (!isNaN(idx) && idx >= 0 && idx < mergedSegments.length && entry && (entry.updatedAt || 0) >= incomingResetTs) {
            if (entry.source !== undefined) mergedSegments[idx].source = entry.source;
            if (entry.natural !== undefined) mergedSegments[idx].natural = entry.natural;
            if (entry.quick !== undefined) mergedSegments[idx].quick = entry.quick;
            if (entry.deepl !== undefined) mergedSegments[idx].deepl = entry.deepl;
            localSegmentTsRef.current[idx] = entry.updatedAt;
          }
        });

        const completedSet = new Set(incoming.completedSegments || []);
        const compEdits = incoming.completedEdits || {};
        Object.keys(compEdits).forEach(key => {
          const idx = parseInt(key, 10);
          const entry = compEdits[key];
          if (!isNaN(idx) && entry && (entry.updatedAt || 0) >= incomingResetTs) {
            if (entry.done) completedSet.add(idx);
            else completedSet.delete(idx);
            localCompletedTsRef.current[idx] = entry.updatedAt;
          }
        });

        const nextResult: TranslationResponse = {
          ...sanitizedBase,
          segments: mergedSegments,
          naturalTranslation: mergedSegments.map(s => s.natural || '').join('\n'),
          quickTrans: mergedSegments.map(s => s.quick || '').join('\n'),
          deeplTranslation: mergedSegments.map(s => s.deepl || '').join('\n')
        };

        setSession(prev => ({
          ...prev,
          currentNovelId: incoming.novelId || prev.currentNovelId,
          inputText: incoming.inputText !== undefined ? incoming.inputText : prev.inputText,
          deeplText: incoming.deeplText !== undefined ? incoming.deeplText : prev.deeplText,
          preEditedText: incoming.preEditedText !== undefined ? incoming.preEditedText : prev.preEditedText,
          status: mergedSegments.length > 0 ? AppStatus.SUCCESS : (incoming.status === AppStatus.ERROR ? AppStatus.ERROR : AppStatus.IDLE),
          result: nextResult,
          resultUpdatedAt: incomingResetTs,
          completedSegments: Array.from(completedSet),
          currentChapterId: incoming.currentChapterId || prev.currentChapterId,
          currentHistoryId: incoming.currentHistoryId || prev.currentHistoryId
        }));
        if (showNotify) showSyncToast();
        return;
      }
    }

    // Trường hợp 2 (Google Docs Level 2): Chỉ hòa trộn các đoạn văn, checkbox và ô nhập liệu mới hơn theo từng khóa
    setSession(prev => {
      let nextInput = prev.inputText;
      let nextDeepl = prev.deeplText;
      let nextPreEdit = prev.preEditedText || '';
      const fTs = incoming.fieldsUpdatedAt || {};

      if (fTs.inputText && fTs.inputText > (localFieldTsRef.current.inputText || 0) && fTs.inputText >= localResultResetAtRef.current && incoming.inputText !== undefined && incoming.inputText !== prev.inputText) {
        nextInput = incoming.inputText;
        localFieldTsRef.current.inputText = fTs.inputText;
        changed = true;
      }
      if (fTs.deeplText && fTs.deeplText > (localFieldTsRef.current.deeplText || 0) && fTs.deeplText >= localResultResetAtRef.current && incoming.deeplText !== undefined && incoming.deeplText !== prev.deeplText) {
        nextDeepl = incoming.deeplText;
        localFieldTsRef.current.deeplText = fTs.deeplText;
        changed = true;
      }
      if (fTs.preEditedText && fTs.preEditedText > (localFieldTsRef.current.preEditedText || 0) && fTs.preEditedText >= localResultResetAtRef.current && incoming.preEditedText !== undefined && incoming.preEditedText !== (prev.preEditedText || '')) {
        nextPreEdit = incoming.preEditedText;
        localFieldTsRef.current.preEditedText = fTs.preEditedText;
        changed = true;
      }

      let nextResult = prev.result;
      if (prev.result?.segments && incoming.segmentEdits) {
        let segModified = false;
        const updatedSegments = prev.result.segments.map(s => ({ ...s }));
        Object.keys(incoming.segmentEdits).forEach(key => {
          const idx = parseInt(key, 10);
          const entry = incoming.segmentEdits![key];
          if (isNaN(idx) || idx < 0 || idx >= updatedSegments.length || !entry) return;
          const localTs = localSegmentTsRef.current[idx] || 0;
          if ((entry.updatedAt || 0) > localTs && (entry.updatedAt || 0) >= localResultResetAtRef.current) {
            if (entry.source !== undefined && updatedSegments[idx].source !== entry.source) {
              updatedSegments[idx].source = entry.source;
              segModified = true;
            }
            if (entry.natural !== undefined) {
              const cleanedNatural = convertToSmartQuotes(cleanTextArtifacts(entry.natural).replace(/\n+$/, ""));
              if (updatedSegments[idx].natural !== cleanedNatural) {
                updatedSegments[idx].natural = cleanedNatural;
                segModified = true;
              }
            }
            if (entry.quick !== undefined && updatedSegments[idx].quick !== entry.quick) {
              updatedSegments[idx].quick = entry.quick;
              segModified = true;
            }
            if (entry.deepl !== undefined && updatedSegments[idx].deepl !== entry.deepl) {
              updatedSegments[idx].deepl = entry.deepl;
              segModified = true;
            }
            localSegmentTsRef.current[idx] = entry.updatedAt;
          }
        });

        if (segModified) {
          changed = true;
          nextResult = {
            ...prev.result,
            segments: updatedSegments,
            naturalTranslation: updatedSegments.map(s => s.natural || '').join('\n'),
            quickTrans: updatedSegments.map(s => s.quick || '').join('\n'),
            deeplTranslation: updatedSegments.map(s => s.deepl || '').join('\n')
          };
        }
      }

      let nextCompleted = prev.completedSegments || [];
      if (incoming.completedEdits) {
        const compSet = new Set(nextCompleted);
        let compChanged = false;
        Object.keys(incoming.completedEdits).forEach(key => {
          const idx = parseInt(key, 10);
          const entry = incoming.completedEdits![key];
          if (isNaN(idx) || !entry) return;
          const localTs = localCompletedTsRef.current[idx] || 0;
          if ((entry.updatedAt || 0) > localTs && (entry.updatedAt || 0) >= localResultResetAtRef.current) {
            if (entry.done && !compSet.has(idx)) {
              compSet.add(idx);
              compChanged = true;
            } else if (!entry.done && compSet.has(idx)) {
              compSet.delete(idx);
              compChanged = true;
            }
            localCompletedTsRef.current[idx] = entry.updatedAt;
          }
        });
        if (compChanged) {
          changed = true;
          nextCompleted = Array.from(compSet);
        }
      }

      if (!changed) return prev;
      return {
        ...prev,
        inputText: nextInput,
        deeplText: nextDeepl,
        preEditedText: nextPreEdit,
        result: nextResult,
        completedSegments: nextCompleted
      };
    });

    if (changed && showNotify) {
      showSyncToast();
    }
  };

  // 1. LEVEL 1 & LEVEL 2: CHỈ LẮNG NGHE TÀI LIỆU/CHƯƠNG ĐANG MỞ TRÊN TAB NÀY
  useEffect(() => {
    if (activeView !== 'editor' || !activeDocKey) return;

    let unsubscribeDoc: (() => void) | null = null;
    let isCancelled = false;

    const setupDocSync = async () => {
      if (unsubscribeDoc) {
        unsubscribeDoc();
        unsubscribeDoc = null;
      }
      const user = auth.currentUser;
      if (!user || !activeDocKey) return;

      const cloudDoc = await getDocCollabSessionFromCloud(activeDocKey);
      if (isCancelled) return;

      if (cloudDoc) {
        applyIncomingDocCollab(cloudDoc, false);
      } else if (sessionRef.current.result?.segments?.length) {
        // Khởi tạo phiên cộng tác trên cloud cho chương đã có nội dung
        saveDocCollabFullSession(activeDocKey, {
          novelId: sessionRef.current.currentNovelId,
          deviceId,
          currentChapterId: sessionRef.current.currentChapterId,
          currentHistoryId: sessionRef.current.currentHistoryId,
          inputText: sessionRef.current.inputText,
          deeplText: sessionRef.current.deeplText,
          preEditedText: sessionRef.current.preEditedText || '',
          status: sessionRef.current.status,
          completedSegments: sessionRef.current.completedSegments || [],
          result: sessionRef.current.result,
          resultUpdatedAt: localResultResetAtRef.current || Date.now()
        }).catch(console.warn);
      }

      if (isCancelled) return;
      unsubscribeDoc = listenToDocCollabSession(activeDocKey, deviceId, (incoming) => {
        applyIncomingDocCollab(incoming, true);
      });
    };

    setupDocSync();
    const authUnsub = onAuthStateChanged(auth, (user) => {
      if (user) setupDocSync();
      else if (unsubscribeDoc) {
        unsubscribeDoc();
        unsubscribeDoc = null;
      }
    });

    return () => {
      isCancelled = true;
      authUnsub();
      if (unsubscribeDoc) unsubscribeDoc();
    };
  }, [activeView, activeDocKey, deviceId]);

  // 2. LẮNG NGHE TOÀN BỘ DANH SÁCH TRUYỆN & CHƯƠNG REALTIME + BẢO VỆ BẢN EDIT NGOẠI TUYẾN
  useEffect(() => {
    let unsubNovels: (() => void) | null = null;
    let unsubAllChapters: (() => void) | null = null;

    const mergeChaptersSafely = (localList: Chapter[], cloudList: Chapter[]): Chapter[] => {
      const mergedMap = new Map<string, Chapter>();
      (localList || []).forEach(c => {
        if (c?.id) mergedMap.set(c.id, c);
      });
      (cloudList || []).forEach(cloudChap => {
        if (!cloudChap?.id) return;
        const localChap = mergedMap.get(cloudChap.id);
        if (!localChap) {
          mergedMap.set(cloudChap.id, { ...cloudChap, pendingSync: false });
          return;
        }
        // Giữ nguyên bản chỉnh sửa ngoại tuyến chưa đồng bộ xong trên máy này
        if (localChap.pendingSync) {
          return;
        }
        const localTs = Math.max(localChap.timestamp || 0, localChap.resultUpdatedAt || 0);
        const cloudTs = Math.max(cloudChap.timestamp || 0, cloudChap.resultUpdatedAt || 0);
        if (cloudTs >= localTs) {
          mergedMap.set(cloudChap.id, { ...cloudChap, pendingSync: false });
        }
      });
      return Array.from(mergedMap.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    };

    const flushPendingChaptersToCloud = async () => {
      if (!auth.currentUser || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      try {
        const localChapters = await db.getAllChapters();
        const pending = (localChapters || []).filter(c => c?.id && c.pendingSync);
        if (pending.length === 0) return;

        await bulkSaveChaptersToCloud(pending);
        const cleared = pending.map(c => ({ ...c, pendingSync: false }));
        for (const c of cleared) {
          await db.saveChapter(c).catch(console.warn);
        }
        const clearedIds = new Set(cleared.map(c => c.id));
        setChapters(prev => prev.map(c => (clearedIds.has(c.id) ? { ...c, pendingSync: false } : c)));
      } catch (err) {
        console.warn("Chưa thể đẩy các chỉnh sửa ngoại tuyến lên Cloud:", err);
      }
    };

    const setupGlobalLibrarySync = async () => {
      const user = auth.currentUser;
      setIsSignedIn(!!user);
      if (unsubNovels) { unsubNovels(); unsubNovels = null; }
      if (unsubAllChapters) { unsubAllChapters(); unsubAllChapters = null; }

      if (!user) return;
      setIsLoadingHomeData(true);

      try {
        const [initialNovels, cloudChapters, localChapters] = await Promise.all([
          getNovels().catch(() => [] as Novel[]),
          getAllChaptersFromCloud().catch(() => [] as Chapter[]),
          db.getAllChapters().catch(() => [] as Chapter[])
        ]);

        if (initialNovels.length > 0) {
          setNovels(initialNovels);
          try { setScopedStorageItem('app_novels_cache', JSON.stringify(initialNovels)); } catch {}
          setSession(prev => prev.currentNovelId ? prev : { ...prev, currentNovelId: initialNovels[0].id });
        }

        const cloudMap = new Map<string, Chapter>();
        (cloudChapters || []).forEach(c => { if (c?.id) cloudMap.set(c.id, c); });

        const localMap = new Map<string, Chapter>();
        (localChapters || []).forEach(c => { if (c?.id) localMap.set(c.id, c); });

        const initialMerged = mergeChaptersSafely(localChapters, cloudChapters);
        setChapters(initialMerged);
        initialMerged.forEach(c => {
          const localChap = localMap.get(c.id);
          const mergedTs = Math.max(c.timestamp || 0, c.resultUpdatedAt || 0);
          const localTs = localChap ? Math.max(localChap.timestamp || 0, localChap.resultUpdatedAt || 0) : -1;
          const changed =
            !localChap ||
            mergedTs > localTs ||
            localChap.pendingSync !== c.pendingSync ||
            localChap.name !== c.name ||
            localChap.deletedAt !== c.deletedAt ||
            (c.snapshots?.length || 0) !== (localChap.snapshots?.length || 0);
          if (changed) {
            db.saveChapter(c).catch(console.warn);
          }
        });

        // Đẩy các chương mới tạo cục bộ hoặc các chương edit ngoại tuyến mới hơn Cloud lên Cloud
        const toPushToCloud = initialMerged.filter(c => {
          if (!c.id) return false;
          const cloudChap = cloudMap.get(c.id);
          if (!cloudChap) return true;
          if (c.pendingSync) return true;
          return (c.timestamp || 0) > (cloudChap.timestamp || 0);
        });

        if (toPushToCloud.length > 0 && (typeof navigator === 'undefined' || navigator.onLine)) {
          await bulkSaveChaptersToCloud(toPushToCloud).catch(console.warn);
          const pushedIds = new Set(toPushToCloud.map(c => c.id));
          toPushToCloud.forEach(c => db.saveChapter({ ...c, pendingSync: false }).catch(console.warn));
          setChapters(prev => prev.map(c => (pushedIds.has(c.id) ? { ...c, pendingSync: false } : c)));
        }
      } finally {
        setIsLoadingHomeData(false);
      }

      unsubNovels = listenToNovelsRealtime((liveNovels) => {
        if (liveNovels.length === 0 && typeof navigator !== 'undefined' && !navigator.onLine) return;
        setNovels(liveNovels);
        try { setScopedStorageItem('app_novels_cache', JSON.stringify(liveNovels)); } catch {}
        if (liveNovels.length > 0) {
          setSession(prev => prev.currentNovelId ? prev : { ...prev, currentNovelId: liveNovels[0].id });
        }
      });

      unsubAllChapters = listenToAllChaptersRealtime((liveChapters) => {
        if (liveChapters.length === 0 && typeof navigator !== 'undefined' && !navigator.onLine) return;
        const prevLocalMap = new Map<string, Chapter>();
        chaptersRef.current.forEach(lc => { if (lc?.id) prevLocalMap.set(lc.id, lc); });

        const mergedLive = mergeChaptersSafely(chaptersRef.current, liveChapters);
        setChapters(mergedLive);
        liveChapters.forEach(c => {
          const currentLocal = prevLocalMap.get(c.id);
          if (currentLocal?.pendingSync) return;
          const cloudTs = Math.max(c.timestamp || 0, c.resultUpdatedAt || 0);
          const localTs = currentLocal ? Math.max(currentLocal.timestamp || 0, currentLocal.resultUpdatedAt || 0) : -1;
          const needsDbWrite =
            !currentLocal ||
            cloudTs > localTs ||
            currentLocal.name !== c.name ||
            currentLocal.deletedAt !== c.deletedAt ||
            (c.snapshots?.length || 0) !== (currentLocal.snapshots?.length || 0);
          if (needsDbWrite) {
            db.saveChapter({ ...c, pendingSync: false }).catch(console.warn);
          }
        });
      });
    };

    const handleBackOnline = () => {
      flushPendingChaptersToCloud().then(() => {
        if (auth.currentUser) setupGlobalLibrarySync();
      }).catch(console.warn);
    };

    window.addEventListener('online', handleBackOnline);

    const authUnsub = onAuthStateChanged(auth, (user) => {
      setIsSignedIn(!!user);
      setIsAdminUser(isVerifiedAdminUser(user));
      if (user) {
        setupGlobalLibrarySync();
      } else {
        if (unsubNovels) { unsubNovels(); unsubNovels = null; }
        if (unsubAllChapters) { unsubAllChapters(); unsubAllChapters = null; }
      }
    });

    return () => {
      window.removeEventListener('online', handleBackOnline);
      authUnsub();
      if (unsubNovels) unsubNovels();
      if (unsubAllChapters) unsubAllChapters();
    };
  }, []);

  useEffect(() => {
    if (!isAdminUser) {
      setAdminAccessRequests([]);
      setAdminApprovalError(null);
      setShowAdminApprovals(false);
      return;
    }

    setAdminApprovalError(null);
    const unsub = subscribeAllAccessRequests(
      (items) => {
        setAdminAccessRequests(items);
        setAdminApprovalError(null);
      },
      (err) => {
        setAdminApprovalError(err?.message || 'Không thể tải danh sách yêu cầu truy cập.');
      }
    );

    return () => {
      unsub();
    };
  }, [isAdminUser]);

  const pendingApprovalCount = useMemo(
    () => adminAccessRequests.filter((r) => r.status === 'pending').length,
    [adminAccessRequests]
  );

  // --- REFS ---
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // --- COMPUTED ---
  const segmentCount = session.inputText.trim() ? session.inputText.split(/\n/).length : 0;

  const novelArchiveChapters = useMemo(() => {
    return chapters.filter(c => !session.currentNovelId || c.novelId === session.currentNovelId || !c.novelId);
  }, [chapters, session.currentNovelId]);

  const activeNovelChaptersCount = useMemo(() => {
    return novelArchiveChapters.filter(c => !c.deletedAt).length;
  }, [novelArchiveChapters]);

  const currentNovelChapters = useMemo(() => {
    return chapters.filter(c => !c.deletedAt && (!session.currentNovelId || c.novelId === session.currentNovelId || !c.novelId));
  }, [chapters, session.currentNovelId]);

  const existingChapterNames = useMemo(() => {
    return currentNovelChapters.map(c => c.name);
  }, [currentNovelChapters]);

  const handleToggleFocusMode = useCallback(() => setIsFocusMode(prev => !prev), []);
  const handleOpenMobileDict = useCallback(() => setShowMobileDict(true), []);
  const handleOpenMobileWorld = useCallback(() => setShowMobileWorld(true), []);
  const handleOpenQuickContext = useCallback(() => setShowQuickContext(true), []);
  const handleOpenVersionHistory = useCallback(() => setShowChapterVersions(true), []);
  const handleOpenProductivityStats = useCallback(() => setShowProductivityStats(true), []);

  const matchedDraft = useMemo(() => {
    if (session.result?.segments && session.result.segments.length > 0) return null;
    const inputTrim = session.inputText.trim();
    if (!inputTrim) return null;

    const matchedChapter = chapters.find(c => !c.deletedAt && c.inputText && c.inputText.trim() === inputTrim && c.result?.segments && c.result.segments.length > 0);
    if (matchedChapter) {
      return { type: 'chapter' as const, name: matchedChapter.name, data: matchedChapter };
    }

    const matchedHistory = history.find(h => h.sourceText && h.sourceText.trim() === inputTrim && h.result?.segments && h.result.segments.length > 0);
    if (matchedHistory) {
      return { type: 'history' as const, name: new Date(matchedHistory.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }), data: matchedHistory };
    }

    return null;
  }, [session.inputText, session.result, chapters, history]);

  // --- EFFECTS ---
  // Khởi tạo Vietphrase Engine & Tự động phục hồi toàn diện Từ vựng từ IndexedDB và Cloud Firestore
  useEffect(() => {
    (async () => {
      await vietphraseEngine.init();
      console.log("Vietphrase Engine Initialized");
      setVpLoaded(true);
    })();
       
    // 1. Tải toàn bộ từ vựng đã lưu trong IndexedDB cục bộ
    db.getAllCustomTerms().then(terms => {
      if (terms && terms.length > 0) {
        setSession(prev => {
          const map = new Map<string, CustomTerm>();
          (prev.customTerms || []).forEach(t => map.set(t.id, t));
          terms.forEach(t => map.set(t.id, t));
          return { ...prev, customTerms: Array.from(map.values()) };
        });
      }
    });

    db.getAllChapters().then(savedChapters => {
      if (savedChapters && savedChapters.length > 0) {
        setChapters(prev => prev.length > 0 ? prev : savedChapters);
      }
    });

    db.getHistory().then(savedDbHistory => {
      if (savedDbHistory && Array.isArray(savedDbHistory) && savedDbHistory.length > 0) {
        setHistory(prev => {
          const combinedMap = new Map<string, HistoryItem>();
          savedDbHistory.forEach(item => { if (item?.id) combinedMap.set(item.id, item); });
          prev.forEach(item => { if (item?.id && !combinedMap.has(item.id)) combinedMap.set(item.id, item); });
          return Array.from(combinedMap.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        });
      }
    });

    // 2. Luôn gộp toàn bộ từ vựng từ Cloud vào thiết bị (kể cả khi thiết bị đã có một ít từ vựng cũ)
    const restoreCloudTerms = async () => {
      const user = auth.currentUser;
      if (!user) return;
      try {
        const [localTerms, cloudTerms] = await Promise.all([
          db.getAllCustomTerms(),
          getAllUserCustomTermsFromCloud()
        ]);
        if (cloudTerms && cloudTerms.length > 0) {
          const mergedMap = new Map<string, CustomTerm>();
          (localTerms || []).forEach(t => {
            if (t?.id) mergedMap.set(t.id, t);
          });
          cloudTerms.forEach(ct => {
            if (ct?.id) mergedMap.set(ct.id, ct);
          });
          const merged = Array.from(mergedMap.values());
          setSession(prev => ({
            ...prev,
            customTerms: merged
          }));
          db.bulkSaveCustomTerms(merged).catch(console.error);
        }
      } catch (e) {
        console.warn("Lỗi tự động phục hồi từ vựng từ Cloud:", e);
      }
    };

    restoreCloudTerms();
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) restoreCloudTerms();
    });

    return () => {
      unsubscribeAuth();
    };
  }, []);

  const persistSessionSnapshot = useCallback((currSession: TranslationSession) => {
    const sessionToSave = { ...currSession, customTerms: [], characters: [], relationships: [] };
    try {
      setScopedSessionItem('tab_session_snapshot', JSON.stringify(sessionToSave));
    } catch {
      try {
        setScopedSessionItem('tab_session_snapshot', JSON.stringify({
          id: currSession.id,
          docKey: currSession.docKey,
          currentChapterId: currSession.currentChapterId,
          currentNovelId: currSession.currentNovelId,
          status: currSession.status
        }));
      } catch {}
    }
  }, []);

  const persistHistoryStorage = useCallback((currHistory: HistoryItem[]) => {
    if (currHistory.length > 0) {
      db.saveHistory(currHistory).catch(console.warn);
    }

    try {
      setScopedStorageItem('app_history', JSON.stringify(currHistory));
    } catch {
      try {
        const leanHistory = currHistory.slice(0, 15).map((item, idx) => {
          if (idx >= 2 && item.result) {
            return {
              ...item,
              result: {
                ...item.result,
                segments: []
              }
            };
          }
          return item;
        });
        setScopedStorageItem('app_history', JSON.stringify(leanHistory));
      } catch {
        try {
          const superLeanHistory = currHistory.slice(0, 5).map(item => ({
            ...item,
            result: item.result ? {
              ...item.result,
              segments: []
            } : null
          }));
          setScopedStorageItem('app_history', JSON.stringify(superLeanHistory));
        } catch {
          console.warn("Storage Quota Exceeded for History in LocalStorage");
        }
      }
    }
  }, []);

  // Lưu snapshot phiên làm việc riêng cho từng tab vào sessionStorage (debounce để gõ/tick mượt, flush ngay khi rời trang)
  useEffect(() => {
    const timer = setTimeout(() => {
      persistSessionSnapshot(session);
    }, 450);
    return () => clearTimeout(timer);
  }, [session, persistSessionSnapshot]);

  // Lưu History song song vào IndexedDB & localStorage (debounce để tránh JSON.stringify lặp lại mỗi lần gõ)
  useEffect(() => {
    const timer = setTimeout(() => {
      persistHistoryStorage(history);
    }, 900);
    return () => clearTimeout(timer);
  }, [history, persistHistoryStorage]);

  useEffect(() => {
    const flushPendingSnapshots = () => {
      persistSessionSnapshot(sessionRef.current);
      persistHistoryStorage(historyRef.current);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingSnapshots();
      }
    };
    window.addEventListener('pagehide', flushPendingSnapshots);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushPendingSnapshots);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [persistSessionSnapshot, persistHistoryStorage]);

  // Reset undo/redo stacks when loading a new chapter or starting a new translation
  useEffect(() => {
    setUndoStack([]);
    setRedoStack([]);
  }, [session.currentHistoryId, session.inputText]);

  // Keyboard shortcuts for Undo (Ctrl+Z) and Redo (Ctrl+Y / Ctrl+Shift+Z)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key === 'z' || e.key === 'Z') {
          if (e.shiftKey) {
            e.preventDefault();
            handleRedo();
          } else {
            e.preventDefault();
            handleUndo();
          }
        } else if (e.key === 'y' || e.key === 'Y') {
          e.preventDefault();
          handleRedo();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undoStack, redoStack, session.result]);

  // Tự động chuyển đổi dấu ngoặc kép thẳng "" sang dấu ngoặc kép cong thông minh “”
  useEffect(() => {
    const handleGlobalSmartQuotes = (e: KeyboardEvent) => {
      if (e.key === '"') {
        const target = e.target as HTMLElement | null;
        if (!target) return;

        const isTextarea = target.tagName === 'TEXTAREA';
        const isTextInput = target.tagName === 'INPUT' && (!((target as HTMLInputElement).type) || ['text', 'search', 'url'].includes((target as HTMLInputElement).type));

        if (isTextarea || isTextInput) {
          const inputEl = target as HTMLInputElement | HTMLTextAreaElement;
          const start = inputEl.selectionStart ?? 0;
          const end = inputEl.selectionEnd ?? 0;
          const val = inputEl.value || '';

          let replacement = '';
          if (start !== end) {
            const selectedText = val.substring(start, end);
            replacement = `“${selectedText}”`;
          } else {
            if (start === 0) {
              replacement = '“';
            } else {
              const prevChar = val[start - 1];
              if (/[\s\(\[\{<«\n\r\t“]/.test(prevChar)) {
                replacement = '“';
              } else {
                replacement = '”';
              }
            }
          }

          e.preventDefault();

          // Dùng execCommand để giữ lịch sử Undo (Ctrl+Z) mượt mà
          let inserted = false;
          try {
            inserted = document.execCommand('insertText', false, replacement);
          } catch (err) {
            inserted = false;
          }

          if (!inserted) {
            inputEl.setRangeText(replacement, start, end, 'end');
            inputEl.dispatchEvent(new Event('input', { bubbles: true }));
          }
        }
      }
    };

    window.addEventListener('keydown', handleGlobalSmartQuotes, true);
    return () => window.removeEventListener('keydown', handleGlobalSmartQuotes, true);
  }, []);

  const pushFullDocCollabToCloud = (customUpdates?: Partial<TranslationSession>, docKeyOverride?: string) => {
    const user = auth.currentUser;
    if (!user) return;
    const current = { ...sessionRef.current, ...customUpdates };
    const docKey = docKeyOverride || current.currentChapterId || current.docKey || '';
    if (!docKey) return;
    const now = Date.now();
    localResultResetAtRef.current = now;
    localSegmentTsRef.current = {};
    localCompletedTsRef.current = {};
    localFieldTsRef.current = { inputText: now, deeplText: now, preEditedText: now };

    saveDocCollabFullSession(docKey, {
      novelId: current.currentNovelId,
      deviceId,
      currentChapterId: current.currentChapterId,
      currentHistoryId: current.currentHistoryId,
      inputText: current.inputText,
      deeplText: current.deeplText,
      preEditedText: current.preEditedText || '',
      status: current.status,
      completedSegments: current.completedSegments || [],
      result: current.result,
      resultUpdatedAt: now
    });
  };

  const updateSession = (updates: Partial<TranslationSession>, syncToCloud = true) => {
    setSession(prev => ({ ...prev, ...updates }));
    if (!syncToCloud || activeView !== 'editor') return;

    const docKey = updates.currentChapterId || sessionRef.current.currentChapterId || updates.docKey || sessionRef.current.docKey || '';
    if (!docKey) return;

    const fieldKeys: ('inputText' | 'deeplText' | 'preEditedText')[] = ['inputText', 'deeplText', 'preEditedText'];
    let hasFieldChange = false;
    const now = Date.now();

    fieldKeys.forEach(fk => {
      if (updates[fk] !== undefined) {
        pendingFieldsRef.current[fk] = updates[fk];
        localFieldTsRef.current[fk] = now;
        hasFieldChange = true;
      }
    });

    if (hasFieldChange) {
      if (sessionRef.current.currentChapterId) {
        scheduleChapterProgressSave();
      }
      if (auth.currentUser) {
        if (fieldSyncTimerRef.current) clearTimeout(fieldSyncTimerRef.current);
        fieldSyncTimerRef.current = setTimeout(() => {
          const toPush = { ...pendingFieldsRef.current };
          pendingFieldsRef.current = {};
          const curr = sessionRef.current;
          const targetKey = curr.currentChapterId || curr.docKey || '';
          if (targetKey && Object.keys(toPush).length > 0) {
            updateDocCollabFields(targetKey, {
              novelId: curr.currentNovelId,
              deviceId,
              currentChapterId: curr.currentChapterId,
              ...toPush,
              now: Date.now()
            }).catch(console.warn);
          }
        }, 450);
      }
    }
  };

  const bundleSyncTimersRef = useRef<Record<string, any>>({});
  const scheduleBundleCloudSync = (type: 'vocab' | 'char' | 'rel', novelId: string, payload: any[]) => {
    if (!novelId || !auth.currentUser) return;
    const key = `${type}_${novelId}`;
    if (bundleSyncTimersRef.current[key]) {
      clearTimeout(bundleSyncTimersRef.current[key]);
    }
    bundleSyncTimersRef.current[key] = setTimeout(() => {
      delete bundleSyncTimersRef.current[key];
      syncFirestoreData(type, novelId, 'POST', payload).catch(err => {
        console.error(`App: syncFirestoreData ${type} failed`, err);
      });
    }, 500);
  };

  // Quản lý cập nhật từ vựng an toàn tuyệt đối - đảm bảo 100% ghi đè chuẩn xác lên Vietphrase
  const handleUpdateTerms = (novelTerms: CustomTerm[]) => {
    try {
      const currentId = session.currentNovelId || '';
      // Giữ lại tất cả các từ của truyện khác
      const otherNovelsTerms = (session.customTerms || []).filter(t => t.novelId && t.novelId !== currentId);

      // Cho truyện hiện tại: dùng danh sách novelTerms truyền vào, gán chuẩn novelId
      const novelTermsMap = new Map<string, CustomTerm>();
      novelTerms.forEach(t => {
        if (t.term?.trim()) {
          const cleanKey = t.term.trim();
          novelTermsMap.set(cleanKey, { ...t, term: cleanKey, meaning: (t.meaning || '').trim(), novelId: t.novelId || currentId });
        }
      });

      const merged = [...otherNovelsTerms, ...Array.from(novelTermsMap.values())];

      // Tạo CustomMap chuẩn xác cho Vietphrase: nhân vật nạp trước, từ vựng nạp sau đè lên
      const currentChars = (session.characters || []).filter(c => !currentId || c.novelId === currentId);
      const thisNovelTerms = merged.filter(t => !currentId || t.novelId === currentId);
      const customMap = new Map<string, string>();
      currentChars.forEach(c => {
        if (c.chineseName && c.vietName) customMap.set(c.chineseName.trim(), c.vietName.trim());
      });
      thisNovelTerms.forEach(t => {
        if (t.term && t.meaning) customMap.set(t.term.trim(), t.meaning.trim());
      });

      // Cập nhật ngay vào engine
      vietphraseEngine.setCustomMap(customMap);
      vietphraseEngine.notify();

      let updatedResult = session.result;
      if (session.result?.segments && session.result.segments.length > 0) {
        const updatedSegments = session.result.segments.map(seg => ({
          ...seg,
          quick: seg.source ? (vietphraseEngine.translate(seg.source, customMap) || seg.quick || '') : (seg.quick || '')
        }));
        updatedResult = {
          ...session.result,
          segments: updatedSegments,
          quickTrans: updatedSegments.map(s => s.quick).join('\n')
        };
      }

      updateSession({ customTerms: merged, result: updatedResult }, false);
      db.bulkSaveCustomTerms(merged).catch(err => {
        console.error("App: db.bulkSaveCustomTerms failed", err);
      });
      if (currentId && auth.currentUser) {
        scheduleBundleCloudSync('vocab', currentId, Array.from(novelTermsMap.values()));
      }
    } catch (err) {
      console.error("App: handleUpdateTerms caught error:", err);
    }
  };

  // Quản lý cập nhật nhân vật an toàn - đảm bảo 100% ghi đè chuẩn xác lên Vietphrase và tách biệt chuẩn theo từng bộ truyện
  const handleUpdateCharacters = (novelChars: Character[]) => {
    try {
      const currentId = session.currentNovelId || '';
      // Giữ lại nhân vật thuộc các bộ truyện khác
      const otherChars = (session.characters || []).filter(c => c.novelId && c.novelId !== currentId);

      // Cho truyện hiện tại: dùng danh sách novelChars truyền vào (gán chuẩn novelId)
      const currentNovelChars = novelChars.map(c => ({
        ...c,
        chineseName: (c.chineseName || '').trim(),
        vietName: (c.vietName || '').trim(),
        novelId: currentId
      }));

      const merged = [...otherChars, ...currentNovelChars];

      // Tạo CustomMap chuẩn xác cho Vietphrase của truyện hiện tại
      const thisNovelTerms = (session.customTerms || []).filter(t => !currentId || t.novelId === currentId);
      const customMap = new Map<string, string>();
      currentNovelChars.forEach(c => {
        if (c.chineseName && c.vietName) customMap.set(c.chineseName, c.vietName);
      });
      thisNovelTerms.forEach(t => {
        if (t.term && t.meaning) customMap.set(t.term.trim(), t.meaning.trim());
      });

      // Cập nhật ngay vào engine
      vietphraseEngine.setCustomMap(customMap);
      vietphraseEngine.notify();

      let updatedResult = session.result;
      if (session.result?.segments && session.result.segments.length > 0) {
        const updatedSegments = session.result.segments.map(seg => ({
          ...seg,
          quick: seg.source ? (vietphraseEngine.translate(seg.source, customMap) || seg.quick || '') : (seg.quick || '')
        }));
        updatedResult = {
          ...session.result,
          segments: updatedSegments,
          quickTrans: updatedSegments.map(s => s.quick).join('\n')
        };
      }

      updateSession({ characters: merged, result: updatedResult }, false);
      if (currentId && auth.currentUser) {
        scheduleBundleCloudSync('char', currentId, currentNovelChars);
      }
    } catch (err) {
      console.error("App: handleUpdateCharacters caught error:", err);
    }
  };

  // Quản lý cập nhật mối quan hệ / xưng hô theo từng bộ truyện
  const handleUpdateRelationships = (novelRels: Relationship[]) => {
    try {
      const currentId = session.currentNovelId || '';
      const otherRels = (session.relationships || []).filter(r => r.novelId && r.novelId !== currentId);
      const scopedNovelRels = novelRels.map(r => ({ ...r, novelId: currentId }));
      const merged = [...otherRels, ...scopedNovelRels];
      updateSession({ relationships: merged }, false);
      if (currentId && auth.currentUser) {
        scheduleBundleCloudSync('rel', currentId, scopedNovelRels);
      }
    } catch (err) {
      console.error("App: handleUpdateRelationships caught error:", err);
    }
  };

  // Quản lý chuyển đổi truyện độc lập trên tab hiện tại (không làm ảnh hưởng tab/thiết bị khác)
  const handleSelectNovel = (id: string, isAutoInit = false) => {
    if (id === session.currentNovelId) return;

    if (isAutoInit) {
      setSession(prev => prev.currentNovelId ? prev : { ...prev, currentNovelId: id });
      return;
    }

    // 1. Lưu nháp phiên làm việc của truyện cũ vào scoped storage
    const oldNovelId = session.currentNovelId || 'default';
    try {
      const oldDraft = {
        docKey: session.docKey,
        inputText: session.inputText,
        deeplText: session.deeplText,
        preEditedText: session.preEditedText,
        result: session.result,
        currentChapterId: session.currentChapterId,
        completedSegments: session.completedSegments
      };
      setScopedStorageItem(`novel_draft_${oldNovelId}`, JSON.stringify(oldDraft));
    } catch (_) {}

    // 2. Khôi phục nháp phiên làm việc của truyện mới nếu có (chỉ trên tab này)
    let nextDraft: any = null;
    try {
      const savedNewDraft = getScopedStorageItem(`novel_draft_${id}`);
      if (savedNewDraft) {
        nextDraft = JSON.parse(savedNewDraft);
      }
    } catch (_) {}

    localSegmentTsRef.current = {};
    localCompletedTsRef.current = {};
    localFieldTsRef.current = {};
    localResultResetAtRef.current = 0;

    if (nextDraft) {
      const nextDocKey = nextDraft.currentChapterId || nextDraft.docKey || `draft_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      setSession(prev => ({
        ...prev,
        docKey: nextDocKey,
        currentNovelId: id,
        inputText: nextDraft.inputText || '',
        deeplText: nextDraft.deeplText || '',
        preEditedText: nextDraft.preEditedText || '',
        result: sanitizeResult(nextDraft.result),
        status: nextDraft.result?.segments?.length ? AppStatus.SUCCESS : AppStatus.IDLE,
        currentChapterId: nextDraft.currentChapterId,
        completedSegments: nextDraft.completedSegments || []
      }));
    } else {
      const freshDocKey = `draft_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      setSession(prev => ({
        ...prev,
        docKey: freshDocKey,
        currentNovelId: id,
        inputText: '',
        deeplText: '',
        preEditedText: '',
        result: null,
        status: AppStatus.IDLE,
        currentChapterId: undefined,
        completedSegments: []
      }));
    }
  };

  const handleUpdateSegment = (index: number, newNatural: string) => {
    const curr = sessionRef.current;
    if (!curr.result) return;

    const cleanNewNatural = newNatural.replace(/\n+$/, "");
    const currentSegments = curr.result.segments;
    const prevNatural = currentSegments[index]?.natural || '';
    if (currentSegments[index] && prevNatural === cleanNewNatural) {
      return; // No actual change, skip to avoid redundant undo states and clearing redo
    }

    if ((curr.completedSegments || []).includes(index)) {
      const wordsDiff = countWords(cleanNewNatural) - countWords(prevNatural);
      if (wordsDiff !== 0) {
        trackEditActivity({
          wordsDelta: wordsDiff,
          chapterId: curr.currentChapterId || curr.docKey
        });
      }
    }

    // Save undo state
    const currentNaturals = currentSegments.map(s => s.natural);
    setUndoStack(prev => [...prev, currentNaturals].slice(-100));
    setRedoStack([]);

    const newSegments = [...currentSegments];
    newSegments[index] = { ...newSegments[index], natural: cleanNewNatural };
    const newResult = {
        ...curr.result,
        segments: newSegments,
        naturalTranslation: newSegments.map(s => s.natural).join('\n')
    };

    const now = Date.now();
    localSegmentTsRef.current[index] = now;
    sessionRef.current = { ...curr, result: newResult };
    setSession(prev => ({ ...prev, result: newResult }));

    const docKey = curr.currentChapterId || curr.docKey || '';
    if (docKey && auth.currentUser) {
      updateDocCollabSegment(docKey, {
        novelId: curr.currentNovelId,
        deviceId,
        currentChapterId: curr.currentChapterId,
        segmentIndex: index,
        edit: { natural: cleanNewNatural },
        now
      }).catch(console.warn);
    }
    scheduleChapterProgressSave();

    if (curr.currentHistoryId) {
      setHistory(prev => prev.map(item => 
        item.id === curr.currentHistoryId 
          ? { ...item, result: newResult, completedSegments: curr.completedSegments, timestamp: now } 
          : item
      ));
    }
  };

  const handleUpdateSegmentData = (index: number, updatedFields: Partial<TranslationSegment>) => {
    const curr = sessionRef.current;
    if (!curr.result) return;
    const currentSegments = curr.result.segments;
    if (!currentSegments[index]) return;

    if (updatedFields.natural !== undefined && updatedFields.natural !== currentSegments[index].natural) {
      if ((curr.completedSegments || []).includes(index)) {
        const wordsDiff = countWords(updatedFields.natural || '') - countWords(currentSegments[index].natural || '');
        if (wordsDiff !== 0) {
          trackEditActivity({
            wordsDelta: wordsDiff,
            chapterId: curr.currentChapterId || curr.docKey
          });
        }
      }
      const currentNaturals = currentSegments.map(s => s.natural);
      setUndoStack(prev => [...prev, currentNaturals].slice(-100));
      setRedoStack([]);
    }

    const newSegments = [...currentSegments];
    newSegments[index] = { ...newSegments[index], ...updatedFields };

    const newResult: TranslationResponse = {
      ...curr.result,
      segments: newSegments,
      naturalTranslation: newSegments.map(s => s.natural || '').join('\n'),
      quickTrans: newSegments.map(s => s.quick || '').join('\n'),
      deeplTranslation: newSegments.map(s => s.deepl || '').join('\n')
    };

    const now = Date.now();
    localSegmentTsRef.current[index] = now;
    sessionRef.current = { ...curr, result: newResult };
    setSession(prev => ({ ...prev, result: newResult }));

    const docKey = curr.currentChapterId || curr.docKey || '';
    if (docKey && auth.currentUser) {
      updateDocCollabSegment(docKey, {
        novelId: curr.currentNovelId,
        deviceId,
        currentChapterId: curr.currentChapterId,
        segmentIndex: index,
        edit: updatedFields,
        now
      }).catch(console.warn);
    }
    scheduleChapterProgressSave();

    if (curr.currentHistoryId) {
      setHistory(prev => prev.map(item => 
        item.id === curr.currentHistoryId 
          ? { ...item, result: newResult, completedSegments: curr.completedSegments, timestamp: now } 
          : item
      ));
    }
  };

  const handleDeleteSegment = (index: number) => {
    const curr = sessionRef.current;
    if (!curr.result) return;
    const currentSegments = curr.result.segments;
    if (index < 0 || index >= currentSegments.length) return;

    const currentCompleted = curr.completedSegments || [];
    if (currentCompleted.includes(index)) {
      const removedWords = countWords(currentSegments[index]?.natural || '');
      trackEditActivity({
        wordsDelta: -removedWords,
        segmentsDelta: -1,
        chapterId: curr.currentChapterId || curr.docKey
      });
    }

    // Lưu trạng thái hoàn tác
    const currentNaturals = currentSegments.map(s => s.natural);
    setUndoStack(prev => [...prev, currentNaturals].slice(-100));
    setRedoStack([]);

    const newSegments = currentSegments.filter((_, i) => i !== index);

    const newCompleted = currentCompleted
      .filter(i => i !== index)
      .map(i => (i > index ? i - 1 : i));

    const newResult: TranslationResponse = {
      ...curr.result,
      segments: newSegments,
      naturalTranslation: newSegments.map(s => s.natural || '').join('\n'),
      quickTrans: newSegments.map(s => s.quick || '').join('\n'),
      deeplTranslation: newSegments.map(s => s.deepl || '').join('\n')
    };

    sessionRef.current = { ...curr, result: newResult, completedSegments: newCompleted };
    setSession(prev => ({ ...prev, result: newResult, completedSegments: newCompleted }));
    pushFullDocCollabToCloud({ result: newResult, completedSegments: newCompleted });
    flushChapterProgressNow(newResult, newCompleted).catch(console.warn);

    if (curr.currentHistoryId) {
      setHistory(prev => prev.map(item => 
        item.id === curr.currentHistoryId 
          ? { ...item, result: newResult, completedSegments: newCompleted, timestamp: Date.now() } 
          : item
      ));
    }
  };

  const applyNaturalLinesToSegments = (currentSegments: TranslationSegment[], naturalLines: string[]): TranslationSegment[] => {
    const cleanedNewNaturals = naturalLines.map(n => (n || '').replace(/\n+$/, ""));
    const maxLen = Math.max(currentSegments.length, cleanedNewNaturals.length);
    const rebuilt: TranslationSegment[] = [];

    for (let i = 0; i < maxLen; i++) {
      const existing = currentSegments[i];
      const nextNatural = cleanedNewNaturals[i] ?? '';
      if (existing) {
        rebuilt.push({ ...existing, natural: nextNatural });
      } else if (nextNatural.trim().length > 0) {
        rebuilt.push({
          source: '',
          quick: '',
          deepl: '',
          natural: nextNatural
        });
      }
    }

    while (
      rebuilt.length > 0 &&
      !(rebuilt[rebuilt.length - 1].source || '').trim() &&
      !(rebuilt[rebuilt.length - 1].quick || '').trim() &&
      !(rebuilt[rebuilt.length - 1].deepl || '').trim() &&
      !(rebuilt[rebuilt.length - 1].natural || '').trim()
    ) {
      rebuilt.pop();
    }

    return rebuilt;
  };

  const handleUpdateAllSegments = (newNaturals: string[]) => {
    const curr = sessionRef.current;
    if (!curr.result) return;

    const currentSegments = curr.result.segments;
    const newSegments = applyNaturalLinesToSegments(currentSegments, newNaturals);
    const hasChanged =
      newSegments.length !== currentSegments.length ||
      newSegments.some((seg, idx) => seg.natural !== (currentSegments[idx]?.natural || ''));

    if (!hasChanged) return; // No actual change

    // Tự động lưu mốc phiên bản trước khi thay thế hàng loạt
    if (curr.currentChapterId) {
      attachSnapshotToChapter(
        curr.currentChapterId,
        `Trước khi chỉnh/thay thế hàng loạt (${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })})`,
        'pre-replace',
        currentSegments,
        curr.completedSegments || []
      ).catch(console.warn);
    }

    const completedSet = new Set(curr.completedSegments || []);
    let tickedWordsDiff = 0;
    completedSet.forEach(idx => {
      const prevW = countWords(currentSegments[idx]?.natural || '');
      const nextW = countWords(newSegments[idx]?.natural || '');
      tickedWordsDiff += nextW - prevW;
    });
    if (tickedWordsDiff !== 0) {
      trackEditActivity({
        wordsDelta: tickedWordsDiff,
        chapterId: curr.currentChapterId || curr.docKey
      });
    }

    // Save undo state
    const currentNaturals = currentSegments.map(s => s.natural);
    setUndoStack(prev => [...prev, currentNaturals].slice(-100));
    setRedoStack([]);

    const newResult = {
        ...curr.result,
        segments: newSegments,
        naturalTranslation: newSegments.map(s => s.natural).join('\n')
    };
    
    sessionRef.current = { ...curr, result: newResult };
    setSession(prev => ({ ...prev, result: newResult }));
    pushFullDocCollabToCloud({ result: newResult });
    flushChapterProgressNow(newResult).catch(console.warn);

    if (curr.currentHistoryId) {
      setHistory(prev => prev.map(item => 
        item.id === curr.currentHistoryId 
          ? { ...item, result: newResult, completedSegments: curr.completedSegments, timestamp: Date.now() } 
          : item
      ));
    }
  };

  const handleUndo = () => {
    if (undoStack.length === 0 || !session.result) return;
    
    const previousNaturals = undoStack[undoStack.length - 1];
    const currentNaturals = session.result.segments.map(s => s.natural);
    
    setUndoStack(prev => prev.slice(0, prev.length - 1));
    setRedoStack(prev => [...prev, currentNaturals]);
    
    const newSegments = applyNaturalLinesToSegments(session.result.segments, previousNaturals);
    
    const newResult = {
      ...session.result,
      segments: newSegments,
      naturalTranslation: newSegments.map(s => s.natural).join('\n')
    };
    
    setSession(prev => ({ ...prev, result: newResult }));
    pushFullDocCollabToCloud({ result: newResult });
    flushChapterProgressNow(newResult).catch(console.warn);

    if (session.currentHistoryId) {
      setHistory(prev => prev.map(item => 
        item.id === session.currentHistoryId 
          ? { ...item, result: newResult, timestamp: Date.now() } 
          : item
      ));
    }
  };

  const handleRedo = () => {
    if (redoStack.length === 0 || !session.result) return;
    
    const nextNaturals = redoStack[redoStack.length - 1];
    const currentNaturals = session.result.segments.map(s => s.natural);
    
    setRedoStack(prev => prev.slice(0, prev.length - 1));
    setUndoStack(prev => [...prev, currentNaturals]);
    
    const newSegments = applyNaturalLinesToSegments(session.result.segments, nextNaturals);
    
    const newResult = {
      ...session.result,
      segments: newSegments,
      naturalTranslation: newSegments.map(s => s.natural).join('\n')
    };
    
    setSession(prev => ({ ...prev, result: newResult }));
    pushFullDocCollabToCloud({ result: newResult });
    flushChapterProgressNow(newResult).catch(console.warn);

    if (session.currentHistoryId) {
      setHistory(prev => prev.map(item => 
        item.id === session.currentHistoryId 
          ? { ...item, result: newResult, timestamp: Date.now() } 
          : item
      ));
    }
  };

  const handleToggleComplete = (index: number) => {
    const curr = sessionRef.current;
    const currentCompleted = curr.completedSegments || [];
    const isCompleted = currentCompleted.includes(index);
    const nextDone = !isCompleted;
    const newCompleted = isCompleted 
        ? currentCompleted.filter(i => i !== index)
        : Array.from(new Set([...currentCompleted, index]));

    const segWords = countWords(curr.result?.segments?.[index]?.natural || '');
    trackEditActivity({
      wordsDelta: nextDone ? segWords : -segWords,
      segmentsDelta: nextDone ? 1 : -1,
      chapterId: curr.currentChapterId || curr.docKey
    });
    
    const now = Date.now();
    localCompletedTsRef.current[index] = now;
    sessionRef.current = { ...curr, completedSegments: newCompleted };
    setSession(prev => ({ ...prev, completedSegments: newCompleted }));

    const docKey = curr.currentChapterId || curr.docKey || '';
    if (docKey && auth.currentUser) {
      updateDocCollabCompleted(docKey, {
        novelId: curr.currentNovelId,
        deviceId,
        currentChapterId: curr.currentChapterId,
        segmentIndex: index,
        done: nextDone,
        now
      }).catch(console.warn);
    }
    flushChapterProgressNow(undefined, newCompleted).catch(console.warn);

    if (curr.currentHistoryId) {
      setHistory(prev => prev.map(item => 
        item.id === curr.currentHistoryId 
          ? { ...item, completedSegments: newCompleted, timestamp: now } 
          : item
      ));
    }
  };

  // Tự động dọn dẹp các chương trong thùng rác đã quá hạn 30 ngày
  useEffect(() => {
    const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    const expiredChapters = chapters.filter(c => c.deletedAt && (now - c.deletedAt > THIRTY_DAYS_MS));
    if (expiredChapters.length > 0) {
      expiredChapters.forEach(c => {
        db.deleteChapter(c.id).catch(console.warn);
        deleteChapterFromCloud(c.id).catch(console.warn);
      });
      setChapters(prev => prev.filter(c => !expiredChapters.some(e => e.id === c.id)));
    }
  }, [chapters]);

  // Kiểm tra và tự động lưu kho khi người dùng quên lưu (trước khi phân tích mới hoặc xóa)
  // Chỉ tự động lưu nếu trong kho CHƯA CÓ, còn nếu đã có thì cập nhật đúng chương đó
  const autoSaveIfUnsaved = async (currentSession: TranslationSession, waitForCloud = true) => {
    if (!currentSession.result?.segments || currentSession.result.segments.length === 0) return;
    const inputTrim = currentSession.inputText.trim();
    if (!inputTrim) return;

    // Kiểm tra xem trong kho đã có hay chưa (chỉ xét các chương chưa bị chuyển vào thùng rác)
    const existingChapter = chaptersRef.current.find(c => 
      !c.deletedAt && (
        (currentSession.currentChapterId && c.id === currentSession.currentChapterId) || 
        (c.inputText && c.inputText.trim() === inputTrim)
      )
    );

    if (existingChapter) {
      // ĐÃ CÓ TRONG KHO: Cập nhật đúng chương đó, tuyệt đối KHÔNG tạo bản nháp hay bản sao trùng lặp!
      const updatedChapter: Chapter = {
        ...existingChapter,
        result: currentSession.result,
        completedSegments: currentSession.completedSegments || [],
        preEditedText: currentSession.preEditedText || '',
        deeplText: currentSession.deeplText || '',
        timestamp: Date.now()
      };
      await saveChapterOfflineSafe(updatedChapter, waitForCloud);
    } else {
      // CHƯA CÓ TRONG KHO: Người dùng quên lưu nên tự động lưu kho
      const firstLine = inputTrim.split('\n')[0].trim();
      const firstDeepl = (currentSession.deeplText || '').trim().split('\n')[0].trim();
      let chapName = firstDeepl || firstLine;
      if (chapName.length > 50) chapName = chapName.substring(0, 50) + '...';
      if (!chapName) chapName = `Chương lưu ngày ${new Date().toLocaleDateString('vi-VN')}`;

      const newChapId = `chap_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const newChapter: Chapter = {
        id: newChapId,
        novelId: currentSession.currentNovelId,
        name: chapName,
        timestamp: Date.now(),
        inputText: currentSession.inputText,
        deeplText: currentSession.deeplText,
        preEditedText: currentSession.preEditedText,
        result: currentSession.result,
        completedSegments: currentSession.completedSegments || []
      };

      await saveChapterOfflineSafe(newChapter, waitForCloud);
    }
  };

  const handleClearSession = () => {
    // Xóa sạch ô nhập và giao diện ngay lập tức trong 0ms, không chờ đợi mạng
    setSession(prev => ({
      ...prev,
      inputText: '',
      deeplText: '',
      preEditedText: '',
      result: null,
      status: AppStatus.IDLE,
      currentChapterId: undefined,
      currentHistoryId: undefined,
      completedSegments: []
    }));

    pushFullDocCollabToCloud({
      inputText: '',
      deeplText: '',
      preEditedText: '',
      result: null,
      status: AppStatus.IDLE,
      currentChapterId: undefined,
      currentHistoryId: undefined,
      completedSegments: []
    });
  };

  // Hàm loại bỏ dòng trống và chuẩn hóa văn bản
  const cleanEmptyLines = (text: string): string => {
    if (!text) return '';
    return text
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(line => line.length > 0)
      .join('\n');
  };

  // Xử lý tự động xóa dòng trống khi dán vào các ô Raw, DeepL, Edit
  const handleCleanPaste = (
    e: React.ClipboardEvent<HTMLTextAreaElement>,
    field: 'inputText' | 'deeplText' | 'preEditedText'
  ) => {
    const pasteText = e.clipboardData.getData('text');
    if (!pasteText) return;

    // Lọc sạch các dòng trống khi dán và chuyển ngoặc kép cong thông minh cho ô Edit sẵn
    let cleanedText = cleanEmptyLines(pasteText);
    if (field === 'preEditedText') {
      cleanedText = convertToSmartQuotes(cleanedText);
    }

    e.preventDefault();
    const target = e.currentTarget;
    const start = target.selectionStart ?? 0;
    const end = target.selectionEnd ?? 0;
    const currentVal = target.value || '';
    const nextVal = currentVal.substring(0, start) + cleanedText + currentVal.substring(end);

    updateSession({ [field]: nextVal });

    setTimeout(() => {
      try {
        target.selectionStart = target.selectionEnd = start + cleanedText.length;
      } catch {
        // ignore
      }
    }, 0);
  };

  // Nút thủ công: Xóa tất cả dòng trống ở cả 3 ô (Raw, DeepL, Edit)
  const handleRemoveAllEmptyLines = () => {
    const updates: Partial<TranslationSession> = {};
    if (session.inputText) {
      const cleaned = cleanEmptyLines(session.inputText);
      if (cleaned !== session.inputText) updates.inputText = cleaned;
    }
    if (session.deeplText) {
      const cleaned = cleanEmptyLines(session.deeplText);
      if (cleaned !== session.deeplText) updates.deeplText = cleaned;
    }
    if (session.preEditedText) {
      const cleaned = cleanEmptyLines(session.preEditedText);
      if (cleaned !== session.preEditedText) updates.preEditedText = cleaned;
    }
    if (Object.keys(updates).length > 0) {
      updateSession(updates);
    }
  };

  // Xóa dòng trống cho từng ô riêng lẻ
  const handleRemoveFieldEmptyLines = (field: 'inputText' | 'deeplText' | 'preEditedText') => {
    const val = session[field];
    if (!val) return;
    const cleaned = cleanEmptyLines(val);
    if (cleaned !== val) {
      updateSession({ [field]: cleaned });
    }
  };

  const handleTranslate = async (forceFastAlign = false) => {
    if (!session.inputText.trim()) return;

    // Trước khi phân tích văn bản mới, lưu mốc phiên bản nếu đang mở chương cũ và tự động bảo vệ vào kho
    if (session.result?.segments && session.result.segments.length > 0) {
      if (session.currentChapterId) {
        await attachSnapshotToChapter(
          session.currentChapterId,
          `Trước khi phân tích lại (${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })})`,
          'pre-analyze',
          session.result.segments,
          session.completedSegments || []
        ).catch(console.warn);
      }
      if (mode === 'beta') {
        autoSaveIfUnsaved(session).catch(console.warn);
      } else {
        await autoSaveIfUnsaved(session);
      }
    }
    
    // --- BƯỚC 1: TÍNH TOÁN VIETPHRASE ---
    // Chuẩn hóa và làm sạch tất cả dòng trống trước khi dịch / phân tích
    const cleanInput = cleanEmptyLines(session.inputText);
    const cleanDeepl = cleanEmptyLines(session.deeplText || '');
    const cleanPreEdit = cleanEmptyLines(session.preEditedText || '');

    const inputLines = cleanInput.split('\n').filter(Boolean);
    
    // Optimize: Convert customTerms & characters to Map once for current novel only
    const currentId = session.currentNovelId;
    const currentCharacters = (session.characters || []).filter(c => !currentId || c.novelId === currentId);
    const currentTerms = (session.customTerms || []).filter(t => !currentId || t.novelId === currentId);
    const currentRelationships = (session.relationships || []).filter(r => !currentId || r.novelId === currentId);

    const customMap = new Map<string, string>();
    currentCharacters.forEach(c => {
        if (c.chineseName && c.vietName) customMap.set(c.chineseName.trim(), c.vietName.trim());
    });
    currentTerms.forEach(t => {
        if (t.term && t.meaning) customMap.set(t.term.trim(), t.meaning.trim());
    });

    const vpSegments = inputLines.map(line => ({
        source: line,
        quick: vietphraseEngine.translate(line, customMap), // Dịch Vietphrase
    }));
    
    const existingSavedChap = session.currentChapterId
      ? chaptersRef.current.find(c => c.id === session.currentChapterId && !c.deletedAt)
      : null;
    const keepChapterId = Boolean(
      existingSavedChap && (!existingSavedChap.result?.segments || existingSavedChap.result.segments.length === 0)
    );
    const nextChapterId = keepChapterId ? session.currentChapterId : undefined;
    const targetDocKey = nextChapterId || session.docKey || '';

    const hasPreEdited = !!(cleanPreEdit && cleanPreEdit.trim());
    const hasDeepl = !!(cleanDeepl && cleanDeepl.trim());

    // CHẾ ĐỘ BETA: Không dùng AI, chia đoạn cục bộ và hiển thị bảng ngay lập tức (0ms, không LOADING)
    if (mode === 'beta') {
      const alignBetaLinesLocally = (rawLines: string[], pastedText: string): string[] => {
        if (!pastedText.trim()) return new Array(rawLines.length).fill('');
        const tLines = pastedText.split('\n').map(l => l.trim()).filter(Boolean);
        const result = new Array(rawLines.length).fill('');
        if (tLines.length === 0 || rawLines.length === 0) return result;

        rawLines.forEach((_, idx) => {
          if (idx < tLines.length) {
            if (idx === rawLines.length - 1 && tLines.length > rawLines.length) {
              result[idx] = tLines.slice(idx).join(' ');
            } else {
              result[idx] = tLines[idx];
            }
          }
        });
        return result;
      };

      const preEditedLines = hasPreEdited ? alignBetaLinesLocally(inputLines, cleanPreEdit) : new Array(inputLines.length).fill('');
      const deeplLines = hasDeepl ? alignBetaLinesLocally(inputLines, cleanDeepl) : new Array(inputLines.length).fill('');

      const mergedSegments = inputLines.map((line, i) => ({
        source: line,
        natural: preEditedLines[i] || "",
        quick: vpSegments[i]?.quick || "",
        deepl: hasDeepl ? (deeplLines[i] || "") : ""
      }));

      const mergedResult: TranslationResponse = {
        segments: mergedSegments,
        sinoVietnamese: '',
        vocabulary: [],
        naturalTranslation: mergedSegments.map(s => s.natural).join('\n'),
        quickTrans: mergedSegments.map(s => s.quick).join('\n'),
        deeplTranslation: mergedSegments.map(s => s.deepl).join('\n')
      };

      const sanitized = sanitizeResult(mergedResult);
      const historyId = Date.now().toString();
      const now = Date.now();

      setSession(prev => ({
        ...prev,
        inputText: cleanInput,
        deeplText: cleanDeepl,
        preEditedText: cleanPreEdit,
        result: sanitized,
        resultUpdatedAt: now,
        status: AppStatus.SUCCESS,
        error: null,
        currentHistoryId: historyId,
        currentChapterId: nextChapterId,
        completedSegments: []
      }));

      pushFullDocCollabToCloud({
        inputText: cleanInput,
        deeplText: cleanDeepl,
        preEditedText: cleanPreEdit,
        currentChapterId: nextChapterId,
        result: sanitized,
        status: AppStatus.SUCCESS,
        currentHistoryId: historyId,
        completedSegments: []
      }, targetDocKey || undefined);

      if (keepChapterId && sanitized) {
        flushChapterProgressNow(sanitized, [], {
          inputText: cleanInput,
          deeplText: cleanDeepl,
          preEditedText: cleanPreEdit
        }).catch(console.warn);
      }

      const newHistoryItem: HistoryItem = {
        id: historyId,
        timestamp: now,
        sourceText: cleanInput,
        result: sanitized as TranslationResponse,
        modelId: 'None (Local Beta)',
        completedSegments: []
      };
      setHistory(prev => [newHistoryItem, ...prev].slice(0, 50));
      return;
    }

    if (cleanInput !== session.inputText || cleanDeepl !== session.deeplText || cleanPreEdit !== (session.preEditedText || '')) {
      updateSession({
        inputText: cleanInput,
        deeplText: cleanDeepl,
        preEditedText: cleanPreEdit
      });
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      updateSession({
        status: AppStatus.ERROR,
        error: 'Bạn đang ngoại tuyến (không có mạng). Chế độ Edit cần kết nối mạng để gọi AI phân tích — bạn có thể chuyển sang nút Beta ở thanh trên để chia đoạn và edit offline ngay.'
      }, false);
      return;
    }

    // CHẾ ĐỘ EDIT: Hiển thị LOADING trong khi gọi AI
    updateSession({
      status: AppStatus.LOADING,
      error: null,
      result: null,
      completedSegments: [],
      currentHistoryId: undefined,
      ...(keepChapterId ? {} : { currentChapterId: undefined })
    });

    try {
      // --- BƯỚC 2: CHẠY SONG SONG DỊCH AI & GIÓNG HÀNG DEEPL ---
      const [translatedData, deeplLines] = await Promise.all([
        translateText(
          cleanInput,
          currentTerms,
          currentCharacters,
          currentRelationships
        ),
        hasDeepl ? alignTextWithAI(inputLines, cleanDeepl, forceFastAlign) : Promise.resolve([] as string[])
      ]);
      const data = translatedData;

      const mergedSegments = data.segments.map((seg: any, i: number) => ({
        ...seg,
        quick: vpSegments[i]?.quick !== undefined ? vpSegments[i].quick : (seg.quick || ''), // Prefer local Vietphrase
        deepl: deeplLines[i] || "" // Set DeepL reference
      }));

      const mergedResult = {
         ...data,
         segments: mergedSegments,
         naturalTranslation: mergedSegments.map(s => s.natural).join('\n'),
         quickTrans: mergedSegments.map(s => s.quick).join('\n'),
         deeplTranslation: mergedSegments.map(s => s.deepl).join('\n')
      };

      const sanitized = sanitizeResult(mergedResult);
      
      const historyId = Date.now().toString();
      
      setSession(prev => ({
        ...prev,
        result: sanitized,
        status: AppStatus.SUCCESS,
        currentHistoryId: historyId,
        completedSegments: []
      }));

      pushFullDocCollabToCloud({
        inputText: cleanInput,
        deeplText: cleanDeepl,
        preEditedText: cleanPreEdit,
        currentChapterId: nextChapterId,
        result: sanitized,
        status: AppStatus.SUCCESS,
        currentHistoryId: historyId,
        completedSegments: []
      }, targetDocKey || undefined);

      if (keepChapterId && sanitized) {
        flushChapterProgressNow(sanitized, [], {
          inputText: cleanInput,
          deeplText: cleanDeepl,
          preEditedText: cleanPreEdit
        }).catch(console.warn);
      }
      
      const newHistoryItem: HistoryItem = {
        id: historyId,
        timestamp: Date.now(),
        sourceText: cleanInput,
        result: sanitized as TranslationResponse,
        modelId: data.modelUsed,
        completedSegments: []
      };
      setHistory(prev => [newHistoryItem, ...prev].slice(0, 50));
    } catch (err: any) {
      setSession(prev => ({
        ...prev,
        error: err.message || "Đã xảy ra lỗi không xác định.", 
        status: AppStatus.ERROR 
      }));
    }
  };

  const handleRestoreHistory = (item: HistoryItem) => {
    const sanitized = sanitizeResult(item.result);
    const freshDocKey = `draft_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    // QUAN TRỌNG: Bỏ currentChapterId khi khôi phục từ Lịch sử để không ghi đè lên chương đang mở
    setSession(prev => ({
      ...prev,
      docKey: freshDocKey,
      inputText: item.sourceText,
      deeplText: item.result?.deeplTranslation || "",
      preEditedText: item.result?.naturalTranslation || "",
      result: sanitized,
      status: AppStatus.SUCCESS,
      error: null,
      completedSegments: item.completedSegments || [],
      currentHistoryId: item.id,
      currentChapterId: undefined
    }));
    pushFullDocCollabToCloud({
      docKey: freshDocKey,
      inputText: item.sourceText,
      deeplText: item.result?.deeplTranslation || "",
      preEditedText: item.result?.naturalTranslation || "",
      result: sanitized,
      status: AppStatus.SUCCESS,
      completedSegments: item.completedSegments || [],
      currentHistoryId: item.id,
      currentChapterId: undefined
    }, freshDocKey);
    setShowHistory(false);
  };

  const deleteHistoryItem = (id: string) => {
    setHistory(prev => prev.filter(item => item.id !== id));
  };

  const handleSaveChapter = async (name: string) => {
    if (!session.result) return;
    const cleanName = name.trim();
    if (!cleanName) return;

    // Kiểm tra xem có chương nào khác cùng tên trong cùng bộ truyện không (chỉ xét chương chưa bị xóa)
    const duplicate = currentNovelChapters.find(c => 
      c.name.trim().toLowerCase() === cleanName.toLowerCase() && 
      c.id !== session.currentChapterId
    );

    if (duplicate) {
      alert(`Không được đặt trùng tên! Chương "${cleanName}" đã tồn tại trong kho chương. Vui lòng đặt tên khác.`);
      return;
    }

    const existingChap = session.currentChapterId ? chapters.find(c => c.id === session.currentChapterId && !c.deletedAt) : null;
    // BẢO VỆ CHƯƠNG KHÔNG BỊ GHI ĐÈ: Chỉ dùng lại ID khi tên trùng với chương đang mở
    const isSameChapter = existingChap && existingChap.name.trim().toLowerCase() === cleanName.toLowerCase();
    const chapterId = isSameChapter 
      ? session.currentChapterId! 
      : `chap_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    const now = Date.now();
    let nextSnapshots = isSameChapter ? existingChap?.snapshots : undefined;
    if (session.result.segments?.length) {
      const autoSnap = createChapterSnapshotObject({
        segments: session.result.segments,
        completedSegments: session.completedSegments || [],
        label: `Lưu chương lúc ${new Date(now).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`,
        reason: 'auto',
        timestamp: now
      });
      nextSnapshots = appendChapterSnapshot(nextSnapshots, autoSnap);
    }

    const newChapter: Chapter = {
      id: chapterId,
      novelId: session.currentNovelId,
      name: cleanName,
      timestamp: now,
      resultUpdatedAt: now,
      inputText: session.inputText,
      deeplText: session.deeplText,
      preEditedText: session.preEditedText,
      result: session.result,
      completedSegments: session.completedSegments,
      ...(nextSnapshots && nextSnapshots.length > 0 ? { snapshots: nextSnapshots } : {})
    };

    await saveChapterOfflineSafe(newChapter);
    setSession(prev => ({ ...prev, docKey: chapterId, currentChapterId: chapterId, resultUpdatedAt: now }));
    pushFullDocCollabToCloud({ docKey: chapterId, currentChapterId: chapterId, resultUpdatedAt: now }, chapterId);
  };

  const handleRestoreChapter = async (chapter: Chapter) => {
    // Hợp nhất các chỉnh sửa mức đoạn mới nhất từ phòng cộng tác của chương này trước khi mở
    let mergedChapter = chapter;
    if (auth.currentUser) {
      const collab = await getDocCollabSessionFromCloud(chapter.id).catch(() => null);
      if (collab) {
        mergedChapter = mergeCollabIntoChapterSnapshot(chapter, collab);
        const origCompleted = Array.from(new Set(chapter.completedSegments || [])).sort((a, b) => a - b);
        const nextCompleted = Array.from(new Set(mergedChapter.completedSegments || [])).sort((a, b) => a - b);
        const completedDiffers =
          origCompleted.length !== nextCompleted.length ||
          origCompleted.some((v, idx) => v !== nextCompleted[idx]);
        if (completedDiffers || mergedChapter.resultUpdatedAt !== chapter.resultUpdatedAt) {
          saveChapterOfflineSafe(mergedChapter).catch(console.warn);
        }
      }
    }

    const resetTs = mergedChapter.resultUpdatedAt || mergedChapter.timestamp || Date.now();
    localResultResetAtRef.current = resetTs;
    localSegmentTsRef.current = {};
    localCompletedTsRef.current = {};
    localFieldTsRef.current = { inputText: resetTs, deeplText: resetTs, preEditedText: resetTs };

    setSession(prev => ({
      ...prev,
      docKey: mergedChapter.id,
      inputText: mergedChapter.inputText,
      deeplText: mergedChapter.deeplText || "",
      preEditedText: mergedChapter.preEditedText || "",
      result: sanitizeResult(mergedChapter.result),
      resultUpdatedAt: resetTs,
      status: mergedChapter.result?.segments?.length ? AppStatus.SUCCESS : AppStatus.IDLE,
      error: null,
      completedSegments: mergedChapter.completedSegments || [],
      currentHistoryId: undefined,
      currentChapterId: mergedChapter.id,
      currentNovelId: mergedChapter.novelId || prev.currentNovelId
    }));
    setShowChapters(false);
    setActiveView('editor');
  };

  // Tạo chương mới (đặt tên & lưu vào kho ngay lúc tạo) và mở màn hình edit
  const handleCreateNewChapterFromHome = async (chapterName: string, novelId?: string) => {
    const cleanName = chapterName.trim();
    if (!cleanName) return;

    const targetNovelId = novelId;
    const chapterId = `chap_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = Date.now();
    const emptyResult: TranslationResponse = {
      naturalTranslation: '',
      quickTrans: '',
      sinoVietnamese: '',
      deeplTranslation: '',
      segments: [],
      vocabulary: []
    };

    const newChapter: Chapter = {
      id: chapterId,
      novelId: targetNovelId,
      name: cleanName,
      timestamp: now,
      resultUpdatedAt: now,
      inputText: '',
      deeplText: '',
      preEditedText: '',
      result: emptyResult,
      completedSegments: []
    };

    await saveChapterOfflineSafe(newChapter);

    localResultResetAtRef.current = now;
    localSegmentTsRef.current = {};
    localCompletedTsRef.current = {};
    localFieldTsRef.current = { inputText: now, deeplText: now, preEditedText: now };

    setSession(prev => ({
      ...prev,
      docKey: chapterId,
      currentNovelId: targetNovelId !== undefined ? targetNovelId : prev.currentNovelId,
      inputText: '',
      deeplText: '',
      preEditedText: '',
      result: emptyResult,
      resultUpdatedAt: now,
      status: AppStatus.IDLE,
      error: null,
      completedSegments: [],
      currentChapterId: chapterId,
      currentHistoryId: undefined
    }));

    pushFullDocCollabToCloud({
      docKey: chapterId,
      currentChapterId: chapterId,
      currentNovelId: targetNovelId,
      inputText: '',
      deeplText: '',
      preEditedText: '',
      result: emptyResult,
      status: AppStatus.IDLE,
      completedSegments: [],
      resultUpdatedAt: now
    }, chapterId);

    setActiveView('editor');
  };

  // Quay về Màn hình chính (lưu cục bộ tức thì, đồng bộ Cloud chạy nền để không bị khựng)
  const handleBackToHome = async () => {
    if (fieldSyncTimerRef.current) {
      clearTimeout(fieldSyncTimerRef.current);
      fieldSyncTimerRef.current = null;
      const pending = { ...pendingFieldsRef.current };
      pendingFieldsRef.current = {};
      if (activeDocKey && auth.currentUser && Object.keys(pending).length > 0) {
        updateDocCollabFields(activeDocKey, {
          novelId: sessionRef.current.currentNovelId,
          deviceId,
          currentChapterId: sessionRef.current.currentChapterId,
          ...pending,
          now: Date.now()
        }).catch(console.warn);
      }
    }

    if (sessionRef.current.currentChapterId) {
      await flushChapterProgressNow(undefined, undefined, undefined, false);
    } else if (sessionRef.current.result?.segments?.length) {
      await autoSaveIfUnsaved(sessionRef.current, false);
    }

    setIsFocusMode(false);
    setActiveView('home');
  };

  const handleCreateNovelFromHome = async (name: string): Promise<Novel | null> => {
    const id = Date.now().toString();
    const created = await createNovel(id, name.trim());
    setNovels(prev => {
      if (prev.some(n => n.id === created.id)) return prev;
      const next = [...prev, created];
      try { setScopedStorageItem('app_novels_cache', JSON.stringify(next)); } catch {}
      return next;
    });
    return created;
  };

  const handleRenameNovelFromHome = async (id: string, newName: string) => {
    await renameNovel(id, newName);
    setNovels(prev => {
      const next = prev.map(n => n.id === id ? { ...n, name: newName.trim() } : n);
      try { setScopedStorageItem('app_novels_cache', JSON.stringify(next)); } catch {}
      return next;
    });
  };

  // 1. Chuyển chương vào Thùng rác (hạn 30 ngày)
  const handleMoveToTrash = async (id: string) => {
    const chapter = chapters.find(c => c.id === id);
    if (!chapter) return;
    const updated: Chapter = { ...chapter, deletedAt: Date.now() };
    await saveChapterOfflineSafe(updated);
    if (session.currentChapterId === id) {
      setSession(prev => ({ ...prev, currentChapterId: undefined }));
    }
  };

  // 2. Khôi phục chương từ Thùng rác về kho lưu trữ
  const handleRestoreFromTrash = async (id: string) => {
    const chapter = chapters.find(c => c.id === id);
    if (!chapter) return;
    const { deletedAt, ...rest } = chapter;
    const updated: Chapter = { ...rest, timestamp: Date.now() };
    await saveChapterOfflineSafe(updated);
  };

  // 3. Xóa vĩnh viễn 1 chương khỏi Thùng rác
  const handlePermanentDeleteChapter = async (id: string) => {
    await db.deleteChapter(id);
    await deleteChapterFromCloud(id).catch(console.warn);
    setChapters(prev => prev.filter(c => c.id !== id));
    if (session.currentChapterId === id) {
      setSession(prev => ({ ...prev, currentChapterId: undefined }));
    }
  };

  // 4. Dọn sạch toàn bộ Thùng rác
  const handleEmptyTrash = async (skipConfirm = false, novelIdFilter?: string) => {
    const sourceList = novelIdFilter
      ? chapters.filter(c => (novelIdFilter === '__uncategorized__' ? !c.novelId : c.novelId === novelIdFilter))
      : (skipConfirm ? chapters : novelArchiveChapters);
    const trashItems = sourceList.filter(c => !!c.deletedAt);
    if (trashItems.length === 0) return;
    if (!skipConfirm && !window.confirm(`Bạn có chắc chắn muốn dọn sạch vĩnh viễn ${trashItems.length} chương trong thùng rác? Thao tác này không thể hoàn tác.`)) return;
    for (const c of trashItems) {
      await db.deleteChapter(c.id).catch(console.warn);
      await deleteChapterFromCloud(c.id).catch(console.warn);
    }
    setChapters(prev => prev.filter(c => !trashItems.some(t => t.id === c.id)));
  };

  const handleRenameChapter = async (id: string, newName: string) => {
    const chapter = chapters.find(c => c.id === id);
    if (!chapter) return;
    const updated = { ...chapter, name: newName, timestamp: Date.now() };
    await saveChapterOfflineSafe(updated);
  };

  // Chuyển toàn bộ chương đang hoạt động vào thùng rác (an toàn hơn là xóa hẳn)
  const handleClearAllChapters = async () => {
    const activeItems = novelArchiveChapters.filter(c => !c.deletedAt);
    if (activeItems.length === 0) return;
    if (!window.confirm(`Chuyển tất cả ${activeItems.length} chương vào thùng rác? Bạn có thể khôi phục bất cứ lúc nào trong 30 ngày.`)) return;
    const now = Date.now();
    const toTrash = activeItems.map(c => ({ ...c, deletedAt: now }));
    for (const c of toTrash) {
      await saveChapterOfflineSafe(c);
    }
    if (session.currentChapterId) {
      setSession(prev => ({ ...prev, currentChapterId: undefined }));
    }
  };

  const handleExportExcel = async () => {
    let novelName = "Truyện";
    const currentId = session.currentNovelId;
    try {
      const allNovels = await getNovels();
      const found = allNovels.find(n => n.id === currentId);
      if (found) novelName = found.name;
    } catch (e) {
      console.warn("Could not fetch novel name for export", e);
    }

    // Chỉ xuất dữ liệu của bộ truyện hiện tại
    const filteredTerms = (session.customTerms || []).filter(t => !currentId || !t.novelId || t.novelId === currentId);
    const filteredChars = (session.characters || []).filter(c => !currentId || !c.novelId || c.novelId === currentId);
    const filteredRels = (session.relationships || []).filter(r => !currentId || !r.novelId || r.novelId === currentId);
    const filteredShortcuts = getStoredShortcuts(currentId);

    exportToExcel(filteredTerms, filteredChars, filteredRels, novelName, filteredShortcuts);
  };

  const activeChapterObj = useMemo(() => {
    if (!session.currentChapterId) return null;
    return chapters.find(c => c.id === session.currentChapterId) || null;
  }, [chapters, session.currentChapterId]);

  if (activeView === 'home') {
    return (
      <>
        <HomeScreen
          novels={novels}
          chapters={chapters}
          customTerms={session.customTerms || []}
          selectedNovelFilter={homeNovelFilter}
          onSelectNovelFilter={setHomeNovelFilter}
          onCreateNovel={handleCreateNovelFromHome}
          onRenameNovel={handleRenameNovelFromHome}
          onOpenChapter={handleRestoreChapter}
          onCreateNewChapter={handleCreateNewChapterFromHome}
          onRenameChapter={handleRenameChapter}
          onMoveToTrash={handleMoveToTrash}
          onRestoreFromTrash={handleRestoreFromTrash}
          onPermanentDeleteChapter={handlePermanentDeleteChapter}
          onEmptyTrash={() => handleEmptyTrash(true, homeNovelFilter)}
          isLoadingData={isLoadingHomeData}
          isSignedIn={isSignedIn}
          onOpenProductivityStats={handleOpenProductivityStats}
          onOpenThemeStore={() => setShowThemeStore(true)}
          isAdmin={isAdminUser}
          pendingApprovalCount={pendingApprovalCount}
          onOpenAdminApprovals={() => setShowAdminApprovals(true)}
        />
        {showThemeStore && (
          <ThemeStoreModal
            isOpen={showThemeStore}
            onClose={() => setShowThemeStore(false)}
          />
        )}
        {showProductivityStats && (
          <ProductivityStatsModal
            isOpen={showProductivityStats}
            onClose={() => setShowProductivityStats(false)}
            stats={editStats}
          />
        )}
        {isAdminUser && showAdminApprovals && (
          <AdminApprovalModal
            isOpen={showAdminApprovals}
            onClose={() => setShowAdminApprovals(false)}
            requests={adminAccessRequests}
            loadingError={adminApprovalError}
          />
        )}
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="relative z-[1] min-h-screen lg:h-screen flex flex-col bg-[#F5E6D3] text-[#3E2723] font-sans lg:overflow-hidden">
      
      {/* HEADER */}
      {!isFocusMode && (
      <header className="sticky top-0 bg-[#4E342E] text-[#F5E6D3] border-b border-[#3E2723]/80 h-14 flex items-center justify-between px-2.5 sm:px-4 shrink-0 z-20 overflow-x-auto no-scrollbar touch-pan-x w-full max-w-full select-none">
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 pr-2">
          {/* Nút Quay lại Màn hình chính */}
          <button
            onClick={handleBackToHome}
            className="studio-ghost-btn h-8 px-2.5 sm:px-3 rounded-lg border text-[#FFECB3] text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer whitespace-nowrap"
            title="Quay lại màn hình chính (Danh sách truyện & chương)"
          >
            <ArrowLeft size={14} />
            <span className="hidden sm:inline">Trang chủ</span>
          </button>

          {/* Segmented Mode Control */}
          <div className="flex bg-black/20 p-0.5 rounded-lg border border-white/10 shrink-0">
            <button
              onClick={() => setMode('edit')}
              className={`w-7 h-7 sm:w-auto sm:px-3 sm:py-1 rounded-md text-[11px] font-bold transition-all flex items-center justify-center shrink-0 cursor-pointer ${mode === 'edit' ? 'bg-[#FFECB3] text-[#3E2723] shadow-sm' : 'text-[#D7CCC8] hover:text-[#FFECB3]'}`}
            >
              <span className="sm:hidden">E</span>
              <span className="hidden sm:inline">Edit</span>
            </button>
            <button
              onClick={() => {
                setMode('beta');
                if (session.status === AppStatus.LOADING) {
                  setSession(prev => ({
                    ...prev,
                    status: prev.result?.segments?.length ? AppStatus.SUCCESS : AppStatus.IDLE
                  }));
                }
              }}
              className={`w-7 h-7 sm:w-auto sm:px-3 sm:py-1 rounded-md text-[11px] font-bold transition-all flex items-center justify-center shrink-0 cursor-pointer ${mode === 'beta' ? 'bg-[#FFECB3] text-[#3E2723] shadow-sm' : 'text-[#D7CCC8] hover:text-[#FFECB3]'}`}
            >
              <span className="sm:hidden">B</span>
              <span className="hidden sm:inline">Beta</span>
            </button>
          </div>

          {activeChapterObj && (
            <span className="hidden xl:inline-block font-editorial text-sm font-bold text-[#FFECB3]/95 max-w-[200px] truncate" title={activeChapterObj.name}>
              {activeChapterObj.name}
            </span>
          )}
        </div>
        
        {/* RIGHT CONTROLS */}
        <div className="flex items-center gap-1.5 shrink-0">
            <NovelSelector 
              currentNovelId={session.currentNovelId || ''} 
              onSelectNovel={handleSelectNovel} 
            />

            {/* Font chữ toàn web */}
            <div className="studio-ghost-btn flex items-center gap-1 rounded-lg border px-2 py-1 transition-colors h-8 shrink-0" title="Chỉnh font chữ toàn trang">
              <Type size={12} className="text-[#FFECB3] shrink-0" />
              <select 
                value={currentFont} 
                onChange={(e) => setCurrentFont(e.target.value)}
                className="bg-transparent text-[#FFECB3] font-medium text-[11px] outline-none cursor-pointer max-w-[46px] sm:max-w-[120px] truncate"
              >
                <option value="default" className="text-black bg-white">Mặc định</option>
                <option value="times" className="text-black bg-white">Times New Roman</option>
                <option value="alegreya" className="text-black bg-white">Alegreya</option>
                <option value="garamond" className="text-black bg-white">Garamond</option>
                <option value="mali" className="text-black bg-white">Mali</option>
                <option value="dosis" className="text-black bg-white">Dosis</option>
              </select>
            </div>
            
            {/* 1. Icon Từ điển di động - Chỉ hiện trên mobile/tablet (< lg) */}
            <button 
              onClick={() => setShowMobileDict(true)}
              className="lg:hidden studio-ghost-btn flex items-center justify-center w-8 h-8 rounded-lg border text-[#D7CCC8] hover:text-white transition-all shrink-0 cursor-pointer"
              title="Từ điển riêng"
            >
              <span className="font-bold text-xs text-[#FFECB3]">A</span>
            </button>

            {/* 2. Icon Nhân vật di động - Chỉ hiện trên mobile/tablet (< lg) */}
            <button 
              onClick={() => setShowMobileWorld(true)}
              className="lg:hidden studio-ghost-btn flex items-center justify-center w-8 h-8 rounded-lg border text-[#D7CCC8] hover:text-white transition-all shrink-0 cursor-pointer"
              title="Nhân vật & Thiết lập thế giới"
            >
              <Users size={14} className="text-[#FFECB3]" />
            </button>

            <button 
              onClick={() => setShowShortcuts(true)} 
              className={`studio-ghost-btn flex items-center justify-center gap-1 text-[11px] font-medium h-8 px-2.5 rounded-lg border transition-colors shrink-0 cursor-pointer whitespace-nowrap ${
                shortcutsEnabled 
                  ? 'text-[#FFECB3] hover:text-white' 
                  : 'text-[#A1887F] hover:text-white opacity-75'
              }`}
              title="Bảng gõ tắt (Auto-replace)"
            >
               <Keyboard size={13} />
               <span className="hidden sm:inline">Gõ tắt</span>
               {shortcuts.length > 0 && (
                 <span className={`text-[10px] font-mono tabular-nums font-bold opacity-85 ${shortcutsEnabled ? 'text-[#FFECB3]' : 'text-gray-300'}`}>
                   {shortcuts.filter(s => s.enabled).length}
                 </span>
               )}
            </button>
            <button onClick={() => setShowChapters(true)} className="studio-ghost-btn flex items-center justify-center gap-1 text-[11px] font-medium text-[#FFECB3] hover:text-white h-8 px-2.5 rounded-lg border transition-colors shrink-0 cursor-pointer whitespace-nowrap">
               <FolderOpen size={13} />
               <span className="hidden sm:inline">Kho chương</span>
               <span className="font-mono tabular-nums text-[10px] font-bold opacity-85">({activeNovelChaptersCount})</span>
            </button>
            <button onClick={() => setShowThemeStore(true)} className="studio-ghost-btn flex items-center justify-center gap-1 text-[11px] font-medium text-[#FFECB3] hover:text-white h-8 px-2.5 rounded-lg border transition-colors shrink-0 cursor-pointer whitespace-nowrap" title="Kho Theme giao diện">
               <Palette size={13} />
               <span className="hidden xl:inline">Kho theme</span>
            </button>
            <button onClick={() => setShowProductivityStats(true)} className="studio-ghost-btn flex items-center justify-center gap-1 text-[11px] font-medium text-[#FFECB3] hover:text-white h-8 px-2.5 rounded-lg border transition-colors shrink-0 cursor-pointer whitespace-nowrap" title="Thống kê năng suất edit (Ngày / Tuần / Tháng / Năm)">
               <BarChart3 size={13} />
               <span className="hidden xl:inline">Năng suất</span>
            </button>
            <button onClick={() => setShowHistory(true)} className="studio-ghost-btn flex items-center justify-center gap-1 text-[11px] font-medium text-[#D7CCC8] hover:text-white h-8 px-2.5 rounded-lg border transition-colors shrink-0 cursor-pointer whitespace-nowrap">
               <History size={13} />
               <span className="hidden sm:inline">Lịch sử</span>
            </button>
            <PWAInstallButton />
            <AuthPanel
              isAdmin={isAdminUser}
              pendingApprovalCount={pendingApprovalCount}
              onOpenAdminApprovals={() => setShowAdminApprovals(true)}
            />
        </div>
      </header>
      )}
      {!isFocusMode && appThemeId === 'christmas' && <ChristmasLightGarland compact />}

      {/* FLOATING REALTIME NOTIFICATION TOAST */}
      {realtimeNotify && (
        <div className="fixed top-16 right-4 z-50 bg-[#2E7D32] text-white px-3.5 py-2 rounded-lg shadow-xl border border-[#43A047] text-xs font-bold flex items-center gap-2 transition-all">
          <RefreshCw size={14} className="animate-spin text-[#C8E6C9]" />
          <span>{realtimeNotify}</span>
        </div>
      )}

      {/* MAIN WORKSPACE */}
      <div className="flex-1 flex lg:overflow-hidden">
        {/* LEFT SIDEBAR */}
        <div className={`hidden lg:block w-80 border-r border-[#D7CCC8] bg-[#EFE5D9] shrink-0 ${isFocusMode ? 'lg:hidden' : ''}`}>
            <DictionarySidebar 
                currentNovelId={session.currentNovelId || ''}
                terms={session.customTerms} onExportExcel={handleExportExcel} 
                onUpdateTerms={handleUpdateTerms} 
                sheetUrl={session.sheetUrl} 
                onUpdateSheetUrl={(url) => updateSession({ sheetUrl: url })} 
                refreshTrigger={vpLoaded}
                
            />
        </div>

        {/* CENTER MAIN CONTENT */}
        <main className={`flex-1 flex flex-col ${isFocusMode ? 'h-screen p-0 m-0 overflow-hidden' : 'lg:h-full lg:overflow-hidden'} bg-[#F5E6D3] min-w-0 sm:min-w-[320px]`}>
          <div className={`flex-1 ${isFocusMode ? 'h-full overflow-hidden' : 'lg:overflow-y-auto lg:overflow-x-hidden scroll-smooth'}`}>
             <div className={`flex flex-col ${isFocusMode ? 'h-full p-0' : 'px-2 pb-2'}`}>
                
                {/* INPUT AREA */}
                {!isFocusMode && (
                  <div className="mt-2.5 studio-card bg-white rounded-2xl border border-[#D7CCC8]/80 overflow-hidden transition-all focus-within:ring-2 focus-within:ring-[#8D6E63]/20 focus-within:border-[#8D6E63]/50 mb-2.5 flex flex-col">
                      <div className="flex justify-between items-center bg-[#EFEBE9]/50 px-3 sm:px-4 py-2 border-b border-[#EFEBE9] gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#8D6E63] whitespace-nowrap shrink-0 tabular-nums" title={`${segmentCount} đoạn văn`}>
                                  <Layers size={12} className="shrink-0" />
                                  <span>
                                    {segmentCount}
                                    <span className="hidden sm:inline"> đoạn văn</span>
                                    <span className="sm:hidden"> đoạn</span>
                                  </span>
                              </div>
                              {mode === 'beta' && (
                                <span className="text-[11px] text-[#795548] font-medium whitespace-nowrap">
                                  · Chế độ Beta
                                </span>
                              )}
                          </div>
                          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                              <button
                                  type="button"
                                  onClick={() => setShowQuickContext(true)}
                                  className="text-[11px] text-[#5D4037] hover:text-[#3E2723] px-2 py-1 rounded-lg hover:bg-[#D7CCC8]/60 flex items-center gap-1 font-medium cursor-pointer transition-colors"
                                  title="Xem nhanh chương trước để đối chiếu mạch truyện / xưng hô"
                              >
                                  <ScrollText size={12} />
                                  <span className="hidden sm:inline">Chương trước</span>
                              </button>
                              <button 
                                  onClick={handleRemoveAllEmptyLines} 
                                  disabled={!session.inputText && !session.deeplText && !session.preEditedText} 
                                  className="text-[11px] text-[#8D6E63] hover:text-[#3E2723] px-2 py-1 rounded-lg hover:bg-[#D7CCC8]/60 flex items-center gap-1 disabled:opacity-50 cursor-pointer transition-colors"
                                  title="Xóa tất cả các dòng trống trong ô Raw, DeepL và Edit"
                              >
                                  <AlignJustify size={12} />
                                  <span className="hidden sm:inline">Xóa dòng trống</span>
                              </button>
                              <button 
                                  onClick={() => updateSession({ 
                                      inputText: EXAMPLE_TEXT, 
                                      deeplText: "Đường dài mới biết ngựa hay, ở lâu mới biết lòng dạ con người.",
                                      preEditedText: mode === 'beta' ? "Đường dài mới biết sức ngựa, ngày lâu mới tỏ lòng người." : ""
                                  })} 
                                  className="text-[11px] text-[#8D6E63] hover:text-[#3E2723] px-2 py-1 rounded-lg hover:bg-[#D7CCC8]/60 flex items-center gap-1 cursor-pointer transition-colors"
                                  title="Chèn văn bản ví dụ"
                              >
                                  <Quote size={12} />
                                  <span className="hidden sm:inline">Ví dụ</span>
                              </button>
                              <button 
                                  onClick={handleClearSession} 
                                  disabled={!session.inputText && !session.deeplText && !session.preEditedText} 
                                  className="text-[11px] text-[#8D6E63] hover:text-[#3E2723] px-2 py-1 rounded-lg hover:bg-[#D7CCC8]/60 flex items-center gap-1 disabled:opacity-50 cursor-pointer transition-colors"
                                  title="Xóa toàn bộ nội dung đang nhập"
                              >
                                  <Eraser size={12} />
                                  <span className="hidden sm:inline">Xóa</span>
                              </button>
                          </div>
                      </div>

                      <div className={`grid ${mode === 'beta' ? 'grid-cols-3' : 'grid-cols-2'} flex-1 min-h-[144px] divide-x divide-[#EFEBE9]`}>
                          <div className="flex flex-col flex-1">
                              <div className="flex items-center justify-between px-3.5 pt-2 bg-[#FAFAFA]/40">
                                  <div className="text-[11px] font-semibold text-[#8D6E63]">Raw · Tiếng Trung</div>
                                  {session.inputText && (
                                      <button
                                          type="button"
                                          onClick={() => handleRemoveFieldEmptyLines('inputText')}
                                          className="text-[10px] text-[#8D6E63] hover:text-[#3E2723] hover:underline cursor-pointer"
                                          title="Xóa dòng trống trong ô này"
                                      >
                                          Lọc dòng trống
                                      </button>
                                  )}
                              </div>
                              <textarea
                                  ref={textareaRef}
                                  value={session.inputText}
                                  onChange={(e) => updateSession({ inputText: e.target.value })}
                                  onPaste={(e) => handleCleanPaste(e, 'inputText')}
                                  placeholder="Nhập Raw (Trung)..."
                                  className="flex-1 px-3.5 py-2.5 text-lg font-serif-sc bg-transparent border-none outline-none resize-none placeholder:text-[#BCAAA4] leading-relaxed"
                                  spellCheck="false"
                              />
                          </div>
                          <div className="flex flex-col flex-1">
                              <div className="flex items-center justify-between px-3.5 pt-2 bg-[#FAFAFA]/40">
                                  <div className="text-[11px] font-semibold text-[#8D6E63]">
                                    DeepL {mode === 'beta' && <span className="font-normal opacity-75">(không bắt buộc)</span>}
                                  </div>
                                  {session.deeplText && (
                                      <button
                                          type="button"
                                          onClick={() => handleRemoveFieldEmptyLines('deeplText')}
                                          className="text-[10px] text-[#8D6E63] hover:text-[#3E2723] hover:underline cursor-pointer"
                                          title="Xóa dòng trống trong ô này"
                                      >
                                          Lọc dòng trống
                                      </button>
                                  )}
                              </div>
                              <textarea
                                  value={session.deeplText}
                                  onChange={(e) => updateSession({ deeplText: e.target.value })}
                                  onPaste={(e) => handleCleanPaste(e, 'deeplText')}
                                  onKeyDown={(e) => {
                                      const triggerKeys = [' ', 'Enter', 'Tab', ',', '.', '?', '!', ';', ':'];
                                      if (triggerKeys.includes(e.key)) {
                                          const triggerChar = e.key === 'Tab' ? '\t' : (e.key === 'Enter' ? '\n' : e.key);
                                          const { replaced, newText } = checkAndApplyShortcut(e.currentTarget, shortcuts, triggerChar);
                                          if (replaced) {
                                              e.preventDefault();
                                              updateSession({ deeplText: newText });
                                          }
                                      }
                                  }}
                                  placeholder="Dán DeepL vào đây..."
                                  className="flex-1 px-3.5 py-2.5 text-sm bg-transparent border-none outline-none resize-none placeholder:text-[#BCAAA4] leading-relaxed"
                                  spellCheck="false"
                              />
                          </div>
                          {mode === 'beta' && (
                              <div className="flex flex-col flex-1">
                                  <div className="flex items-center justify-between px-3.5 pt-2 bg-[#FAFAFA]/40">
                                      <div className="text-[11px] font-semibold text-[#E64A19]">Edit sẵn</div>
                                      {session.preEditedText && (
                                          <button
                                              type="button"
                                              onClick={() => handleRemoveFieldEmptyLines('preEditedText')}
                                              className="text-[10px] text-[#E64A19] hover:text-[#BF360C] hover:underline cursor-pointer"
                                              title="Xóa dòng trống trong ô này"
                                          >
                                              Lọc dòng trống
                                          </button>
                                      )}
                                  </div>
                                  <textarea
                                      value={session.preEditedText || ''}
                                      onChange={(e) => updateSession({ preEditedText: e.target.value })}
                                      onPaste={(e) => handleCleanPaste(e, 'preEditedText')}
                                      onKeyDown={(e) => {
                                          const triggerKeys = [' ', 'Enter', 'Tab', ',', '.', '?', '!', ';', ':'];
                                          if (triggerKeys.includes(e.key)) {
                                              const triggerChar = e.key === 'Tab' ? '\t' : (e.key === 'Enter' ? '\n' : e.key);
                                              const { replaced, newText } = checkAndApplyShortcut(e.currentTarget, shortcuts, triggerChar);
                                              if (replaced) {
                                                  e.preventDefault();
                                                  updateSession({ preEditedText: newText });
                                              }
                                          }
                                      }}
                                      placeholder="Dán Edit sẵn vào đây..."
                                      className="flex-1 px-3.5 py-2.5 text-sm bg-transparent border-none outline-none resize-none placeholder:text-[#BCAAA4] leading-relaxed font-medium text-[#4E342E]"
                                      spellCheck="false"
                                  />
                              </div>
                          )}
                      </div>

                      {matchedDraft && (
                          <div className="mx-3 my-2 p-2.5 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between text-xs text-amber-950 shadow-2xs animate-in fade-in">
                              <div className="flex items-center gap-2 min-w-0">
                                  <BookOpen size={16} className="text-amber-700 shrink-0" />
                                  <span className="truncate">Phát hiện bản dịch/nháp của chương này trong {matchedDraft.type === 'chapter' ? 'Kho chương' : 'Lịch sử'}: <strong>{matchedDraft.name}</strong></span>
                              </div>
                              <button
                                  type="button"
                                  onClick={() => {
                                      if (matchedDraft.type === 'chapter') {
                                          handleRestoreChapter(matchedDraft.data as Chapter);
                                      } else {
                                          handleRestoreHistory(matchedDraft.data as HistoryItem);
                                      }
                                  }}
                                  className="ml-2 px-3 py-1 bg-amber-700 hover:bg-amber-800 text-white font-bold rounded-lg text-xs shadow-2xs transition-colors shrink-0 cursor-pointer flex items-center gap-1.5"
                              >
                                  <RotateCcw size={13} /> Khôi phục ngay
                              </button>
                          </div>
                      )}

                      <div className="flex justify-between items-center px-3.5 py-2 border-t border-[#EFEBE9] bg-[#FAFAFA]">
                          <div className="flex items-center gap-4">
                              <div className="text-[11px] font-medium tabular-nums transition-colors text-[#A1887F]">
                                  {session.inputText.length} ký tự
                              </div>
                          </div>
                          <button
                              onClick={() => handleTranslate(false)}
                              disabled={session.status === AppStatus.LOADING || !session.inputText.trim()}
                              className="bg-[#3E2723] text-[#FFECB3] hover:bg-[#4E342E] disabled:bg-[#A1887F] disabled:cursor-not-allowed px-5 py-1.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all shadow-sm cursor-pointer"
                          >
                              {session.status === AppStatus.LOADING ? (<><Loader2 className="animate-spin" size={14} /> Phân tích...</>) : 'Phân tích'}
                          </button>
                      </div>
                  </div>
                )}

                {/* ERROR */}
                {session.status === AppStatus.ERROR && (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-red-800 text-sm flex gap-3 items-start shrink-0 mb-6">
                        <AlertTriangle className="shrink-0 text-red-600" size={16} /> 
                        <div className="flex-1"><p className="font-bold mb-1">Đã xảy ra lỗi:</p><p className="opacity-90 leading-relaxed whitespace-pre-wrap">{session.error}</p></div>
                    </div>
                )}

                {/* RESULT */}
                {(session.result && (session.status === AppStatus.SUCCESS || session.status === AppStatus.LOADING)) ? (
                    <div className={isFocusMode ? "h-full w-full" : "sticky top-2 z-10"}>
                        <div className={isFocusMode ? "h-full w-full" : "h-[calc(100vh-4.5rem)]"}>
                            <TranslationOutput 
                                data={session.result} 
                                chapterTitle={activeChapterObj?.name}
                                customTerms={session.customTerms} 
                                characters={session.characters} 
                                completedSegments={session.completedSegments || []}
                                onUpdateSegment={handleUpdateSegment} 
                                onUpdateAllSegments={handleUpdateAllSegments}
                                onUpdateSegmentData={handleUpdateSegmentData}
                                onDeleteSegment={handleDeleteSegment}
                                onToggleComplete={handleToggleComplete}
                                onSaveChapter={handleSaveChapter}
                                existingChapterNames={existingChapterNames}
                                onUndo={handleUndo}
                                onRedo={handleRedo}
                                canUndo={undoStack.length > 0}
                                canRedo={redoStack.length > 0}
                                isFocusMode={isFocusMode}
                                onToggleFocusMode={handleToggleFocusMode}
                                onUpdateTerms={handleUpdateTerms}
                                onUpdateCharacters={handleUpdateCharacters}
                                currentNovelId={session.currentNovelId || ''}
                                onOpenDictionary={handleOpenMobileDict}
                                onOpenWorldInfo={handleOpenMobileWorld}
                                onOpenQuickContext={handleOpenQuickContext}
                                onOpenVersionHistory={handleOpenVersionHistory}
                                versionCount={activeChapterObj?.snapshots?.length || 0}
                            />
                        </div>
                    </div>
                ) : (
                    session.status === AppStatus.IDLE && (
                        <div className="flex flex-col items-center justify-center text-[#BCAAA4] border-2 border-dashed border-[#D7CCC8] rounded-xl py-12">
                            <Layout size={32} className="mb-2 opacity-50"/>
                            <p className="text-xs">Khu vực hiển thị kết quả</p>
                        </div>
                    )
                )}
             </div>
          </div>
        </main>

        {/* RIGHT SIDEBAR */}
        <div className={`hidden lg:block w-[360px] border-l border-[#D7CCC8] bg-[#EFE5D9] shrink-0 ${isFocusMode ? 'lg:hidden' : ''}`}>
            <WorldInfoPanel 
                currentNovelId={session.currentNovelId || ''}
                characters={session.characters} 
                onUpdateCharacters={handleUpdateCharacters} 
                relationships={session.relationships} 
                onUpdateRelationships={handleUpdateRelationships} 
                notes={session.notes} 
                onUpdateNotes={(val) => updateSession({ notes: val })} 
                sheetUrl={session.sheetUrl} 
                onUpdateSheetUrl={(url) => updateSession({ sheetUrl: url })} 
                
            />
        </div>
      </div>

      {/* MOBILE & FOCUS MODE LEFT SIDEBAR DICTIONARY (OVERLAY) */}
      {showMobileDict && (
        <div className={`fixed inset-0 z-50 flex ${isFocusMode ? '' : 'lg:hidden'} bg-black/40 backdrop-blur-xs transition-opacity`}>
          <div className="relative w-80 max-w-[85vw] h-full bg-[#EFE5D9] shadow-2xl flex flex-col animate-slide-in-left">
            <button 
              onClick={() => setShowMobileDict(false)}
              className="absolute top-2 right-2 p-1.5 rounded-full bg-white/80 hover:bg-white text-[#3E2723] shadow-sm z-50 border border-[#D7CCC8]"
            >
              <X size={16} />
            </button>
            <div className="flex-1 overflow-hidden pt-10">
              <DictionarySidebar 
                  currentNovelId={session.currentNovelId || ''}
                  terms={session.customTerms} onExportExcel={handleExportExcel} 
                  onUpdateTerms={handleUpdateTerms}
                  sheetUrl={session.sheetUrl} 
                  onUpdateSheetUrl={(url) => updateSession({ sheetUrl: url })} 
                  refreshTrigger={vpLoaded}
              />
            </div>
          </div>
          {/* Click outside to close */}
          <div className="flex-1" onClick={() => setShowMobileDict(false)} />
        </div>
      )}

      {/* MOBILE & FOCUS MODE RIGHT SIDEBAR WORLD INFO (OVERLAY) */}
      {showMobileWorld && (
        <div className={`fixed inset-0 z-50 flex ${isFocusMode ? '' : 'lg:hidden'} bg-black/40 backdrop-blur-xs transition-opacity justify-end`}>
          {/* Click outside to close */}
          <div className="flex-1" onClick={() => setShowMobileWorld(false)} />
          <div className="relative w-[360px] max-w-[85vw] h-full bg-[#EFE5D9] shadow-2xl flex flex-col animate-slide-in-right">
            <button 
              onClick={() => setShowMobileWorld(false)}
              className="absolute top-2 left-2 p-1.5 rounded-full bg-white/80 hover:bg-white text-[#3E2723] shadow-sm z-50 border border-[#D7CCC8]"
            >
              <X size={16} />
            </button>
            <div className="flex-1 overflow-hidden pt-10">
              <WorldInfoPanel 
                  currentNovelId={session.currentNovelId || ''}
                  characters={session.characters} 
                  onUpdateCharacters={handleUpdateCharacters} 
                  relationships={session.relationships} 
                  onUpdateRelationships={handleUpdateRelationships} 
                  notes={session.notes} 
                  onUpdateNotes={(val) => updateSession({ notes: val })} 
                  sheetUrl={session.sheetUrl} 
                  onUpdateSheetUrl={(url) => updateSession({ sheetUrl: url })} 
              />
            </div>
          </div>
        </div>
      )}

      {showHistory && (
        <HistoryModal
          isOpen={showHistory}
          onClose={() => setShowHistory(false)}
          history={history}
          onSelect={handleRestoreHistory}
          onDelete={deleteHistoryItem}
          onClearAll={() => setHistory([])}
        />
      )}

      {showChapters && (
        <ChapterArchiveModal 
          isOpen={showChapters} 
          onClose={() => setShowChapters(false)} 
          chapters={novelArchiveChapters} 
          customTerms={(session.customTerms || []).filter(t => !session.currentNovelId || t.novelId === session.currentNovelId)} 
          onSelectChapter={handleRestoreChapter} 
          onMoveToTrash={handleMoveToTrash}
          onRestoreFromTrash={handleRestoreFromTrash}
          onPermanentDeleteChapter={handlePermanentDeleteChapter}
          onRenameChapter={handleRenameChapter} 
          onClearAll={handleClearAllChapters} 
          onEmptyTrash={() => handleEmptyTrash(false)}
        />
      )}

      {showShortcuts && (
        <ShortcutModal 
          isOpen={showShortcuts} 
          onClose={() => setShowShortcuts(false)} 
          currentNovelId={session.currentNovelId || ''}
          onSelectNovel={handleSelectNovel}
        />
      )}

      {showQuickContext && (
        <QuickContextModal
          isOpen={showQuickContext}
          onClose={() => setShowQuickContext(false)}
          chapters={currentNovelChapters}
          currentChapterId={session.currentChapterId}
          currentNovelName={novels.find(n => n.id === session.currentNovelId)?.name}
          onReplaceInChapters={handleReplaceInChapters}
        />
      )}

      {showProductivityStats && (
        <ProductivityStatsModal
          isOpen={showProductivityStats}
          onClose={() => setShowProductivityStats(false)}
          stats={editStats}
        />
      )}

      {showChapterVersions && (
        <ChapterVersionsModal
          isOpen={showChapterVersions}
          onClose={() => setShowChapterVersions(false)}
          chapter={activeChapterObj}
          hasUnsavedDraft={Boolean(session.result?.segments?.length)}
          onCreateManualSnapshot={handleCreateManualSnapshot}
          onRestoreSnapshot={handleRestoreSnapshot}
          onDeleteSnapshot={handleDeleteSnapshot}
          onQuickSaveChapter={handleSaveChapter}
        />
      )}

      {isAdminUser && showAdminApprovals && (
        <AdminApprovalModal
          isOpen={showAdminApprovals}
          onClose={() => setShowAdminApprovals(false)}
          requests={adminAccessRequests}
          loadingError={adminApprovalError}
        />
      )}

      {showThemeStore && (
        <ThemeStoreModal
          isOpen={showThemeStore}
          onClose={() => setShowThemeStore(false)}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}