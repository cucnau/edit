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
    <div className="min-h-screen w-full bg-[#F5E6D3] text-[#3E2723] flex items-center justify-center p-4 font-sans">
      <div className="w-full max-w-md bg-[#FFFDF7] border border-[#D7CCC8] rounded-2xl shadow-lg p-6 sm:p-7">
        {!authReady || (firebaseUser && firebaseUser.emailVerified && checkingAccess) ? (
          <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 size={26} className="animate-spin text-[#5D4037]" />
            <div className="text-sm font-bold text-[#3E2723]">
              {!authReady ? 'Đang khởi tạo bảo mật...' : 'Đang kiểm tra quyền truy cập...'}
            </div>
            <p className="text-xs text-[#8D6E63]">Vui lòng chờ trong giây lát.</p>
          </div>
        ) : !firebaseUser ? (
          <div>
            <div className="flex flex-col items-center text-center mb-5">
              <div className="w-12 h-12 rounded-2xl bg-[#4E342E] text-[#FFECB3] flex items-center justify-center shadow-sm mb-3">
                <Lock size={22} />
              </div>
              <h1 className="text-lg font-bold text-[#3E2723]">Đăng nhập để truy cập</h1>
              <p className="text-xs text-[#795548] mt-1.5 leading-relaxed">
                Tài khoản mới đăng nhập lần đầu sẽ tự động gửi yêu cầu tới{' '}
                <span className="font-semibold text-[#4E342E]">{ADMIN_APPROVER_EMAIL}</span> để duyệt trước khi vào ứng dụng.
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
              className="w-full bg-[#4E342E] hover:bg-[#3E2723] disabled:bg-[#A1887F] text-[#FFECB3] font-bold text-sm py-2.5 px-4 rounded-xl transition-colors flex items-center justify-center gap-2.5 shadow-sm cursor-pointer"
            >
              {submitting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Chrome size={16} />
              )}
              <span>Đăng nhập bằng Google</span>
            </button>

            <div className="mt-4 pt-3 border-t border-[#EFEBE9] text-center">
              <button
                type="button"
                onClick={() => {
                  setShowEmailForm((v) => !v);
                  setAuthError(null);
                }}
                className="text-xs font-semibold text-[#795548] hover:text-[#3E2723] underline underline-offset-2 cursor-pointer"
              >
                {showEmailForm ? 'Ẩn đăng nhập bằng Email' : 'Hoặc đăng nhập bằng Email & Mật khẩu đã liên kết'}
              </button>
            </div>

            {showEmailForm && (
              <form onSubmit={handleEmailLogin} className="mt-3.5 space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#5D4037] uppercase tracking-wider mb-1">
                    Email
                  </label>
                  <div className="relative">
                    <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8D6E63]" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ten@gmail.com"
                      disabled={submitting}
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#D7CCC8] bg-white text-[#3E2723] outline-none focus:border-[#5D4037]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#5D4037] uppercase tracking-wider mb-1">
                    Mật khẩu
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    disabled={submitting}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#D7CCC8] bg-white text-[#3E2723] outline-none focus:border-[#5D4037]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-[#5D4037] hover:bg-[#4E342E] disabled:opacity-50 text-white font-bold text-xs py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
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
              <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mb-3">
                <Mail size={22} />
              </div>
              <h1 className="text-lg font-bold text-[#3E2723]">Cần xác minh địa chỉ Email</h1>
              <p className="text-xs text-[#795548] mt-1.5 leading-relaxed">
                Tài khoản <strong className="text-[#3E2723]">{firebaseUser.email}</strong> chưa xác minh email nên hệ thống tạm khóa truy cập để đảm bảo an toàn.
              </p>
            </div>

            {authError && (
              <div className="mb-3 p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs">
                {authError}
              </div>
            )}
            {infoMsg && (
              <div className="mb-3 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
                <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                <span>{infoMsg}</span>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleSendVerification}
                disabled={submitting}
                className="w-full bg-[#4E342E] hover:bg-[#3E2723] text-[#FFECB3] font-bold text-xs py-2.5 rounded-xl transition-colors cursor-pointer"
              >
                Gửi email xác minh
              </button>
              <button
                type="button"
                onClick={handleReloadVerification}
                disabled={submitting}
                className="w-full bg-[#EFE5D9] hover:bg-[#E6D7C3] text-[#3E2723] font-bold text-xs py-2.5 rounded-xl border border-[#D7CCC8] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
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
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-700 flex items-center justify-center mx-auto mb-3">
              <AlertCircle size={22} />
            </div>
            <h1 className="text-lg font-bold text-[#3E2723]">Chưa thể xác minh quyền truy cập</h1>
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3 mt-3 text-left leading-relaxed">
              {accessError}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setRetrySeed((s) => s + 1)}
                className="w-full bg-[#4E342E] hover:bg-[#3E2723] text-[#FFECB3] font-bold text-xs py-2.5 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw size={13} />
                <span>Thử kiểm tra lại</span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full text-xs font-semibold text-[#5D4037] hover:bg-[#EFE5D9] py-2 rounded-xl border border-[#D7CCC8] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut size={13} />
                <span>Đăng xuất</span>
              </button>
            </div>
          </div>
        ) : accessStatus === 'rejected' ? (
          <div className="text-center">
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-700 flex items-center justify-center mx-auto mb-3">
              <Ban size={22} />
            </div>
            <h1 className="text-lg font-bold text-[#3E2723]">Tài khoản chưa được cấp quyền</h1>
            <p className="text-xs text-[#795548] mt-1.5 leading-relaxed">
              Email <strong className="text-[#3E2723]">{firebaseUser.email}</strong> hiện đang ở trạng thái bị từ chối hoặc đã bị thu hồi quyền truy cập bởi{' '}
              <span className="font-semibold text-[#4E342E]">{ADMIN_APPROVER_EMAIL}</span>.
            </p>
            {accessRecord?.note && (
              <div className="mt-3 p-2.5 rounded-xl bg-[#EFE5D9] border border-[#D7CCC8] text-xs text-[#4E342E] text-left">
                <span className="font-bold">Ghi chú:</span> {accessRecord.note}
              </div>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="mt-5 w-full bg-[#4E342E] hover:bg-[#3E2723] text-[#FFECB3] font-bold text-xs py-2.5 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut size={14} />
              <span>Đăng xuất / Dùng tài khoản khác</span>
            </button>
          </div>
        ) : (
          <div className="text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto mb-3">
              <Clock size={22} />
            </div>
            <h1 className="text-lg font-bold text-[#3E2723]">Tài khoản đang chờ duyệt</h1>
            <p className="text-xs text-[#795548] mt-1.5 leading-relaxed">
              Yêu cầu truy cập cho tài khoản bên dưới đã được ghi nhận. Khi quản trị viên{' '}
              <strong className="text-[#4E342E]">{ADMIN_APPROVER_EMAIL}</strong> bấm duyệt, trang sẽ tự động mở khóa ngay lập tức.
            </p>

            <div className="mt-4 p-3 rounded-xl bg-[#EFE5D9] border border-[#D7CCC8] text-left flex items-center gap-3">
              {firebaseUser.photoURL ? (
                <img
                  src={firebaseUser.photoURL}
                  alt={firebaseUser.displayName || firebaseUser.email || 'User'}
                  className="w-9 h-9 rounded-full border border-[#D7CCC8] object-cover shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-[#4E342E] text-[#FFECB3] flex items-center justify-center text-xs font-bold shrink-0">
                  {(firebaseUser.email || '?').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                {firebaseUser.displayName && (
                  <div className="text-xs font-bold text-[#3E2723] truncate">{firebaseUser.displayName}</div>
                )}
                <div className="text-[11px] text-[#5D4037] truncate">{firebaseUser.email}</div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 shrink-0">
                Chờ duyệt
              </span>
            </div>

            <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-[#8D6E63]">
              <Loader2 size={12} className="animate-spin" />
              <span>Đang lắng nghe trạng thái phê duyệt theo thời gian thực...</span>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="mt-5 w-full bg-white hover:bg-[#EFE5D9] text-[#4E342E] font-bold text-xs py-2.5 rounded-xl border border-[#D7CCC8] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut size={14} />
              <span>Đăng xuất / Đổi tài khoản khác</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
