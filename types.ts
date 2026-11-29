
export interface VocabItem {
  term: string;
  pinyin: string;
  hanViet: string;
  meaning: string;
  explanation: string;
}

export interface TranslationSegment {
  source: string; // Text gốc tiếng Trung của đoạn này
  natural: string;
  quick: string;
  deepl: string;
}

export interface TranslationResponse {
  naturalTranslation: string; // Full text merged
  quickTrans: string;         // Full text merged
  sinoVietnamese: string;
  deeplTranslation: string;     // Full text merged
  segments: TranslationSegment[]; // Array for Table View
  vocabulary: VocabItem[];
}

export interface Novel {
  id: string;
  name: string;
}

export interface CustomTerm {
  id: string;
  novelId?: string;
  term: string;
  meaning: string;
  category?: string;
}

export type VietphraseFileType = 'names' | 'danhtu' | 'pronouns' | 'luatnhan' | 'vietphrase' | 'hautu' | 'honguoi' | 'lacviet' | 'other';

export interface VietphraseFile {
  id: string;
  name: string;
  content: string;
  enabled: boolean;
  addedAt: number;
  fileType?: VietphraseFileType;
  priority?: number;
}

export interface Character {
  id: string;
  novelId: string;
  chineseName: string; // Trung
  vietName: string;    // Tên Việt
  pronouns: string;    // ĐTNX (Đại từ nhân xưng - Ngôi 3)
  description: string; // Chi tiết
}

export interface Relationship {
  id: string;
  novelId: string;
  charA: string;    // Nhân vật A
  charB: string;    // Nhân vật B
  callAtoB: string; // A gọi B
  callBtoA: string; // B gọi A
  note: string;     // Ghi chú
}

export interface TextShortcut {
  id: string;
  novelId?: string;      // ID của truyện (tách riêng cho từng truyện)
  shortcut: string;      // Từ viết tắt (ví dụ: xh, dc, ko, ng)
  expansion: string;     // Từ thay thế đầy đủ (ví dụ: xe hơi, được, không, người)
  enabled: boolean;      // Trạng thái kích hoạt
  category?: string;     // Phân loại tùy chọn
}

export interface HistoryItem {
  id: string;
  timestamp: number;
  sourceText: string;
  result: TranslationResponse;
  modelId?: string;
  completedSegments?: number[];
}

export type ChapterSnapshotReason = 'manual' | 'auto' | 'pre-analyze' | 'pre-replace' | 'pre-restore';

export interface ChapterSnapshot {
  id: string;
  timestamp: number;
  label: string;
  reason: ChapterSnapshotReason;
  segments: TranslationSegment[];
  completedSegments: number[];
  wordCount: number;
}

export interface DeviceDailyEditStats {
  wordsEdited: number;
  segmentsDone: number;
  chapterIds: string[];
  updatedAt: number;
}

export interface DailyEditStats {
  byDevice: Record<string, DeviceDailyEditStats>;
}

export interface EditProductivityStats {
  days: Record<string, DailyEditStats>;
  updatedAt: number;
  legacyBackfilledAt?: number;
  backfillVersion?: number;
}

export interface Chapter {
  id: string;
  novelId?: string;
  name: string;
  timestamp: number;
  resultUpdatedAt?: number;
  inputText: string;
  deeplText?: string;
  preEditedText?: string;
  result: TranslationResponse;
  completedSegments?: number[];
  snapshots?: ChapterSnapshot[];
  deletedAt?: number; // Mốc thời gian khi đưa vào thùng rác (xóa vĩnh viễn sau 30 ngày)
  pendingSync?: boolean; // Đánh dấu chỉnh sửa ngoại tuyến chưa đồng bộ lên Cloud
}

export enum AppStatus {
  IDLE = 'IDLE',
  LOADING = 'LOADING',
  SUCCESS = 'SUCCESS',
  ERROR = 'ERROR'
}

export interface TranslationSession {
  id: string;
  docKey?: string; // Định danh duy nhất cho tài liệu đang mở trên tab hiện tại (chap_... hoặc draft_...)
  name: string;
  inputText: string;
  deeplText: string;
  status: AppStatus;
  result: TranslationResponse | null;
  resultUpdatedAt?: number;
  error: string | null;
  modelId: string; // Model AI được chọn cho session này
  currentHistoryId?: string; // Liên kết với bản ghi lịch sử
  currentChapterId?: string; // Liên kết với chương đang biên tập
  
  // Data
  customTerms: CustomTerm[];
  sheetUrl: string;
  currentNovelId?: string;
  novelId?: string;
  
  // World Info (Table Data)
  characters: Character[];
  relationships: Relationship[];
  
  notes: string; // Scratchpad
  completedSegments: number[]; // Lưu danh sách index các đoạn đã làm xong
  preEditedText?: string; // Bản edit sẵn cho chế độ Beta
}
