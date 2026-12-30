import React from 'react';
import { Sparkles } from 'lucide-react';
import type { Language } from '../types/shop';
import { getText } from '../data/i18n';

interface SimpleModeCardProps {
  lang: Language;
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  onNotify?: (msg: string) => void;
}

export function SimpleModeCard({
  lang,
  enabled,
  onChange,
  onNotify,
}: SimpleModeCardProps) {
  const t = getText(lang);

  const handleToggle = () => {
    const next = !enabled;
    onChange(next);
    if (onNotify) {
      onNotify(next ? t.simpleModeEnabledToast : t.simpleModeDisabledToast);
    }
  };

  return (
    <div
      className={`rounded-3xl p-4 sm:p-5 transition-all ${
        enabled
          ? 'bg-[#E8F5F0]/80 ring-1 ring-[#0D6E52]/30 shadow-[0_1px_3px_rgba(13,110,82,0.08)]'
          : 'surface-card'
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
              enabled
                ? 'bg-[#0D6E52] text-white'
                : 'bg-emerald-50 text-[#0D6E52]'
            }`}
          >
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-900">
              {t.simpleModeTitle}
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              {t.simpleModeDesc}
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={t.simpleModeTitle}
          onClick={handleToggle}
          className={`relative inline-flex h-7 w-12 items-center rounded-full shrink-0 transition-colors focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 ${
            enabled ? 'bg-[#0D6E52]' : 'bg-slate-300'
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
              enabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>
    </div>
  );
}
