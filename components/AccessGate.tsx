import React, { useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Chrome,
  Clock,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { auth } from '../services/firebase';
import {
  ADMIN_APPROVER_EMAIL,
  AccessApprovalRecord,
  AccessApprovalStatus,
  ensureAndSubscribeMyAccess,
  isVerifiedAdminUser,
} from '../services/accessControlService';

interface AccessGateProps {
  children: React.ReactNode;
}

const getFriendlyAuthError = (codeOrMessage: string): string => {
  if (codeOrMessage.includes('auth/unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return `Tên miền (${host || 'hiện tại'}) chưa được thêm vào Authorized domains trong Firebase Console (Authentication -> Settings -> Authorized domains).`;
  }
  if (codeOrMessage.includes('auth/popup-closed-by-user')) {
    return 'Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.';
  }
  if (codeOrMessage.includes('auth/popup-blocked')) {
    return 'Trình duyệt đang chặn cửa sổ pop-up đăng nhập. Vui lòng cho phép pop-up rồi thử lại.';
  }
  if (codeOrMessage.includes('auth/operation-not-allowed')) {
    return 'Phương thức đăng nhập này chưa được bật trong Firebase Console.';
  }
  if (codeOrMessage.includes('auth/invalid-credential') || codeOrMessage.includes('auth/wrong-password')) {
    return 'Email hoặc mật khẩu không chính xác.';
  }
  if (codeOrMessage.includes('auth/user-not-found')) {
    return 'Không tìm thấy tài khoản với email này.';
  }
  if (codeOrMessage.includes('auth/invalid-email')) {
    return 'Địa chỉ email không hợp lệ.';
  }
  if (codeOrMessage.includes('auth/too-many-requests')) {
    return 'Thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.';
  }
  return codeOrMessage || 'Đăng nhập thất bại. Vui lòng thử lại.';
};

export const AccessGate: React.FC<AccessGateProps> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);

  const [checkingAccess, setCheckingAccess] = useState(false);
  const [accessStatus, setAccessStatus] = useState<AccessApprovalStatus | null>(null);
  const [accessRecord, setAccessRecord] = useState<AccessApprovalRecord | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [retrySeed, setRetrySeed] = useState(0);

  // Login UI state
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      setAuthError(null);
      setInfoMsg(null);
      setAccessError(null);
      if (!user) {
        setAccessStatus(null);
        setAccessRecord(null);
        setCheckingAccess(false);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    if (!firebaseUser.emailVerified) {
      setCheckingAccess(false);
      setAccessStatus(null);
      return;
    }

    if (isVerifiedAdminUser(firebaseUser)) {
      setCheckingAccess(false);
      setAccessStatus('approved');
      setAccessError(null);
      return;
    }

    setCheckingAccess(true);
    setAccessError(null);

    const unsubAccess = ensureAndSubscribeMyAccess(
      firebaseUser,
      ({ status, record }) => {
        setAccessStatus(status);
        setAccessRecord(record);
        setCheckingAccess(false);
        setAccessError(null);
      },
      (err) => {
        setCheckingAccess(false);
        const msg = err?.message || '';
        if (msg.toLowerCase().includes('permission')) {
          setAccessError(
            'Không có quyền đọc/tạo yêu cầu duyệt trên Firestore (PERMISSION_DENIED). Hãy đảm bảo Firestore Rules mới nhất đã được deploy lên Firebase Console.'
          );
        } else {
          setAccessError('Không thể kiểm tra trạng thái duyệt tài khoản lúc này.');
        }
      }
    );

    return () => {
      unsubAccess();
    };
  }, [authReady, firebaseUser, retrySeed]);

  const handleGoogleLogin = async () => {
    if (submitting) return;
    setSubmitting(true);
    setAuthError(null);
    setInfoMsg(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      setAuthError(getFriendlyAuthError(e?.code || e?.message || ''));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setAuthError(null);
    setInfoMsg(null);
    if (!email.trim() || !password) {
      setAuthError('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }
    setSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setPassword('');
    } catch (err: unknown) {
      const ex = err as { code?: string; message?: string };
      setAuthError(getFriendlyAuthError(ex?.code || ex?.message || ''));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendVerification = async () => {
    if (!firebaseUser || submitting) return;
    setSubmitting(true);
    setAuthError(null);
    setInfoMsg(null);
    try {
      await sendEmailVerification(firebaseUser);
      setInfoMsg('Đã gửi email xác minh. Vui lòng kiểm tra hộp thư (kể cả mục Spam).');
    } catch (err: unknown) {
      const ex = err as { code?: string; message?: string };
      setAuthError(getFriendlyAuthError(ex?.code || ex?.message || ''));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReloadVerification = async () => {
    if (!firebaseUser || submitting) return;
    setSubmitting(true);
    setAuthError(null);
    setInfoMsg(null);
    try {
      await firebaseUser.reload();
      await firebaseUser.getIdToken(true);
      const refreshed = auth.currentUser;
      setFirebaseUser(refreshed ? ({ ...refreshed } as User) : null);
      setRetrySeed((s) => s + 1);
      if (refreshed && !refreshed.emailVerified) {
        setAuthError('Email vẫn chưa được xác minh. Vui lòng nhấn vào liên kết trong hộp thư của bạn.');
      }
    } catch (err: unknown) {
      const ex = err as { code?: string; message?: string };
      setAuthError(getFriendlyAuthError(ex?.code || ex?.message || ''));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    setInfoMsg(null);
    setAccessError(null);
    await signOut(auth).catch(console.warn);
  };

  if (
    authReady &&
    firebaseUser &&
    firebaseUser.emailVerified &&
    (isVerifiedAdminUser(firebaseUser) || accessStatus === 'approved')
  ) {
    return <>{children}</>;
  }

  return (
    <div className="relative z-[1] min-h-screen w-full atelier-backdrop text-[#2B1D18] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[440px] bg-[#FFFEFA] border border-[#DFD5C8] rounded-2xl shadow-[0_24px_60px_-20px_rgba(43,29,24,0.18)] overflow-hidden">
        <div className="h-1 w-full bg-gradient-to-r from-[#8F5E24] via-[#E5BE78] to-[#2B1D18]" />
        <div className="p-6 sm:p-8">
          {!authReady || (firebaseUser && firebaseUser.emailVerified && checkingAccess) ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
              <div className="w-11 h-11 rounded-xl bg-[#F3EEE5] border border-[#E3DBD0] flex items-center justify-center text-[#5C4338]">
                <Loader2 size={22} className="animate-spin" />
              </div>
              <div className="text-sm font-bold text-[#2B1D18]">
                {!authReady ? 'Đang khởi tạo bảo mật...' : 'Đang kiểm tra quyền truy cập...'}
              </div>
              <p className="text-xs text-[#7C655A]">Vui lòng chờ trong giây lát.</p>
            </div>
          ) : !firebaseUser ? (
            <div>
              <div className="flex flex-col items-center text-center mb-6">
                <div className="w-12 h-12 rounded-xl bg-[#2B1D18] text-[#F3D598] flex items-center justify-center shadow-sm mb-3.5 border border-[#4A352D]">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
                    <path d="M8 7h6" />
                    <path d="M8 11h8" />
                  </svg>
                </div>
                <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#8F5E24] mb-1">
                  Không gian biên tập &amp; dịch thuật
                </div>
                <h1 className="font-editorial text-2xl sm:text-[26px] font-bold text-[#2B1D18] leading-tight">
                  Đăng nhập để truy cập
                </h1>
                <p className="text-xs text-[#7C655A] mt-2 leading-relaxed max-w-[34ch]">
                  Tài khoản mới đăng nhập lần đầu sẽ tự động gửi yêu cầu tới{' '}
                  <span className="font-semibold text-[#2B1D18]">{ADMIN_APPROVER_EMAIL}</span> để duyệt trước khi vào ứng dụng.
                </p>
              </div>

              {authError && (
                <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2 leading-relaxed">
                  <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-600" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={submitting}
                className="w-full bg-[#2B1D18] hover:bg-[#3B2821] disabled:bg-[#A8988E] text-[#F3D598] font-semibold text-sm py-2.5 px-4 rounded-xl transition-all flex items-center justify-center gap-2.5 shadow-sm cursor-pointer"
              >
                {submitting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Chrome size={16} />
                )}
                <span>Đăng nhập bằng Google</span>
              </button>

              <div className="mt-5 pt-4 border-t border-[#ECE4D9] text-center">
                <button
                  type="button"
                  onClick={() => {
                    setShowEmailForm((v) => !v);
                    setAuthError(null);
                  }}
                  className="text-xs font-medium text-[#7C655A] hover:text-[#2B1D18] transition-colors cursor-pointer"
                >
                  {showEmailForm ? 'Ẩn đăng nhập bằng Email' : 'Hoặc đăng nhập bằng Email & Mật khẩu đã liên kết'}
                </button>
              </div>

              {showEmailForm && (
                <form onSubmit={handleEmailLogin} className="mt-4 space-y-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-[#5C4338] uppercase tracking-wider mb-1">
                      Email
                    </label>
                    <div className="relative">
                      <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8E766B]" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="ten@gmail.com"
                        disabled={submitting}
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[#DED5C9] bg-[#FBF9F4] text-[#2B1D18] outline-none focus:bg-white focus:border-[#8F5E24] transition-colors"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#5C4338] uppercase tracking-wider mb-1">
                      Mật khẩu
                    </label>
                    <div className="relative">
                      <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8E766B]" />
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••"
                        disabled={submitting}
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[#DED5C9] bg-[#FBF9F4] text-[#2B1D18] outline-none focus:bg-white focus:border-[#8F5E24] transition-colors"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full bg-[#4A352D] hover:bg-[#2B1D18] disabled:opacity-50 text-[#FBF6EC] font-semibold text-xs py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {submitting ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
                    <span>Đăng nhập bằng Email</span>
                  </button>
                </form>
              )}
            </div>
          ) : !firebaseUser.emailVerified ? (
            <div>
              <div className="flex flex-col items-center text-center mb-5">
                <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center mb-3">
                  <Mail size={22} />
                </div>
                <h1 className="font-editorial text-2xl font-bold text-[#2B1D18]">Cần xác minh địa chỉ Email</h1>
                <p className="text-xs text-[#7C655A] mt-1.5 leading-relaxed">
                  Tài khoản <strong className="text-[#2B1D18]">{firebaseUser.email}</strong> chưa xác minh email nên hệ thống tạm khóa truy cập để đảm bảo an toàn.
                </p>
              </div>

              {authError && (
                <div className="mb-3 p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">
                  {authError}
                </div>
              )}
              {infoMsg && (
                <div className="mb-3 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
                  <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                  <span>{infoMsg}</span>
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleSendVerification}
                  disabled={submitting}
                  className="w-full bg-[#2B1D18] hover:bg-[#3B2821] text-[#F3D598] font-bold text-xs py-2.5 rounded-xl transition-colors cursor-pointer"
                >
                  Gửi email xác minh
                </button>
                <button
                  type="button"
                  onClick={handleReloadVerification}
                  disabled={submitting}
                  className="w-full bg-[#F3EEE5] hover:bg-[#E9E1D4] text-[#2B1D18] font-bold text-xs py-2.5 rounded-xl border border-[#DFD5C8] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={13} />
                  <span>Tôi đã xác minh, kiểm tra lại</span>
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full text-xs font-semibold text-red-700 hover:bg-red-50 py-2 rounded-xl border border-red-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut size={13} />
                  <span>Đăng xuất / Đổi tài khoản Google</span>
                </button>
              </div>
            </div>
          ) : accessError ? (
            <div className="text-center">
              <div className="w-12 h-12 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center justify-center mx-auto mb-3">
                <AlertCircle size={22} />
              </div>
              <h1 className="font-editorial text-2xl font-bold text-[#2B1D18]">Chưa thể xác minh quyền truy cập</h1>
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3 mt-3 text-left leading-relaxed">
                {accessError}
              </p>
              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setRetrySeed((s) => s + 1)}
                  className="w-full bg-[#2B1D18] hover:bg-[#3B2821] text-[#F3D598] font-bold text-xs py-2.5 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={13} />
                  <span>Thử kiểm tra lại</span>
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full text-xs font-semibold text-[#5C4338] hover:bg-[#F3EEE5] py-2 rounded-xl border border-[#DFD5C8] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut size={13} />
                  <span>Đăng xuất</span>
                </button>
              </div>
            </div>
          ) : accessStatus === 'rejected' ? (
            <div className="text-center">
              <div className="w-12 h-12 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center justify-center mx-auto mb-3">
                <Ban size={22} />
              </div>
              <h1 className="font-editorial text-2xl font-bold text-[#2B1D18]">Tài khoản chưa được cấp quyền</h1>
              <p className="text-xs text-[#7C655A] mt-1.5 leading-relaxed">
                Email <strong className="text-[#2B1D18]">{firebaseUser.email}</strong> hiện đang ở trạng thái bị từ chối hoặc đã bị thu hồi quyền truy cập bởi{' '}
                <span className="font-semibold text-[#2B1D18]">{ADMIN_APPROVER_EMAIL}</span>.
              </p>
              {accessRecord?.note && (
                <div className="mt-3 p-2.5 rounded-xl bg-[#F3EEE5] border border-[#DFD5C8] text-xs text-[#4A352D] text-left">
                  <span className="font-bold">Ghi chú:</span> {accessRecord.note}
                </div>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                className="mt-5 w-full bg-[#2B1D18] hover:bg-[#3B2821] text-[#F3D598] font-bold text-xs py-2.5 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut size={14} />
                <span>Đăng xuất / Dùng tài khoản khác</span>
              </button>
            </div>
          ) : (
            <div className="text-center">
              <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center mx-auto mb-3">
                <Clock size={22} />
              </div>
              <h1 className="font-editorial text-2xl font-bold text-[#2B1D18]">Tài khoản đang chờ duyệt</h1>
              <p className="text-xs text-[#7C655A] mt-1.5 leading-relaxed">
                Yêu cầu truy cập cho tài khoản bên dưới đã được ghi nhận. Khi quản trị viên{' '}
                <strong className="text-[#2B1D18]">{ADMIN_APPROVER_EMAIL}</strong> bấm duyệt, trang sẽ tự động mở khóa ngay lập tức.
              </p>

              <div className="mt-4 p-3 rounded-xl bg-[#F6F2EA] border border-[#E3DBD0] text-left flex items-center gap-3">
                {firebaseUser.photoURL ? (
                  <img
                    src={firebaseUser.photoURL}
                    alt={firebaseUser.displayName || firebaseUser.email || 'User'}
                    className="w-9 h-9 rounded-full border border-[#DED5C9] object-cover shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-[#2B1D18] text-[#F3D598] flex items-center justify-center text-xs font-bold shrink-0">
                    {(firebaseUser.email || '?').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  {firebaseUser.displayName && (
                    <div className="text-xs font-bold text-[#2B1D18] truncate">{firebaseUser.displayName}</div>
                  )}
                  <div className="text-[11px] text-[#5C4338] truncate">{firebaseUser.email}</div>
                </div>
                <span className="text-[11px] font-semibold text-amber-800 shrink-0">
                  Chờ duyệt
                </span>
              </div>

              <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-[#7C655A]">
                <Loader2 size={12} className="animate-spin" />
                <span>Đang lắng nghe trạng thái phê duyệt...</span>
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                className="mt-5 w-full bg-white hover:bg-[#F3EEE5] text-[#4A352D] font-bold text-xs py-2.5 rounded-xl border border-[#DED5C9] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut size={14} />
                <span>Đăng xuất / Đổi tài khoản khác</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
