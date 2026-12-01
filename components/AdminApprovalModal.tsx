import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Timestamp } from 'firebase/firestore';
import {
  AlertCircle,
  Ban,
  Check,
  Clock,
  Loader2,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  ADMIN_APPROVER_EMAIL,
  AccessApprovalRecord,
  AccessApprovalStatus,
  deleteUserAccessRequest,
  updateUserAccessStatus,
} from '../services/accessControlService';

interface AdminApprovalModalProps {
  isOpen: boolean;
  onClose: () => void;
  requests: AccessApprovalRecord[];
  loadingError?: string | null;
}

const formatRequestTime = (ts?: Timestamp | number | null): string => {
  if (!ts) return 'Vừa xong';
  let date: Date | null = null;
  if (typeof ts === 'number') {
    date = new Date(ts);
  } else if (ts instanceof Timestamp) {
    date = ts.toDate();
  } else if (typeof ts === 'object' && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    date = (ts as { toDate: () => Date }).toDate();
  }
  if (!date || Number.isNaN(date.getTime())) return 'Vừa xong';
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())} ${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
};

export const AdminApprovalModal: React.FC<AdminApprovalModalProps> = ({
  isOpen,
  onClose,
  requests,
  loadingError,
}) => {
  const [filterStatus, setFilterStatus] = useState<'all' | AccessApprovalStatus>('pending');
  const [searchText, setSearchText] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const r of requests) {
      if (r.status === 'pending') pending += 1;
      else if (r.status === 'approved') approved += 1;
      else if (r.status === 'rejected') rejected += 1;
    }
    return { pending, approved, rejected, all: requests.length };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return requests.filter((r) => {
      if (filterStatus !== 'all' && r.status !== filterStatus) return false;
      if (!q) return true;
      return (
        (r.email || '').toLowerCase().includes(q) ||
        (r.displayName || '').toLowerCase().includes(q)
      );
    });
  }, [requests, filterStatus, searchText]);

  if (!isOpen) return null;

  const handleSetStatus = async (uid: string, status: AccessApprovalStatus) => {
    if (busyUid) return;
    setBusyUid(uid);
    setActionError(null);
    setConfirmDeleteUid(null);
    try {
      await updateUserAccessStatus(uid, status);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái người dùng.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleDelete = async (uid: string) => {
    if (busyUid) return;
    setBusyUid(uid);
    setActionError(null);
    try {
      await deleteUserAccessRequest(uid);
      setConfirmDeleteUid(null);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Không thể xóa yêu cầu này.');
    } finally {
      setBusyUid(null);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-[#1F1410]/60 backdrop-blur-xs">
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative z-10 w-full max-w-2xl max-h-[88vh] bg-[#FFFEFA] text-[#2B1D18] rounded-2xl border border-[#DFD5C8] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#2B1D18] text-[#F3D598] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <UserCheck size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">Duyệt tài khoản truy cập</h2>
              <p className="text-[11px] text-[#D8CBB9] truncate">
                Quản trị viên: {ADMIN_APPROVER_EMAIL}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#D8CBB9] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* Filter tabs + search */}
        <div className="px-5 py-3 bg-[#EFE9DE] border-b border-[#E3DBD0] space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'pending', label: 'Chờ duyệt', count: counts.pending },
                { key: 'approved', label: 'Đã duyệt', count: counts.approved },
                { key: 'rejected', label: 'Từ chối', count: counts.rejected },
                { key: 'all', label: 'Tất cả', count: counts.all },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterStatus(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  filterStatus === tab.key
                    ? 'bg-[#2B1D18] text-[#F3D598] shadow-xs'
                    : 'bg-[#FFFEFA] text-[#5C4338] hover:bg-white border border-[#DED5C9]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[11px] font-mono tabular-nums ${
                    filterStatus === tab.key
                      ? 'text-[#F3D598]/90'
                      : tab.key === 'pending' && tab.count > 0
                      ? 'text-red-700 font-bold'
                      : 'text-[#7C655A]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8E766B]" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Tìm theo email hoặc tên người dùng..."
              className="w-full h-9 pl-9 pr-8 rounded-lg border border-[#DED5C9] bg-white text-xs text-[#2B1D18] outline-none focus:border-[#8F5E24]"
            />
            {searchText && (
              <button
                type="button"
                onClick={() => setSearchText('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7C655A] hover:text-[#2B1D18] cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5 bg-[#FAF7F2]">
          {(loadingError || actionError) && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-600" />
              <span>{actionError || loadingError}</span>
            </div>
          )}

          {filteredRequests.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#7C655A]">
              {searchText
                ? 'Không tìm thấy email hoặc tài khoản phù hợp.'
                : filterStatus === 'pending'
                ? 'Hiện không có tài khoản mới nào đang chờ duyệt.'
                : 'Danh sách trống.'}
            </div>
          ) : (
            filteredRequests.map((req) => {
              const isBusy = busyUid === req.uid;
              const isConfirmingDelete = confirmDeleteUid === req.uid;
              return (
                <div
                  key={req.uid}
                  className="p-3.5 rounded-xl border border-[#E3DBD0] bg-[#FFFEFA] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {req.photoURL ? (
                      <img
                        src={req.photoURL}
                        alt={req.displayName || req.email}
                        className="w-9 h-9 rounded-full border border-[#DED5C9] object-cover shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-[#EFE9DE] text-[#2B1D18] flex items-center justify-center text-xs font-bold shrink-0">
                        {(req.email || '?').slice(0, 1).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-[#2B1D18] truncate">
                          {req.displayName || req.email || req.uid}
                        </span>
                        <span className="text-[#C8BCB0]" aria-hidden="true">·</span>
                        {req.status === 'pending' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                            <Clock size={11} /> Chờ duyệt
                          </span>
                        )}
                        {req.status === 'approved' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <ShieldCheck size={11} /> Đã duyệt
                          </span>
                        )}
                        {req.status === 'rejected' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700">
                            <Ban size={11} /> Từ chối
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#5C4338] truncate">{req.email}</div>
                      <div className="text-[10px] text-[#7C655A] mt-0.5 tabular-nums">
                        Gửi lúc: {formatRequestTime(req.requestedAt)}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 shrink-0 justify-end">
                    {req.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSetStatus(req.uid, 'approved')}
                        className="h-8 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        {isBusy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                        <span>{req.status === 'rejected' ? 'Duyệt lại' : 'Duyệt'}</span>
                      </button>
                    )}

                    {req.status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSetStatus(req.uid, 'rejected')}
                        className="h-8 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 disabled:opacity-50 text-red-700 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        {isBusy ? <Loader2 size={13} className="animate-spin" /> : <Ban size={13} />}
                        <span>{req.status === 'approved' ? 'Thu hồi' : 'Từ chối'}</span>
                      </button>
                    )}

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(req.uid)}
                          className="h-8 px-2.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Xác nhận xóa
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUid(null)}
                          className="h-8 px-2 rounded-lg border border-[#DED5C9] text-[11px] text-[#5C4338] hover:bg-[#EFE9DE] cursor-pointer"
                        >
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteUid(req.uid)}
                        className="h-8 w-8 rounded-lg border border-[#DED5C9] bg-[#FFFEFA] hover:bg-red-50 hover:border-red-200 text-[#7C655A] hover:text-red-700 flex items-center justify-center transition-colors cursor-pointer"
                        title="Xóa bản ghi yêu cầu này"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
