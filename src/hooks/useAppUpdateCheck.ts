import { useCallback, useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { apiUrl, getApiBase, isAndroidNativeApp } from '../utils/api';

const DISMISSED_UPDATE_KEY = 'kk_dismissed_update_version_v1';

interface ApkInfoResponse {
  available: boolean;
  filename?: string;
  version?: string;
  sizeBytes?: number;
  updatedAt?: number;
  downloadUrl?: string;
}

export interface AvailableAppUpdate {
  currentVersion: string;
  latestVersion: string;
  filename: string;
  sizeBytes?: number;
  downloadUrl: string;
}

function parseVersionParts(raw?: string): number[] | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^v/i, '');
  const match = cleaned.match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
  if (!match) return null;
  return [
    Number(match[1] || 0),
    Number(match[2] || 0),
    Number(match[3] || 0),
  ];
}

function extractVersionFromFilename(filename?: string): string | undefined {
  if (!filename) return undefined;
  const match = filename.match(/v?(\d+\.\d+(?:\.\d+)?)/i);
  return match ? match[1] : undefined;
}

export function isNewerVersion(latest?: string, current?: string): boolean {
  const a = parseVersionParts(latest);
  const b = parseVersionParts(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

function readDismissedVersion(): string | null {
  try {
    return localStorage.getItem(DISMISSED_UPDATE_KEY);
  } catch {
    return null;
  }
}

function saveDismissedVersion(version: string): void {
  try {
    localStorage.setItem(DISMISSED_UPDATE_KEY, version);
  } catch {
    // ignore storage errors
  }
}

export function useAppUpdateCheck() {
  const [update, setUpdate] = useState<AvailableAppUpdate | null>(null);

  const checkForUpdate = useCallback(async (ignoreDismissed = false) => {
    if (!isAndroidNativeApp() || !getApiBase()) return;

    try {
      const info = await CapApp.getInfo();
      const currentVersion = info?.version?.trim();
      if (!currentVersion) return;

      const res = await fetch(apiUrl('/api/apk/info'), { cache: 'no-store' });
      if (!res.ok) return;

      const data = (await res.json()) as ApkInfoResponse;
      if (!data?.available || !data.downloadUrl) return;

      const latestVersion =
        data.version?.trim() || extractVersionFromFilename(data.filename);
      if (!latestVersion || !isNewerVersion(latestVersion, currentVersion)) return;

      if (!ignoreDismissed && readDismissedVersion() === latestVersion) {
        return;
      }

      const resolvedUrl = data.downloadUrl.startsWith('http')
        ? data.downloadUrl
        : apiUrl(data.downloadUrl);

      setUpdate({
        currentVersion,
        latestVersion,
        filename: data.filename || `kadai-kanakku-v${latestVersion}.apk`,
        sizeBytes: data.sizeBytes,
        downloadUrl: resolvedUrl,
      });
    } catch {
      // Silently ignore offline / network errors on startup
    }
  }, []);

  useEffect(() => {
    void checkForUpdate(false);
  }, [checkForUpdate]);

  const dismissUpdate = useCallback(() => {
    if (update) {
      saveDismissedVersion(update.latestVersion);
    }
    setUpdate(null);
  }, [update]);

  return {
    availableUpdate: update,
    dismissUpdate,
    checkForUpdate,
  };
}
