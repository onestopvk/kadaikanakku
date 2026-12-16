import { useState, useEffect, useCallback } from 'react';

const STORAGE_PREFIX = 'kk_simple_mode_v1_';

export function readSavedSimpleMode(userId: string): boolean {
  try {
    return window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`) === '1';
  } catch {
    return false;
  }
}

export function writeSavedSimpleMode(userId: string, enabled: boolean): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${userId}`, enabled ? '1' : '0');
  } catch {
    // ignore storage write issues
  }
}

export function useSimpleMode(userId: string | null) {
  const [simpleMode, setSimpleModeState] = useState<boolean>(() =>
    userId ? readSavedSimpleMode(userId) : false
  );

  useEffect(() => {
    if (!userId) {
      setSimpleModeState(false);
      return;
    }
    setSimpleModeState(readSavedSimpleMode(userId));
  }, [userId]);

  const setSimpleMode = useCallback(
    (enabled: boolean) => {
      if (!userId) return;
      writeSavedSimpleMode(userId, enabled);
      setSimpleModeState(enabled);
    },
    [userId]
  );

  const toggleSimpleMode = useCallback(() => {
    setSimpleMode(!simpleMode);
  }, [setSimpleMode, simpleMode]);

  return {
    simpleMode,
    setSimpleMode,
    toggleSimpleMode,
  };
}
