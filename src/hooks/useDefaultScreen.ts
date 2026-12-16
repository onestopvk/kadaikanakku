import { useState, useEffect, useCallback } from 'react';
import type { AppTab, SuperAdminSection, UserRole } from '../types/shop';

export type DefaultScreenId = AppTab | SuperAdminSection;

const STORAGE_PREFIX = 'kk_default_screen_v1_';

export const SHOP_ADMIN_SCREENS: AppTab[] = ['billing', 'expense', 'ledger', 'personal', 'shop_admin'];
export const STAFF_SCREENS: AppTab[] = ['billing', 'expense', 'ledger', 'personal', 'profile'];
export const SUPER_ADMIN_SCREENS: SuperAdminSection[] = ['shops', 'staff', 'presets', 'upstash'];

export function getAllowedScreensForRole(role: UserRole): DefaultScreenId[] {
  if (role === 'super_admin') return SUPER_ADMIN_SCREENS;
  if (role === 'shop_admin') return SHOP_ADMIN_SCREENS;
  return STAFF_SCREENS;
}

export function getFallbackScreenForRole(role: UserRole): DefaultScreenId {
  return role === 'super_admin' ? 'shops' : 'billing';
}

export function readSavedDefaultScreen(userId: string, role: UserRole): DefaultScreenId {
  const fallback = getFallbackScreenForRole(role);
  const allowed = getAllowedScreensForRole(role);
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (raw && (allowed as string[]).includes(raw)) {
      return raw as DefaultScreenId;
    }
  } catch {
    // ignore storage read issues
  }
  return fallback;
}

export function writeSavedDefaultScreen(userId: string, screen: DefaultScreenId): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${userId}`, screen);
  } catch {
    // ignore storage write issues
  }
}

export function useDefaultScreen(userId: string | null, role: UserRole | null) {
  const [defaultScreen, setDefaultScreenState] = useState<DefaultScreenId>(() =>
    userId && role ? readSavedDefaultScreen(userId, role) : 'billing'
  );

  useEffect(() => {
    if (!userId || !role) {
      setDefaultScreenState('billing');
      return;
    }
    setDefaultScreenState(readSavedDefaultScreen(userId, role));
  }, [userId, role]);

  const setDefaultScreen = useCallback(
    (next: DefaultScreenId) => {
      if (!userId || !role) return;
      const allowed = getAllowedScreensForRole(role);
      if (!(allowed as string[]).includes(next)) return;
      writeSavedDefaultScreen(userId, next);
      setDefaultScreenState(next);
    },
    [userId, role]
  );

  return {
    defaultScreen,
    setDefaultScreen,
  };
}
