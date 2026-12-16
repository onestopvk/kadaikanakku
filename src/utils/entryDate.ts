import type { Language } from '../types/shop';

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function toDateKey(ts: number): string {
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getTodayDateKey(now: Date = new Date()): string {
  return toDateKey(now.getTime());
}

export function getYesterdayDateKey(now: Date = new Date()): string {
  const d = new Date(now);
  d.setDate(d.getDate() - 1);
  return toDateKey(d.getTime());
}

export function isValidDateKey(value: string | undefined | null): value is string {
  if (!value) return false;
  const match = DATE_KEY_RE.exec(value.trim());
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function isTodayDateKey(dateKey?: string): boolean {
  if (!dateKey || !isValidDateKey(dateKey)) return true;
  return dateKey === getTodayDateKey();
}

export function isYesterdayDateKey(dateKey?: string): boolean {
  if (!dateKey || !isValidDateKey(dateKey)) return false;
  return dateKey === getYesterdayDateKey();
}

/**
 * Clamp any selected date key so it never exceeds today (backdated / today entries only).
 */
export function clampToPastOrToday(dateKey: string): string {
  const today = getTodayDateKey();
  if (!isValidDateKey(dateKey)) return today;
  return dateKey > today ? today : dateKey;
}

/**
 * Resolve a YYYY-MM-DD local date key into a timestamp (ms).
 * - Today (or empty) -> Date.now()
 * - Past date -> chosen local date preserving current local time-of-day (clamped <= Date.now())
 */
export function resolveEntryTimestamp(dateKey?: string): number {
  const now = new Date();
  if (!dateKey || !isValidDateKey(dateKey) || dateKey === getTodayDateKey(now)) {
    return now.getTime();
  }
  const [, yStr, mStr, dStr] = DATE_KEY_RE.exec(dateKey)!;
  const target = new Date(
    Number(yStr),
    Number(mStr) - 1,
    Number(dStr),
    now.getHours(),
    now.getMinutes(),
    now.getSeconds(),
    now.getMilliseconds()
  );
  const ts = target.getTime();
  return Number.isFinite(ts) ? Math.min(ts, now.getTime()) : now.getTime();
}

export function formatDateKeyShort(dateKey: string, lang: Language): string {
  if (!isValidDateKey(dateKey)) {
    return lang === 'ta' ? 'இன்று' : 'Today';
  }
  const [, yStr, mStr, dStr] = DATE_KEY_RE.exec(dateKey)!;
  const year = Number(yStr);
  const dt = new Date(year, Number(mStr) - 1, Number(dStr));
  const currentYear = new Date().getFullYear();
  return dt.toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    ...(year !== currentYear ? { year: '2-digit' } : {}),
  });
}

export function formatEntryDateChip(dateKey: string, lang: Language): string {
  if (isTodayDateKey(dateKey)) {
    return lang === 'ta' ? 'இன்று' : 'Today';
  }
  if (isYesterdayDateKey(dateKey)) {
    return lang === 'ta' ? 'நேற்று' : 'Yesterday';
  }
  return formatDateKeyShort(dateKey, lang);
}
