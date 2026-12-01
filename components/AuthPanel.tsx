import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { auth } from '../services/firebase';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut, 
  onAuthStateChanged, 
  User,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  linkWithCredential,
  linkWithPopup,
  EmailAuthProvider
} from 'firebase/auth';
import { 
  LogIn, 
  LogOut, 
  User as UserIcon, 
  Lock, 
  Mail, 
  Chrome, 
  X, 
  AlertCircle, 
  CheckCircle2,
  Link as LinkIcon,
  Loader2,
  UserCheck
} from 'lucide-react';

interface AuthPanelProps {
  isAdmin?: boolean;
  pendingApprovalCount?: number;
  onOpenAdminApprovals?: () => void;
}

export const AuthPanel: React.FC<AuthPanelProps> = ({
  isAdmin = false,
  pendingApprovalCount = 0,
  onOpenAdminApprovals,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'register'>('signin');
  
  // Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  
  // Feedback states
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  // Map Firebase errors to Vietnamese friendly messages
  const getFriendlyErrorMessage = (errorCode: string) => {
    switch (errorCode) {
      case 'auth/operation-not-allowed':
        return 'Phương thức đăng nhập này (Email hoặc Google) chưa được BẬT trong Firebase Console của dự án.';
      case 'auth/unauthorized-domain':
        return 'Tên miền trang web này chưa được thêm vào Authorized Domains trong Firebase Console.';
      case 'auth/popup-closed-by-user':
        return 'Cửa sổ đăng nhập đã bị đóng trước khi hoàn tất xác thực.';
      case 'auth/popup-blocked':
        return 'Trình duyệt đã chặn cửa sổ pop-up đăng nhập. Vui lòng cho phép pop-up.';
      case 'auth/email-already-in-use':
        return 'Email này đã được sử dụng bởi một tài khoản khác.';
      case 'auth/invalid-email':
        return 'Địa chỉ email không hợp lệ.';
      case 'auth/weak-password':
        return 'Mật khẩu quá yếu (yêu cầu tối thiểu 6 ký tự).';
      case 'auth/wrong-password':
        return 'Mật khẩu không chính xác.';
      case 'auth/user-not-found':
        return 'Không tìm thấy tài khoản sử dụng email này.';
      case 'auth/credential-already-in-use':
        return 'Thông tin đăng nhập này đã liên kết với một tài khoản khác.';
      case 'auth/provider-already-linked':
        return 'Tài khoản này đã được liên kết với hình thức đăng nhập này rồi.';
      case 'auth/invalid-credential':
        return 'Thông tin đăng nhập không hợp lệ (sai email hoặc sai mật khẩu).';
      default:
        return errorCode ? `Lỗi xác thực (${errorCode}). Vui lòng kiểm tra lại cấu hình Firebase.` : 'Có lỗi xảy ra trong quá trình xác thực. Vui lòng thử lại sau.';
    }
  };

  const resetForm = () => {
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setError('');
    setSuccess('');
  };

  const handleOpenModal = () => {
    resetForm();
    setAuthMode('signin');
    setIsModalOpen(true);
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setSuccess('');
    setLoading(true);
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
      setSuccess('Đăng nhập bằng Google thành công!');
      setTimeout(() => setIsModalOpen(false), 800);
    } catch (err: any) {
      console.error('Lỗi đăng nhập Google:', err);
      setError(getFriendlyErrorMessage(err.code || err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!email.trim() || !password) {
      setError('Vui lòng điền đầy đủ email và mật khẩu.');
      return;
    }

    setLoading(true);

    try {
      if (authMode === 'register') {
        if (password !== confirmPassword) {
          setError('Xác nhận mật khẩu không trùng khớp.');
          setLoading(false);
          return;
        }
        await createUserWithEmailAndPassword(auth, email, password);
        setSuccess('Đăng ký tài khoản mới thành công!');
        setTimeout(() => setIsModalOpen(false), 1000);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
        setSuccess('Đăng nhập thành công!');
        setTimeout(() => setIsModalOpen(false), 1000);
      }
    } catch (err: any) {
      console.error('Lỗi xác thực email:', err);
      setError(getFriendlyErrorMessage(err.code || err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleLinkEmailPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!user) {
      setError('Bạn cần đăng nhập trước khi thực hiện liên kết.');
      return;
    }

    if (!email.trim() || !password) {
      setError('Vui lòng điền đầy đủ email và mật khẩu để liên kết.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Xác nhận mật khẩu liên kết không khớp.');
      return;
    }

    setLoading(true);
    const credential = EmailAuthProvider.credential(email, password);

    try {
      await linkWithCredential(user, credential);
      setSuccess('Liên kết Email & Mật khẩu vào tài khoản Google thành công!');
      resetForm();
    } catch (err: any) {
      console.error('Lỗi liên kết Email/Password:', err);
      setError(getFriendlyErrorMessage(err.code || err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleLinkGoogle = async () => {
    setError('');
    setSuccess('');

    if (!user) {
      setError('Bạn cần đăng nhập trước khi liên kết Google.');
      return;
    }

    setLoading(true);
    const provider = new GoogleAuthProvider();

    try {
      await linkWithPopup(user, provider);
      setSuccess('Liên kết tài khoản Google thành công!');
    } catch (err: any) {
      console.error('Lỗi liên kết Google:', err);
      setError(getFriendlyErrorMessage(err.code || err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    setError('');
    setSuccess('');
    try {
      await signOut(auth);
      setIsModalOpen(false);
    } catch (err: any) {
      console.error('Lỗi đăng xuất:', err);
    }
  };

  // Check providers of current user
  const hasGoogleProvider = user?.providerData.some(p => p.providerId === 'google.com') || false;
  const hasEmailProvider = user?.providerData.some(p => p.providerId === 'password') || false;

  return (
    <>
      {user ? (
        <div className="flex items-center gap-1.5 shrink-0">
          <button 
            onClick={handleOpenModal}
            className="relative flex items-center justify-center sm:justify-start sm:gap-1.5 text-[11px] font-medium text-[#F5EAD7] hover:text-white hover:bg-white/15 bg-white/10 h-8 w-8 sm:w-auto sm:px-2.5 rounded-lg border border-white/15 transition-colors shrink-0 cursor-pointer"
            title="Quản lý tài khoản"
          >
            <UserIcon size={13} className="text-[#F3D598]" />
            <span className="hidden sm:inline max-w-[80px] sm:max-w-[120px] truncate">{user.displayName || user.email}</span>
            {isAdmin && pendingApprovalCount > 0 && (
              <span className="px-1.5 py-0.2 rounded bg-red-600 text-white text-[9px] font-mono font-bold leading-tight tabular-nums">
                {pendingApprovalCount}
              </span>
            )}
          </button>
          
          <button 
            onClick={handleSignOut} 
            className="flex items-center justify-center w-8 h-8 rounded-lg border border-white/15 text-[#E6D9C7] hover:text-white hover:bg-white/15 transition-all bg-white/5 shrink-0 cursor-pointer" 
            title="Đăng xuất"
          >
            <LogOut size={13} />
          </button>
        </div>
      ) : (
        <button 
          onClick={handleOpenModal} 
          className="flex items-center justify-center sm:gap-1.5 text-[11px] font-medium text-[#F5EAD7] hover:text-white bg-white/10 hover:bg-white/15 h-8 w-8 sm:w-auto sm:px-3 rounded-lg border border-white/20 transition-colors shrink-0 cursor-pointer"
          title="Đăng nhập"
        >
          <LogIn size={13} />
          <span className="hidden sm:inline whitespace-nowrap">Đăng nhập</span>
        </button>
      )}

      {/* AUTHENTICATION MODAL */}
      {isModalOpen && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#1F1410]/60 backdrop-blur-xs animate-fade-in">
          <div className="absolute inset-0" onClick={() => setIsModalOpen(false)} />
          
          <div className="relative w-full max-w-md bg-[#FFFEFA] text-[#2B1D18] rounded-2xl border border-[#DFD5C8] shadow-2xl overflow-hidden z-10 animate-scale-up">
            
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 bg-[#2B1D18] text-[#F3D598]">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <UserIcon size={16} />
                {user ? 'Quản lý tài khoản' : authMode === 'signin' ? 'Đăng nhập hệ thống' : 'Đăng ký tài khoản'}
              </h3>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-[#D8CBB9] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 sm:p-6">
              {/* Error & Success Messages */}
              {error && (
                <div className="mb-4 p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2 leading-relaxed">
                  <AlertCircle size={14} className="shrink-0 mt-0.5 text-red-600" />
                  <span>{error}</span>
                </div>
              )}
              {success && (
                <div className="mb-4 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2 leading-relaxed">
                  <CheckCircle2 size={14} className="shrink-0 mt-0.5 text-emerald-600" />
                  <span>{success}</span>
                </div>
              )}

              {/* NOT LOGGED IN MODE */}
              {!user ? (
                <div className="flex flex-col gap-4">
                  {/* Mode Selector */}
                  <div className="flex bg-[#EFE9DE] p-1 rounded-xl border border-[#E3DBD0]">
                    <button 
                      onClick={() => { setAuthMode('signin'); setError(''); }}
                      className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${authMode === 'signin' ? 'bg-[#2B1D18] text-[#F3D598] shadow-xs' : 'text-[#5C4338] hover:text-[#2B1D18]'}`}
                    >
                      Đăng nhập
                    </button>
                    <button 
                      onClick={() => { setAuthMode('register'); setError(''); }}
                      className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${authMode === 'register' ? 'bg-[#2B1D18] text-[#F3D598] shadow-xs' : 'text-[#5C4338] hover:text-[#2B1D18]'}`}
                    >
                      Đăng ký mới
                    </button>
                  </div>

                  {/* Google Sign-in Button */}
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 border border-[#DED5C9] rounded-xl bg-white text-[#2B1D18] font-semibold text-xs hover:bg-[#F6F2EA] transition-all shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    <Chrome size={14} className="text-red-500" />
                    <span>Đăng nhập nhanh bằng Google</span>
                  </button>

                  {/* Divider */}
                  <div className="relative flex py-1 items-center">
                    <div className="flex-grow border-t border-[#E6DDD1]"></div>
                    <span className="flex-shrink mx-3 text-[10px] text-[#7C655A] uppercase tracking-wider font-semibold">hoặc sử dụng Email</span>
                    <div className="flex-grow border-t border-[#E6DDD1]"></div>
                  </div>

                  {/* Email Form */}
                  <form onSubmit={handleEmailAuthSubmit} className="flex flex-col gap-3">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-[#5C4338] mb-1">Địa chỉ Email</label>
                      <div className="relative">
                        <Mail size={14} className="absolute left-3 top-2.5 text-[#8E766B]" />
                        <input 
                          type="email"
                          placeholder="ten@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          disabled={loading}
                          required
                          className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[#DED5C9] bg-[#FBF9F4] text-[#2B1D18] focus:bg-white focus:border-[#8F5E24] focus:outline-hidden disabled:opacity-50"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase text-[#5C4338] mb-1">Mật khẩu</label>
                      <div className="relative">
                        <Lock size={14} className="absolute left-3 top-2.5 text-[#8E766B]" />
                        <input 
                          type="password"
                          placeholder="••••••"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          disabled={loading}
                          required
                          className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[#DED5C9] bg-[#FBF9F4] text-[#2B1D18] focus:bg-white focus:border-[#8F5E24] focus:outline-hidden disabled:opacity-50"
                        />
                      </div>
                    </div>

                    {authMode === 'register' && (
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-[#5C4338] mb-1">Xác nhận mật khẩu</label>
                        <div className="relative">
                          <Lock size={14} className="absolute left-3 top-2.5 text-[#8E766B]" />
                          <input 
                            type="password"
                            placeholder="••••••"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            disabled={loading}
                            required
                            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[#DED5C9] bg-[#FBF9F4] text-[#2B1D18] focus:bg-white focus:border-[#8F5E24] focus:outline-hidden disabled:opacity-50"
                          />
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="mt-2 w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#2B1D18] text-[#F3D598] font-bold text-xs hover:bg-[#3B2821] transition-all disabled:opacity-50 shadow-sm cursor-pointer"
                    >
                      {loading ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : authMode === 'signin' ? (
                        <LogIn size={14} />
                      ) : (
                        <UserIcon size={14} />
                      )}
                      <span>{authMode === 'signin' ? 'Đăng nhập' : 'Đăng ký tài khoản'}</span>
                    </button>
                  </form>
                </div>
              ) : (
                /* LOGGED IN & ACCOUNT LINKING MANAGEMENT MODE */
                <div className="flex flex-col gap-4">
                  {/* User Info card */}
                  <div className="bg-[#F6F2EA] p-3.5 rounded-xl border border-[#E3DBD0] flex flex-col gap-0.5">
                    <span className="text-[10px] font-bold text-[#7C655A] uppercase tracking-wider">Tài khoản hiện tại</span>
                    <div className="text-sm font-bold text-[#2B1D18] truncate">{user.displayName || 'Người dùng'}</div>
                    <div className="text-xs text-[#5C4338] truncate">{user.email || 'Chưa cung cấp email'}</div>
                  </div>

                  {isAdmin && onOpenAdminApprovals && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsModalOpen(false);
                        onOpenAdminApprovals();
                      }}
                      className="w-full flex items-center justify-between gap-2 p-3.5 rounded-xl border border-[#DED5C9] bg-white hover:bg-[#F7F1E6] text-[#2B1D18] transition-colors shadow-2xs cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#2B1D18] text-[#F3D598] flex items-center justify-center shrink-0">
                          <UserCheck size={15} />
                        </div>
                        <div className="text-left min-w-0">
                          <div className="text-xs font-bold text-[#2B1D18]">Duyệt mail truy cập</div>
                          <div className="text-[11px] text-[#7C655A] truncate">
                            Quản lý yêu cầu đăng nhập mới
                          </div>
                        </div>
                      </div>
                      {pendingApprovalCount > 0 ? (
                        <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-mono font-bold shrink-0 tabular-nums">
                          {pendingApprovalCount} chờ
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-[#7C655A] shrink-0">Mở</span>
                      )}
                    </button>
                  )}

                  <div className="border-t border-[#E6DDD1] pt-3.5">
                    <h4 className="text-xs font-bold text-[#5C4338] mb-3 flex items-center gap-1.5">
                      <LinkIcon size={13} />
                      <span>Trạng thái liên kết đăng nhập</span>
                    </h4>

                    <div className="flex flex-col gap-2.5">
                      {/* Google Provider Status */}
                      <div className="flex items-center justify-between p-3 rounded-xl border bg-white border-[#E3DBD0] text-xs">
                        <div className="flex items-center gap-2">
                          <Chrome size={14} className="text-red-500" />
                          <span className="font-semibold text-[#2B1D18]">Google Auth</span>
                        </div>
                        {hasGoogleProvider ? (
                          <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                            <CheckCircle2 size={12} /> Đã liên kết
                          </span>
                        ) : (
                          <button
                            onClick={handleLinkGoogle}
                            disabled={loading}
                            className="text-[11px] font-bold text-[#F3D598] bg-[#2B1D18] hover:bg-[#3B2821] px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            Liên kết Google
                          </button>
                        )}
                      </div>

                      {/* Email/Password Provider Status & Form */}
                      <div className="p-3 rounded-xl border bg-white border-[#E3DBD0] text-xs">
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-2">
                            <Mail size={14} className="text-[#8F5E24]" />
                            <span className="font-semibold text-[#2B1D18]">Email + Mật khẩu</span>
                          </div>
                          {hasEmailProvider ? (
                            <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                              <CheckCircle2 size={12} /> Đã liên kết
                            </span>
                          ) : (
                            <span className="text-[11px] font-medium text-amber-700">
                              Chưa có liên kết
                            </span>
                          )}
                        </div>

                        {/* Link Email/Password Form if not linked */}
                        {!hasEmailProvider && (
                          <form onSubmit={handleLinkEmailPassword} className="mt-3 flex flex-col gap-2 border-t border-[#EFE9DE] pt-2.5">
                            <p className="text-[10px] text-[#7C655A] leading-relaxed">
                              Để đăng nhập bằng email + mật khẩu vào tài khoản Google hiện tại, hãy thiết lập bên dưới:
                            </p>
                            
                            <div>
                              <input 
                                type="email"
                                placeholder="Nhập Email của bạn"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                disabled={loading}
                                required
                                className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-[#DED5C9] bg-[#FBF9F4] text-[#2B1D18] focus:bg-white focus:border-[#8F5E24] focus:outline-hidden disabled:opacity-50"
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <input 
                                type="password"
                                placeholder="Đặt mật khẩu"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                disabled={loading}
                                required
                                className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-[#DED5C9] bg-[#FBF9F4] text-[#2B1D18] focus:bg-white focus:border-[#8F5E24] focus:outline-hidden disabled:opacity-50"
                              />
                              <input 
                                type="password"
                                placeholder="Xác nhận lại"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                disabled={loading}
                                required
                                className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-[#DED5C9] bg-[#FBF9F4] text-[#2B1D18] focus:bg-white focus:border-[#8F5E24] focus:outline-hidden disabled:opacity-50"
                              />
                            </div>

                            <button
                              type="submit"
                              disabled={loading}
                              className="mt-1 w-full py-2 rounded-lg bg-[#2B1D18] text-[#F3D598] font-bold text-[11px] hover:bg-[#3B2821] transition-colors flex items-center justify-center gap-1 shadow-xs cursor-pointer"
                            >
                              {loading ? <Loader2 size={11} className="animate-spin" /> : <LinkIcon size={11} />}
                              <span>Tạo liên kết Email & Mật khẩu</span>
                            </button>
                          </form>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Logout Action */}
                  <button
                    onClick={handleSignOut}
                    className="mt-1 w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-red-200 text-red-700 bg-red-50/70 font-bold text-xs hover:bg-red-100 transition-all cursor-pointer"
                  >
                    <LogOut size={14} />
                    <span>Đăng xuất khỏi thiết bị</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

