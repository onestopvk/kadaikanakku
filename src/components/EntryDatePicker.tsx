import React from 'react';
import { Calendar, X } from 'lucide-react';
import type { Language } from '../types/shop';
import {
  clampToPastOrToday,
  formatEntryDateChip,
  getTodayDateKey,
  getYesterdayDateKey,
  isTodayDateKey,
  isYesterdayDateKey,
} from '../utils/entryDate';

interface EntryDateTriggerProps {
  dateKey: string;
  open: boolean;
  lang: Language;
  onToggle: () => void;
  onResetToday: () => void;
  variant?: 'light' | 'dark';
  compactIconWhenToday?: boolean;
}

export function EntryDateTrigger({
  dateKey,
  open,
  lang,
  onToggle,
  onResetToday,
  variant = 'light',
  compactIconWhenToday = false,
}: EntryDateTriggerProps) {
  const isToday = isTodayDateKey(dateKey);
  const label = formatEntryDateChip(dateKey, lang);
  const ariaLabel = lang === 'ta' ? 'பழைய தேதி தேர்வு' : 'Pick entry date';

  if (variant === 'dark') {
    return (
      <div className="inline-flex items-center shrink-0">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-label={ariaLabel}
          title={ariaLabel}
          className={`min-h-[32px] px-2 rounded-lg text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
            !isToday
              ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50 font-semibold'
              : open
                ? 'bg-slate-700 text-white'
                : 'bg-slate-800 text-slate-300 hover:text-white'
          }`}
        >
          <Calendar className="w-3.5 h-3.5 shrink-0" />
          {(!isToday || !compactIconWhenToday) && <span>{label}</span>}
        </button>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-0.5 shrink-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={ariaLabel}
        title={ariaLabel}
        className={`min-h-[28px] px-2 py-1 rounded-lg text-xs flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
          !isToday
            ? 'bg-amber-50 border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100/80'
            : open
              ? 'bg-slate-100 text-slate-900 font-semibold'
              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100 font-medium'
        }`}
      >
        <Calendar className={`w-3.5 h-3.5 shrink-0 ${!isToday ? 'text-amber-700' : ''}`} />
        <span>{label}</span>
      </button>
      {!isToday && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onResetToday();
          }}
          aria-label={lang === 'ta' ? 'இன்றுக்கு மாற்று' : 'Reset to today'}
          title={lang === 'ta' ? 'இன்று' : 'Today'}
          className="min-h-[28px] min-w-[26px] flex items-center justify-center rounded-lg text-amber-700 hover:bg-amber-100 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

interface EntryDatePanelProps {
  open: boolean;
  dateKey: string;
  lang: Language;
  onChange: (nextDateKey: string) => void;
  onClose: () => void;
  variant?: 'light' | 'dark';
}

export function EntryDatePanel({
  open,
  dateKey,
  lang,
  onChange,
  onClose,
  variant = 'light',
}: EntryDatePanelProps) {
  if (!open) return null;

  const todayKey = getTodayDateKey();
  const yesterdayKey = getYesterdayDateKey();
  const isToday = isTodayDateKey(dateKey);
  const isYesterday = isYesterdayDateKey(dateKey);

  const handleNativeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (!val) return;
    onChange(clampToPastOrToday(val));
  };

  const openPickerOnClick = (e: React.MouseEvent<HTMLInputElement>) => {
    try {
      (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
    } catch {
      // Fallback to native focus/click handling
    }
  };

  if (variant === 'dark') {
    return (
      <div className="mb-2.5 p-2 rounded-xl bg-slate-800/95 border border-slate-700 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange(todayKey)}
          className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
            isToday
              ? 'bg-[#0D6E52] text-white'
              : 'bg-slate-900/80 text-slate-300 hover:text-white border border-slate-700'
          }`}
        >
          {lang === 'ta' ? 'இன்று' : 'Today'}
        </button>
        <button
          type="button"
          onClick={() => onChange(yesterdayKey)}
          className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
            isYesterday
              ? 'bg-amber-500 text-slate-950'
              : 'bg-slate-900/80 text-slate-300 hover:text-white border border-slate-700'
          }`}
        >
          {lang === 'ta' ? 'நேற்று' : 'Yesterday'}
        </button>
        <input
          type="date"
          max={todayKey}
          value={dateKey}
          onChange={handleNativeChange}
          onClick={openPickerOnClick}
          aria-label={lang === 'ta' ? 'பழைய தேதி' : 'Past date'}
          className="flex-1 min-w-[130px] min-h-[34px] px-2.5 rounded-lg bg-slate-900 border border-slate-600 text-xs font-mono text-white [color-scheme:dark] focus:outline-none focus:border-amber-400"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label={lang === 'ta' ? 'மூடு' : 'Close'}
          className="min-h-[34px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-700"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => onChange(todayKey)}
        className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
          isToday
            ? 'bg-slate-900 text-white'
            : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
        }`}
      >
        {lang === 'ta' ? 'இன்று' : 'Today'}
      </button>
      <button
        type="button"
        onClick={() => onChange(yesterdayKey)}
        className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
          isYesterday
            ? 'bg-amber-600 text-white'
            : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
        }`}
      >
        {lang === 'ta' ? 'நேற்று' : 'Yesterday'}
      </button>
      <input
        type="date"
        max={todayKey}
        value={dateKey}
        onChange={handleNativeChange}
        onClick={openPickerOnClick}
        aria-label={lang === 'ta' ? 'பழைய தேதி' : 'Past date'}
        className="flex-1 min-w-[136px] min-h-[36px] px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
      />
      <button
        type="button"
        onClick={onClose}
        aria-label={lang === 'ta' ? 'மூடு' : 'Close'}
        className="min-h-[36px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
