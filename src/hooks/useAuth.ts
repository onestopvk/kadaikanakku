import { useState, useCallback, useEffect } from 'react';
import type { ShopType, UserAccount } from '../types/shop';
import {
  apiRequest,
  apiUrl,
  emitUpstashError,
  subscribeSessionExpired,
  uiLog,
} from '../utils/api';

export interface LoginResult {
  ok: boolean;
  needsOtp?: boolean;
  email?: string;
  user?: UserAccount;
  error?: string;
}

export function useAuth() {
  // Keep session token strictly in React memory (persisted across refresh via server HttpOnly cookie)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [restoring, setRestoring] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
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
  }, []);

  useEffect(() => {
    return subscribeSessionExpired((msg) => {
      uiLog('warn', 'auth', 'Active session expired; returning to sign-in', { error: msg });
      setToken(null);
      setUser(null);
      setError(msg || 'Session expired. Please sign in again.');
    });
  }, []);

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
            body: { email, otp },
          }
        );
        setToken(res.token);
        setUser(res.user);
        return { ok: true, user: res.user };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'OTP verification failed';
        setError(msg);
        return { ok: false, error: msg };
      }
    },
    []
  );

  const login = useCallback(async (email: string, password: string): Promise<LoginResult> => {
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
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
      });
      setToken(data.token);
      setUser(data.user);
      return { ok: true, user: data.user };
    } catch (err) {
      const msg = 'Unable to connect to server';
      uiLog('error', 'auth', 'Login network failure', {
        error: err instanceof Error ? err.message : msg,
      });
      setError(msg);
      return { ok: false, error: msg };
    }
  }, []);

  const logout = useCallback(async () => {
    const activeToken = token;
    setToken(null);
    setUser(null);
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
        setUser((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Password change failed';
        setError(msg);
        return { ok: false, error: msg };
      }
    },
    [token]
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
            body: { email, otp, newPassword },
          }
        );
        setToken(res.token);
        setUser(res.user);
        return { ok: true, user: res.user };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Password reset failed';
        setError(msg);
        return { ok: false, error: msg };
      }
    },
    []
  );

  return {
    token,
    user,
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
