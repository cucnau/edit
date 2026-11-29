export interface AuthStatusResponse {
  configured: boolean;
  authenticated: boolean;
}

// Giữ token xác thực thuần trong bộ nhớ JS (không ghi vào localStorage/sessionStorage)
let inMemoryAccessToken: string | null = null;
const authExpiredListeners = new Set<() => void>();

export const getAccessToken = (): string | null => inMemoryAccessToken;

export const setAccessToken = (token: string | null): void => {
  inMemoryAccessToken = token && token.trim() ? token.trim() : null;
};

export const clearAccessToken = (): void => {
  inMemoryAccessToken = null;
};

export const getAuthHeaders = (): Record<string, string> => {
  if (!inMemoryAccessToken) return {};
  return { Authorization: `Bearer ${inMemoryAccessToken}` };
};

export const subscribeAuthExpired = (listener: () => void): (() => void) => {
  authExpiredListeners.add(listener);
  return () => {
    authExpiredListeners.delete(listener);
  };
};

export const notifyAuthExpired = (): void => {
  inMemoryAccessToken = null;
  authExpiredListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Bỏ qua lỗi listener
    }
  });
};

export const fetchAuthStatus = async (): Promise<AuthStatusResponse> => {
  const response = await fetch('/api/auth/status', {
    method: 'GET',
    headers: {
      ...getAuthHeaders(),
    },
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error('Không thể kiểm tra trạng thái bảo mật từ máy chủ.');
  }

  const data = (await response.json()) as Partial<AuthStatusResponse>;
  return {
    configured: Boolean(data.configured),
    authenticated: Boolean(data.authenticated),
  };
};

export const loginWithPassword = async (password: string): Promise<string> => {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
    cache: 'no-store',
  });

  const payload = (await response.json().catch(() => ({}))) as {
    token?: string;
    error?: string;
  };

  if (!response.ok || !payload.token) {
    throw new Error(payload.error || 'Mật khẩu không đúng.');
  }

  setAccessToken(payload.token);
  return payload.token;
};

export const setupInitialPassword = async (password: string): Promise<string> => {
  const response = await fetch('/api/auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
    cache: 'no-store',
  });

  const payload = (await response.json().catch(() => ({}))) as {
    token?: string;
    error?: string;
  };

  if (!response.ok || !payload.token) {
    throw new Error(payload.error || 'Không thể thiết lập mật khẩu.');
  }

  setAccessToken(payload.token);
  return payload.token;
};

export const logoutSession = async (): Promise<void> => {
  const headers = getAuthHeaders();
  clearAccessToken();
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers,
      cache: 'no-store',
    });
  } catch {
    // Bỏ qua lỗi mạng khi đăng xuất
  }
};
