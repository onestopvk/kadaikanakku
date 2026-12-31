import React from 'react';
import { AlertTriangle, Database, RefreshCw, WifiOff, X } from 'lucide-react';
import type { Language } from '../types/shop';

export type DbHealthStatus =
  | 'checking'
  | 'ok'
  | 'server_unreachable'
  | 'not_configured'
  | 'down';

interface DbHealthAlertBannerProps {
  status: DbHealthStatus;
  detail: string | null;
  checking: boolean;
  lang: Language;
  showTechnicalDetails?: boolean;
  onRetry: () => void;
  onDismiss: () => void;
}

export function DbHealthAlertBanner({
  status,
  detail,
  checking,
  lang,
  showTechnicalDetails = false,
  onRetry,
  onDismiss,
}: DbHealthAlertBannerProps) {
  if (status === 'checking' || status === 'ok') {
    return null;
  }

  const isNotConfigured = status === 'not_configured';
  const isServerUnreachable = status === 'server_unreachable';

  // Hide server configuration notices from non-Super-Admin users
  if (isNotConfigured && !showTechnicalDetails) {
    return null;
  }

  const title = showTechnicalDetails
    ? isServerUnreachable
      ? lang === 'ta'
        ? 'சர்வர் இணைப்பு சிக்கல் — Backend அணுக முடியவில்லை'
        : 'Server Connection Problem — Backend Unreachable'
      : isNotConfigured
      ? lang === 'ta'
        ? 'தரவுத்தளம் (Upstash) அமைக்கப்படவில்லை'
        : 'Database (Upstash) Not Configured'
      : lang === 'ta'
      ? 'தரவுத்தள சிக்கல் — Upstash இணைப்பு தோல்வி'
      : 'Database Problem — Upstash Unavailable'
    : isServerUnreachable
    ? lang === 'ta'
      ? 'இணைய / சர்வர் இணைப்பு சிக்கல்'
      : "Can't reach the server"
    : lang === 'ta'
    ? 'மேக சேமிப்பு தற்காலிகமாக நிறுத்தப்பட்டுள்ளது'
    : 'Cloud sync temporarily unavailable';

  const description = showTechnicalDetails
    ? isServerUnreachable
      ? lang === 'ta'
        ? 'ஆப் சர்வருடன் இணைய முடியவில்லை. இணைய இணைப்பு, VITE_API_URL மற்றும் சர்வர் CORS அமைப்பை சரிபார்க்கவும்.'
        : 'Unable to connect to the backend server. Check your internet connection, VITE_API_URL, and server CORS settings.'
      : isNotConfigured
      ? lang === 'ta'
        ? 'மேக தரவுத்தள இணைப்பு (Upstash) சரியாக உள்ளமைக்கப்படவில்லை. சர்வர் அமைப்புகளை (UPSTASH_VECTOR_REST_URL / TOKEN) சரிபார்க்கவும்.'
        : 'Upstash cloud database is not configured properly. Check UPSTASH_VECTOR_REST_URL and UPSTASH_VECTOR_REST_TOKEN on the server.'
      : lang === 'ta'
      ? 'தரவுத்தளத்தை அணுக முடியவில்லை. உள்நுழைவு மற்றும் மேக தரவு சேமிப்பு பாதிக்கப்படலாம்.'
      : 'Unable to reach the Upstash database. Sign-in and cloud data sync may fail until the connection recovers.'
    : isServerUnreachable
    ? lang === 'ta'
      ? 'உங்கள் இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.'
      : 'Please check your internet connection and try again.'
    : lang === 'ta'
    ? 'தரவு உங்கள் சாதனத்தில் பாதுகாப்பாக உள்ளது. சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும்.'
    : 'Your data is safe on this device. Please try again in a moment.';

  const retryLabel = lang === 'ta' ? 'மீண்டும் சரிபார்' : 'Retry';
  const dismissLabel = lang === 'ta' ? 'மூடு' : 'Dismiss alert';

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`w-full border-b ${
        isNotConfigured
          ? 'bg-amber-50 border-amber-300 text-amber-950'
          : 'bg-rose-900 border-rose-700 text-white'
      }`}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          {isServerUnreachable ? (
            <WifiOff className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
          ) : isNotConfigured ? (
            <Database className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs sm:text-sm font-bold leading-snug">{title}</p>
            <p
              className={`text-xs leading-snug ${
                isNotConfigured ? 'text-amber-900/90' : 'text-rose-100'
              }`}
            >
              {description}
            </p>
            {showTechnicalDetails && detail && (
              <p
                className={`text-[11px] font-mono break-words leading-snug pt-0.5 ${
                  isNotConfigured ? 'text-amber-800' : 'text-rose-200'
                }`}
              >
                {detail}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={onRetry}
            disabled={checking}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-60 ${
              isNotConfigured
                ? 'bg-amber-900 hover:bg-amber-800 text-white'
                : 'bg-white/15 hover:bg-white/25 text-white border border-white/25'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>{retryLabel}</span>
          </button>

          <button
            type="button"
            onClick={onDismiss}
            aria-label={dismissLabel}
            title={dismissLabel}
            className={`min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center transition-colors ${
              isNotConfigured
                ? 'text-amber-800 hover:bg-amber-200/70'
                : 'text-rose-200 hover:bg-white/15 hover:text-white'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
