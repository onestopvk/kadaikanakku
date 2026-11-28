import { useState, useCallback, useEffect } from 'react';
import type { ShopType, UserAccount } from '../types/shop';
import {
  apiRequest,
  apiUrl,
  emitUpstashError,
  subscribeSessionExpired,
  uiLog,
} from '../utils/api';
import { isPhoneDevice } from '../utils/pinLock';

const PHONE_SESSION_STORAGE_KEY = 'kadai_kanakku_phone_session_v1';

interface StoredPhoneSession {
  token: string;
  user: UserAccount;
  savedAt: number;
}

function readStoredPhoneSession(): StoredPhoneSession | null {
  try {
    const raw = localStorage.getItem(PHONE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPhoneSession>;
    if (
      parsed &&
      typeof parsed.token === 'string' &&
      parsed.token.length > 0 &&
      parsed.user &&
      typeof parsed.user.id === 'string'
    ) {
      return {
        token: parsed.token,
        user: parsed.user as UserAccount,
        savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredPhoneSession(token: string, user: UserAccount): void {
  try {
    const payload: StoredPhoneSession = { token, user, savedAt: Date.now() };
    localStorage.setItem(PHONE_SESSION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

function clearStoredPhoneSession(): void {
  try {
    localStorage.removeItem(PHONE_SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export interface LoginResult {
  ok: boolean;
  needsOtp?: boolean;
  email?: string;
  user?: UserAccount;
  error?: string;
}

export type AuthSource = 'none' | 'restored' | 'password_login';

export function useAuth() {
  const isPhone = isPhoneDevice();
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [authSource, setAuthSource] = useState<AuthSource>('none');
  const [restoring, setRestoring] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const commitSession = useCallback(
    (nextToken: string, nextUser: UserAccount, source: AuthSource) => {
      setToken(nextToken);
      setUser(nextUser);
      setAuthSource(source);
      if (isPhone) {
        writeStoredPhoneSession(nextToken, nextUser);
      }
    },
    [isPhone]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      // 1. On phone/APK, restore saved persistent session immediately (works even offline)
      const savedPhone = isPhone ? readStoredPhoneSession() : null;
      if (savedPhone) {
        if (!active) return;
        uiLog('info', 'auth', 'Restored persistent phone session from local storage', {
          role: savedPhone.user.role,
          shopId: savedPhone.user.shopId,
        });
        setToken(savedPhone.token);
        setUser(savedPhone.user);
        setAuthSource('restored');
        setRestoring(false);

        // Silently refresh user metadata in background without ever auto-logging out on phone
        try {
          const res = await apiRequest<{
            authenticated: boolean;
            token?: string;
            user: UserAccount | null;
          }>('/api/auth/me', { adminToken: savedPhone.token });
          if (active && res.authenticated && res.user) {
            const refreshedToken = res.token || savedPhone.token;
            setToken(refreshedToken);
            setUser(res.user);
            writeStoredPhoneSession(refreshedToken, res.user);
          }
        } catch (err) {
          uiLog('warn', 'auth', 'Background phone session check skipped (keeping session active)', {
            error: err instanceof Error ? err.message : 'Unknown error',
          });
        }
        return;
      }

      // 2. Desktop / Web fallback: restore from HttpOnly cookie
      try {
        const res = await apiRequest<{
          authenticated: boolean;
          token?: string;
          user: UserAccount | null;
        }>('/api/auth/me');
        if (!active) return;
        if (res.authenticated && res.token && res.user) {
          uiLog('info', 'auth', 'Session restored from cookie', {
            role: res.user.role,
            shopId: res.user.shopId,
          });
          setToken(res.token);
          setUser(res.user);
          setAuthSource('restored');
        } else {
          uiLog('info', 'auth', 'No active session to restore');
        }
      } catch (err) {
        uiLog('warn', 'auth', 'Session restore failed', {
          error: err instanceof Error ? err.message : 'Unknown error',
        });
      } finally {
        if (active) setRestoring(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isPhone]);

  useEffect(() => {
    return subscribeSessionExpired((msg) => {
      // Never auto-logout or kick out users on phone devices
      if (isPhone) {
        uiLog('warn', 'auth', 'Ignoring auto-logout on phone device', { error: msg });
        return;
      }
      uiLog('warn', 'auth', 'Active session expired; returning to sign-in', { error: msg });
      setToken(null);
      setUser(null);
      setAuthSource('none');
      setError(msg || 'Session expired. Please sign in again.');
    });
  }, [isPhone]);

  const signupShopAdmin = useCallback(
    async (params: {
      name: string;
      shopName: string;
      shopType: ShopType;
      email: string;
      password: string;
    }): Promise<{ ok: boolean; user?: UserAccount; error?: string }> => {
      setError(null);
      try {
        const res = await apiRequest<{ ok: boolean; user: UserAccount }>('/api/auth/signup', {
          method: 'POST',
          body: params,
        });
        return { ok: true, user: res.user };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Signup failed';
        setError(msg);
        return { ok: false, error: msg };
      }
    },
    []
  );

  const verifyOtp = useCallback(
    async (email: string, otp: string): Promise<{ ok: boolean; user?: UserAccount; error?: string }> => {
      setError(null);
      try {
        const res = await apiRequest<{ ok: boolean; token: string; user: UserAccount }>(
          '/api/auth/verify-otp',
          {
            method: 'POST',
            body: { email, otp, persistent: isPhone },
          }
        );
        commitSession(res.token, res.user, 'password_login');
        return { ok: true, user: res.user };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'OTP verification failed';
        setError(msg);
        return { ok: false, error: msg };
      }
    },
    [isPhone, commitSession]
  );

  const login = useCallback(
    async (email: string, password: string): Promise<LoginResult> => {
      setError(null);
      try {
        const res = await fetch(apiUrl('/api/auth/login'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ email, password, persistent: isPhone }),
        });
        const data = await res.json().catch(() => ({}));
        const upstashErr = res.headers.get('X-Upstash-Error')?.trim();
        if (upstashErr) {
          emitUpstashError(`Upstash error (${upstashErr})`, {
            operation: '/api/auth/login',
            status: res.status,
          });
        }
        if (!res.ok) {
          const msg = typeof data?.error === 'string' ? data.error : 'Login failed';
          uiLog('warn', 'auth', 'Login rejected', {
            status: res.status,
            needsOtp: Boolean(data?.needsOtp),
            error: msg,
          });
          setError(msg);
          return {
            ok: false,
            needsOtp: Boolean(data?.needsOtp),
            email: typeof data?.email === 'string' ? data.email : email,
            error: msg,
          };
        }
        uiLog('info', 'auth', 'Login succeeded', {
          role: data?.user?.role,
          shopId: data?.user?.shopId,
          persistent: isPhone,
        });
        commitSession(data.token, data.user, 'password_login');
        return { ok: true, user: data.user };
      } catch (err) {
        const msg = 'Unable to connect to server';
        uiLog('error', 'auth', 'Login network failure', {
          error: err instanceof Error ? err.message : msg,
        });
        setError(msg);
        return { ok: false, error: msg };
      }
    },
    [isPhone, commitSession]
  );

  const logout = useCallback(async () => {
    const activeToken = token;
    clearStoredPhoneSession();
    setToken(null);
    setUser(null);
    setAuthSource('none');
    try {
      await apiRequest('/api/auth/logout', {
        method: 'POST',
        adminToken: activeToken,
      });
    } catch {
      // Ignore logout network errors
    }
  }, [token]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<{ ok: boolean; error?: string }> => {
      setError(null);
      try {
        await apiRequest('/api/auth/change-password', {
          method: 'POST',
          body: { currentPassword, newPassword },
          adminToken: token,
        });
        setUser((prev) => {
          if (!prev) return prev;
          const updated = { ...prev, mustChangePassword: false };
          if (isPhone && token) {
            writeStoredPhoneSession(token, updated);
          }
          return updated;
        });
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Password change failed';
        setError(msg);
        return { ok: false, error: msg };
      }
    },
    [token, isPhone]
  );

  const requestPasswordReset = useCallback(
    async (email: string): Promise<{ ok: boolean; message?: string; error?: string }> => {
      setError(null);
      try {
        const res = await apiRequest<{ ok: boolean; message?: string }>(
          '/api/auth/forgot-password',
          {
            method: 'POST',
            body: { email },
          }
        );
        return { ok: true, message: res.message };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to submit reset request';
        setError(msg);
        return { ok: false, error: msg };
      }
    },
    []
  );

  const resetPasswordWithOtp = useCallback(
    async (
      email: string,
      otp: string,
      newPassword: string
    ): Promise<{ ok: boolean; user?: UserAccount; error?: string }> => {
      setError(null);
      try {
        const res = await apiRequest<{ ok: boolean; token: string; user: UserAccount }>(
          '/api/auth/reset-password',
          {
            method: 'POST',
            body: { email, otp, newPassword, persistent: isPhone },
          }
        );
        commitSession(res.token, res.user, 'password_login');
        return { ok: true, user: res.user };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Password reset failed';
        setError(msg);
        return { ok: false, error: msg };
      }
    },
    [isPhone, commitSession]
  );

  return {
    token,
    user,
    authSource,
    isPhone,
    restoring,
    role: user?.role ?? null,
    isLoggedIn: Boolean(token && user),
    error,
    clearError: () => setError(null),
    signupShopAdmin,
    verifyOtp,
    login,
    logout,
    changePassword,
    requestPasswordReset,
    resetPasswordWithOtp,
  };
}
