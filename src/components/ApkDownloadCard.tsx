import React, { useEffect, useState, useCallback } from 'react';
import { Smartphone, Download, RefreshCw } from 'lucide-react';
import type { Language } from '../types/shop';
import { getText } from '../data/i18n';
import { isNativeCapacitorApp } from '../utils/api';

interface ApkInfo {
  available: boolean;
  filename?: string;
  sizeBytes?: number;
  updatedAt?: number;
  downloadUrl?: string;
}

interface ApkDownloadCardProps {
  lang: Language;
  compact?: boolean;
}

function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ApkDownloadCard({ lang, compact = false }: ApkDownloadCardProps) {
  const isNative = isNativeCapacitorApp();
  const [loading, setLoading] = useState(!isNative);
  const [apkInfo, setApkInfo] = useState<ApkInfo>({ available: false });

  const loadApkInfo = useCallback(async () => {
    if (isNative) return;
    setLoading(true);
    try {
      const res = await fetch('/api/apk/info', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as ApkInfo;
        if (data?.available && data.downloadUrl) {
          setApkInfo(data);
          setLoading(false);
          return;
        }
      }
    } catch {
      // ignore and fall back to static manifest
    }

    try {
      const fallbackRes = await fetch('/apk/manifest.json', { cache: 'no-store' });
      if (fallbackRes.ok) {
        const data = (await fallbackRes.json()) as ApkInfo;
        if (data?.available && data.downloadUrl) {
          setApkInfo(data);
          setLoading(false);
          return;
        }
      }
    } catch {
      // no static manifest available
    }

    setApkInfo({ available: false });
    setLoading(false);
  }, [isNative]);

  useEffect(() => {
    void loadApkInfo();
  }, [loadApkInfo]);

  if (isNative) return null;

  const t = getText(lang);
  const sizeLabel = formatFileSize(apkInfo.sizeBytes);
  const metaText = apkInfo.available
    ? [apkInfo.filename, sizeLabel].filter(Boolean).join(' · ')
    : loading
    ? '...'
    : t.apkNotUploadedHint;

  if (compact) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#0D6E52] flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">{t.downloadApkTitle}</p>
            <p className="text-[11px] text-slate-500 truncate">{metaText}</p>
          </div>
        </div>

        {apkInfo.available && apkInfo.downloadUrl ? (
          <a
            href={apkInfo.downloadUrl}
            download={apkInfo.filename || 'kadai-kanakku.apk'}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98] transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.downloadApkBtn}</span>
          </a>
        ) : (
          <span className="min-h-[36px] px-3 rounded-xl bg-slate-100 text-slate-500 text-xs font-semibold inline-flex items-center whitespace-nowrap shrink-0">
            {loading ? '...' : t.apkUnavailableShort}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3.5">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <Smartphone className="w-4 h-4 text-[#0D6E52] shrink-0 mt-1" />
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-900">{t.downloadApkTitle}</h3>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{t.downloadApkDesc}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadApkInfo()}
          aria-label="Check APK status"
          className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 flex items-center justify-center shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {apkInfo.available && apkInfo.downloadUrl ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-800 truncate">{apkInfo.filename}</p>
            {sizeLabel && (
              <p className="text-[11px] font-mono text-slate-500 mt-0.5">{sizeLabel}</p>
            )}
          </div>
          <a
            href={apkInfo.downloadUrl}
            download={apkInfo.filename || 'kadai-kanakku.apk'}
            className="min-h-[44px] px-4 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 active:scale-[0.98] transition-all"
          >
            <Download className="w-4 h-4" />
            <span>{t.downloadApkBtn}</span>
          </a>
        </div>
      ) : (
        <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
          {t.apkNotUploadedHint}
        </p>
      )}
    </div>
  );
}
