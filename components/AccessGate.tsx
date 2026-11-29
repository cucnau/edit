import React, { useState, useEffect, useCallback } from 'react';
import { Lock, Eye, EyeOff, Loader2, ShieldCheck, KeyRound } from 'lucide-react';
import {
  fetchAuthStatus,
  loginWithPassword,
  setupInitialPassword,
  subscribeAuthExpired,
  clearAccessToken,
} from '../services/authService';

interface AccessGateProps {
  children: React.ReactNode;
}

export const AccessGate: React.FC<AccessGateProps> = ({ children }) => {
  const [checking, setChecking] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checkStatus = useCallback(async () => {
    setChecking(true);
    setError(null);
    try {
      const status = await fetchAuthStatus();
      setNeedsSetup(!status.configured);
      setAuthenticated(status.authenticated);
      if (!status.authenticated) {
        clearAccessToken();
      }
    } catch {
      setError('Không thể kết nối tới máy chủ xác thực. Vui lòng thử tải lại trang.');
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  useEffect(() => {
    return subscribeAuthExpired(() => {
      setAuthenticated(false);
      setPassword('');
      setError('Phiên làm việc đã hết hạn. Vui lòng nhập lại mật khẩu.');
      checkStatus();
    });
  }, [checkStatus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (!password) {
      setError('Vui lòng nhập mật khẩu.');
      return;
    }

    if (needsSetup) {
      if (password.length < 4) {
        setError('Mật khẩu phải có ít nhất 4 ký tự.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Mật khẩu xác nhận không khớp.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (needsSetup) {
        await setupInitialPassword(password);
        setNeedsSetup(false);
      } else {
        await loginWithPassword(password);
      }
      setPassword('');
      setConfirmPassword('');
      setAuthenticated(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xác thực thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  if (authenticated) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen w-full bg-[#F5E6D3] text-[#3E2723] flex items-center justify-center p-4 font-sans select-none">
      <div className="w-full max-w-sm bg-[#FFFDF7] border border-[#D7CCC8] rounded-2xl shadow-lg p-6 sm:p-7">
        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-12 h-12 rounded-2xl bg-[#4E342E] text-[#FFECB3] flex items-center justify-center shadow-sm mb-3">
            {needsSetup ? <KeyRound size={22} /> : <Lock size={22} />}
          </div>
          <h1 className="text-lg font-bold text-[#3E2723]">
            {needsSetup ? 'Thiết lập mật khẩu truy cập' : 'Khu vực riêng tư'}
          </h1>
          <p className="text-xs text-[#8D6E63] mt-1 leading-relaxed">
            {needsSetup
              ? 'Máy chủ chưa có mật khẩu khóa web. Hãy nhập mật khẩu bảo vệ lần đầu để khóa trang.'
              : 'Vui lòng nhập mật khẩu để mở khóa ứng dụng.'}
          </p>
        </div>

        {checking ? (
          <div className="py-8 flex flex-col items-center justify-center gap-2 text-[#8D6E63] text-xs">
            <Loader2 size={20} className="animate-spin text-[#5D4037]" />
            <span>Đang kiểm tra trạng thái bảo mật...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5" autoComplete="off">
            <div>
              <label className="block text-[11px] font-bold text-[#5D4037] uppercase tracking-wider mb-1">
                {needsSetup ? 'Mật khẩu mới' : 'Mật khẩu'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu..."
                  autoFocus
                  autoComplete="off"
                  className="w-full bg-white border border-[#D7CCC8] focus:border-[#5D4037] rounded-lg px-3 py-2.5 pr-10 text-sm text-[#3E2723] outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8D6E63] hover:text-[#3E2723] p-1 cursor-pointer"
                  tabIndex={-1}
                  title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {needsSetup && (
              <div>
                <label className="block text-[11px] font-bold text-[#5D4037] uppercase tracking-wider mb-1">
                  Nhập lại mật khẩu
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Xác nhận mật khẩu..."
                  autoComplete="off"
                  className="w-full bg-white border border-[#D7CCC8] focus:border-[#5D4037] rounded-lg px-3 py-2.5 text-sm text-[#3E2723] outline-none transition-colors"
                />
              </div>
            )}

            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 leading-relaxed">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#4E342E] hover:bg-[#3E2723] disabled:bg-[#A1887F] text-[#FFECB3] font-bold text-sm py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Đang xác thực...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={16} />
                  <span>{needsSetup ? 'Lưu & Mở khóa' : 'Mở khóa'}</span>
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
