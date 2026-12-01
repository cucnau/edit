import React, { useState, useEffect, useMemo } from 'react';
import { Chapter, ChapterSnapshot, ChapterSnapshotReason } from '../types';
import { X, History, Plus, RotateCcw, Trash2, CheckCircle2, FileText, Columns2, BookOpen } from 'lucide-react';

interface ChapterVersionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  chapter: Chapter | null;
  hasUnsavedDraft: boolean;
  onCreateManualSnapshot: (label: string) => void;
  onRestoreSnapshot: (snapshot: ChapterSnapshot) => void;
  onDeleteSnapshot: (snapshotId: string) => void;
  onQuickSaveChapter?: (name: string) => Promise<void>;
}

const REASON_LABELS: Record<ChapterSnapshotReason, { text: string; cls: string }> = {
  manual: { text: 'Mốc thủ công', cls: 'bg-[#FFECB3] text-[#3E2723] border-[#FFD54F]' },
  auto: { text: 'Tự động lưu', cls: 'bg-[#EFE5D9] text-[#5D4037] border-[#D7CCC8]' },
  'pre-analyze': { text: 'Trước phân tích lại', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  'pre-replace': { text: 'Trước thay thế hàng loạt', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  'pre-restore': { text: 'Sao lưu trước khôi phục', cls: 'bg-purple-50 text-purple-800 border-purple-200' }
};

export const ChapterVersionsModal: React.FC<ChapterVersionsModalProps> = ({
  isOpen,
  onClose,
  chapter,
  hasUnsavedDraft,
  onCreateManualSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onQuickSaveChapter
}) => {
  const [labelInput, setLabelInput] = useState('');
  const [quickChapterName, setQuickChapterName] = useState('');
  const [isQuickSaving, setIsQuickSaving] = useState(false);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string>('');
  const [previewMode, setPreviewMode] = useState<'edit-only' | 'bilingual'>('edit-only');

  const snapshots = useMemo(() => {
    return (chapter?.snapshots || []).slice().sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  }, [chapter?.snapshots]);

  useEffect(() => {
    if (!isOpen) return;
    setLabelInput('');
    if (snapshots.length > 0) {
      setSelectedSnapshotId(snapshots[0].id);
    } else {
      setSelectedSnapshotId('');
    }
  }, [isOpen, chapter?.id]);

  useEffect(() => {
    if (snapshots.length > 0 && !snapshots.some(s => s.id === selectedSnapshotId)) {
      setSelectedSnapshotId(snapshots[0].id);
    }
  }, [snapshots, selectedSnapshotId]);

  const selectedSnapshot = useMemo(() => {
    return snapshots.find(s => s.id === selectedSnapshotId) || null;
  }, [snapshots, selectedSnapshotId]);

  const handleSaveMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateManualSnapshot(labelInput.trim());
    setLabelInput('');
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1B110D]/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#FFFEFA] border border-[#DED5C9] rounded-2xl shadow-[0_24px_60px_-15px_rgba(27,17,13,0.45)] w-full max-w-5xl h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#2B1D18] text-[#FBF6EC] px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <History size={16} className="text-[#F3D598]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-editorial text-lg font-semibold leading-tight truncate">
                Lịch sử phiên bản{chapter ? `: ${chapter.name}` : ''}
              </h2>
              <p className="text-[11px] text-[#C8BCB3]">
                Tối đa 12 mốc phiên bản cho mỗi chương, tự động đồng bộ qua Cloud
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-[#C8BCB3] hover:text-white transition-colors cursor-pointer"
            title="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* Nếu chưa lưu chương vào Kho chương */}
        {!chapter ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#5C4338] bg-[#F6F2EA]">
            <BookOpen size={40} className="opacity-40 mb-3 text-[#8F5E24]" />
            <h3 className="font-editorial text-lg font-semibold text-[#2B1D18]">Bản nháp hiện tại chưa được lưu thành chương</h3>
            <p className="text-xs text-[#7C655A] max-w-md mt-1.5 leading-relaxed">
              Lịch sử phiên bản gắn liền với từng chương trong Kho chương. Hãy lưu bản dịch hiện tại thành một chương trước để bắt đầu lưu mốc và khôi phục phiên bản.
            </p>
            {hasUnsavedDraft && onQuickSaveChapter && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const clean = quickChapterName.trim();
                  if (!clean || isQuickSaving) return;
                  setIsQuickSaving(true);
                  try {
                    await onQuickSaveChapter(clean);
                    setQuickChapterName('');
                  } finally {
                    setIsQuickSaving(false);
                  }
                }}
                className="mt-4 flex flex-wrap items-center justify-center gap-2 w-full max-w-md"
              >
                <input
                  type="text"
                  value={quickChapterName}
                  onChange={(e) => setQuickChapterName(e.target.value)}
                  placeholder="Nhập tên chương để lưu (vd: Chương 12)..."
                  className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-[#DED5C9] bg-[#FFFEFA] text-xs text-[#2B1D18] outline-none focus:border-[#8F5E24]"
                />
                <button
                  type="submit"
                  disabled={!quickChapterName.trim() || isQuickSaving}
                  className="h-9 px-4 rounded-xl bg-[#2B1D18] hover:bg-[#3B2821] disabled:opacity-50 text-[#F3D598] text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <BookOpen size={14} />
                  <span>{isQuickSaving ? 'Đang lưu...' : 'Lưu chương'}</span>
                </button>
              </form>
            )}
          </div>
        ) : (
          <>
            {/* Form tạo mốc mới */}
            <form
              onSubmit={handleSaveMilestone}
              className="px-4 py-2.5 bg-[#EFE9DE] border-b border-[#DED5C9] flex flex-wrap items-center gap-2 shrink-0"
            >
              <input
                type="text"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                placeholder="Ghi chú mốc phiên bản (vd: Sau khi beta xong nửa đầu)..."
                className="flex-1 min-w-[200px] h-8 px-3 rounded-lg border border-[#DED5C9] bg-[#FFFEFA] text-xs text-[#2B1D18] outline-none focus:border-[#8F5E24]"
              />
              <button
                type="submit"
                className="h-8 px-3.5 rounded-lg bg-[#2B1D18] hover:bg-[#3B2821] text-[#F3D598] text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
              >
                <Plus size={14} />
                <span>Lưu mốc hiện tại</span>
              </button>
            </form>

            {/* Timeline + Preview */}
            {snapshots.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#7C655A] bg-[#F6F2EA]">
                <History size={36} className="opacity-40 mb-2 text-[#8F5E24]" />
                <p className="text-sm font-semibold text-[#2B1D18]">Chưa có mốc phiên bản nào được lưu cho chương này</p>
                <p className="text-xs mt-1 max-w-md">
                  Bấm <strong>Lưu mốc hiện tại</strong> ở trên, hoặc ứng dụng sẽ tự động tạo mốc khi bạn lưu chương, phân tích lại hoặc thay thế hàng loạt.
                </p>
              </div>
            ) : (
              <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
                {/* Danh sách phiên bản */}
                <div className="md:w-80 border-b md:border-b-0 md:border-r border-[#DED5C9] bg-[#F6F2EA] overflow-y-auto p-2.5 space-y-1.5 max-h-56 md:max-h-none shrink-0">
                  {snapshots.map(snap => {
                    const isSelected = snap.id === selectedSnapshot?.id;
                    const badge = REASON_LABELS[snap.reason] || REASON_LABELS.auto;
                    const timeStr = new Date(snap.timestamp).toLocaleString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric'
                    });
                    return (
                      <div
                        key={snap.id}
                        onClick={() => setSelectedSnapshotId(snap.id)}
                        className={`p-2.5 rounded-xl border cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#FFFEFA] border-[#8F5E24] shadow-sm'
                            : 'bg-[#FFFEFA]/70 border-[#DED5C9] hover:bg-[#FFFEFA]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md border ${badge.cls}`}>
                            {badge.text}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteSnapshot(snap.id);
                            }}
                            className="p-1 rounded-md text-[#9C8A80] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                            title="Xóa mốc này"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>

                        <div className="text-xs font-bold text-[#2B1D18] mt-1.5 line-clamp-2">
                          {snap.label || 'Bản lưu phiên bản'}
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-[#7C655A] mt-1.5">
                          <span>{timeStr}</span>
                          <span className="font-mono tabular-nums">
                            {snap.wordCount.toLocaleString('vi-VN')} từ
                          </span>
                        </div>

                        <div className="flex items-center gap-1 text-[10px] text-[#2B6B4F] mt-0.5 tabular-nums">
                          <CheckCircle2 size={10} />
                          <span>
                            {snap.completedSegments.length}/{snap.segments.length} đoạn đã tick
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Vùng xem trước + nút khôi phục */}
                <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#FFFEFA]">
                  {selectedSnapshot && (
                    <>
                      <div className="px-3.5 py-2.5 bg-[#F3EEE5] border-b border-[#DED5C9] flex flex-wrap items-center justify-between gap-2 shrink-0">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#2B1D18] truncate">
                            Xem trước: {selectedSnapshot.label}
                          </div>
                          <div className="text-[10px] text-[#7C655A] tabular-nums">
                            {selectedSnapshot.segments.length} đoạn · {selectedSnapshot.wordCount.toLocaleString('vi-VN')} từ
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex bg-[#EFE9DE] p-0.5 rounded-lg border border-[#DED5C9]">
                            <button
                              type="button"
                              onClick={() => setPreviewMode('edit-only')}
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                                previewMode === 'edit-only' ? 'bg-[#FFFEFA] text-[#2B1D18] shadow-2xs' : 'text-[#7C655A]'
                              }`}
                            >
                              <FileText size={11} />
                              <span>Chỉ Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setPreviewMode('bilingual')}
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                                previewMode === 'bilingual' ? 'bg-[#FFFEFA] text-[#2B1D18] shadow-2xs' : 'text-[#7C655A]'
                              }`}
                            >
                              <Columns2 size={11} />
                              <span>Song ngữ</span>
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              onRestoreSnapshot(selectedSnapshot);
                              onClose();
                            }}
                            className="h-8 px-3 rounded-lg bg-[#2B1D18] hover:bg-[#3B2821] text-[#F3D598] text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
                          >
                            <RotateCcw size={13} />
                            <span>Khôi phục phiên bản này</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 overflow-y-auto p-4 space-y-2.5 select-text">
                        {previewMode === 'edit-only' ? (
                          <div className="max-w-3xl mx-auto space-y-2 text-xs sm:text-sm leading-relaxed text-[#2B1D18]">
                            {selectedSnapshot.segments.map((seg, i) => (
                              <p key={i} className="whitespace-pre-wrap">
                                {seg.natural || '(Đoạn trống)'}
                              </p>
                            ))}
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {selectedSnapshot.segments.map((seg, i) => (
                              <div
                                key={i}
                                className="p-2.5 rounded-xl border border-[#DED5C9] bg-[#FFFEFA] grid grid-cols-1 md:grid-cols-2 gap-2 text-xs"
                              >
                                <div className="text-[#5C4338] font-serif-sc border-b md:border-b-0 md:border-r border-[#EFE9DE] pb-1.5 md:pb-0 md:pr-2.5">
                                  {seg.source || '(Không có raw)'}
                                </div>
                                <div className="text-[#2B1D18] font-medium">
                                  {seg.natural || '(Chưa edit)'}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
