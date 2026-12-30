import React, { useState, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
} from 'lucide-react';
import type { Language, LedgerEntry } from '../types/shop';
import { formatInr, getText } from '../data/i18n';
import { TransactionDetailSheet } from './SheetsAndModals';
import {
  clampToPastOrToday,
  formatDateKeyShort,
  getTodayDateKey,
  toDateKey,
} from '../utils/entryDate';

interface LedgerViewProps {
  lang: Language;
  entries: LedgerEntry[];
  onRepeatBill?: (entry: LedgerEntry) => void;
  onDeleteEntry: (entryId: string) => void;
}

type RangeMode = 'day' | 'week' | 'month' | 'year';
type TypeFilter = 'all' | 'income' | 'expense';

export function LedgerView({
  lang,
  entries,
  onRepeatBill,
  onDeleteEntry,
}: LedgerViewProps) {
  const t = getText(lang);
  const nowRef = new Date();
  const currentYear = nowRef.getFullYear();
  const currentMonth = nowRef.getMonth();

  const [rangeMode, setRangeMode] = useState<RangeMode>('day');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => toDateKey(Date.now()));
  const [selectedMonthYear, setSelectedMonthYear] = useState<number>(currentYear);
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number>(currentMonth);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [selectedEntry, setSelectedEntry] = useState<LedgerEntry | null>(null);

  // Localized month names (0..11)
  const monthNames = useMemo(() => {
    const locale = lang === 'ta' ? 'ta-IN' : 'en-IN';
    return Array.from({ length: 12 }, (_, idx) => ({
      index: idx,
      short: new Date(2024, idx, 1).toLocaleDateString(locale, { month: 'short' }),
      long: new Date(2024, idx, 1).toLocaleDateString(locale, { month: 'long' }),
    }));
  }, [lang]);

  // Available years for dropdowns (current year down to earliest entry or at least 5 years back)
  const yearOptions = useMemo(() => {
    let minYear = currentYear - 5;
    for (const e of entries) {
      const y = new Date(e.timestamp).getFullYear();
      if (Number.isFinite(y) && y < minYear) minYear = y;
    }
    minYear = Math.min(minYear, selectedMonthYear, selectedYear);
    const list: number[] = [];
    for (let y = currentYear; y >= minYear; y--) {
      list.push(y);
    }
    return list;
  }, [entries, currentYear, selectedMonthYear, selectedYear]);

  // Build 7-day horizontal date selector (today + previous 6 days)
  const last7Days = useMemo(() => {
    const list: Array<{ key: string; dayShort: string; dayNum: number; isToday: boolean }> = [];
    const now = new Date();
    for (let offset = 0; offset < 7; offset++) {
      const d = new Date(now);
      d.setDate(now.getDate() - offset);
      list.push({
        key: toDateKey(d.getTime()),
        dayShort: d.toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { weekday: 'short' }),
        dayNum: d.getDate(),
        isToday: offset === 0,
      });
    }
    return list;
  }, [lang]);

  // Month navigation helpers
  const isCurrentMonthSelected =
    selectedMonthYear === currentYear && selectedMonthIndex === currentMonth;

  const stepMonth = (delta: -1 | 1) => {
    const target = new Date(selectedMonthYear, selectedMonthIndex + delta, 1);
    const nextY = target.getFullYear();
    const nextM = target.getMonth();
    if (nextY > currentYear || (nextY === currentYear && nextM > currentMonth)) {
      return;
    }
    setSelectedMonthYear(nextY);
    setSelectedMonthIndex(nextM);
  };

  const handleSelectMonthYear = (nextY: number) => {
    setSelectedMonthYear(nextY);
    if (nextY === currentYear && selectedMonthIndex > currentMonth) {
      setSelectedMonthIndex(currentMonth);
    }
  };

  // Year navigation helpers
  const isCurrentYearSelected = selectedYear === currentYear;

  const stepYear = (delta: -1 | 1) => {
    const nextY = selectedYear + delta;
    if (nextY > currentYear || nextY < 1970) return;
    setSelectedYear(nextY);
  };

  const rangeEntries = useMemo(() => {
    const now = new Date();
    if (rangeMode === 'day') {
      return entries.filter((e) => toDateKey(e.timestamp) === selectedDateKey);
    }
    if (rangeMode === 'week') {
      const cutoff = new Date(now);
      cutoff.setDate(now.getDate() - 6);
      cutoff.setHours(0, 0, 0, 0);
      return entries.filter((e) => e.timestamp >= cutoff.getTime());
    }
    if (rangeMode === 'month') {
      const start = new Date(selectedMonthYear, selectedMonthIndex, 1).getTime();
      const end = new Date(selectedMonthYear, selectedMonthIndex + 1, 1).getTime();
      return entries.filter((e) => e.timestamp >= start && e.timestamp < end);
    }
    const startOfYear = new Date(selectedYear, 0, 1).getTime();
    const endOfYear = new Date(selectedYear + 1, 0, 1).getTime();
    return entries.filter((e) => e.timestamp >= startOfYear && e.timestamp < endOfYear);
  }, [entries, rangeMode, selectedDateKey, selectedMonthYear, selectedMonthIndex, selectedYear]);

  // Monthly activity summary for Year mode (allows 1-tap drill-down into any month of that year)
  const yearlyMonthSummaries = useMemo(() => {
    if (rangeMode !== 'year') return [];
    const maxMonth = selectedYear === currentYear ? currentMonth : 11;
    const buckets = Array.from({ length: maxMonth + 1 }, (_, idx) => ({
      monthIndex: idx,
      shortName: monthNames[idx]?.short || String(idx + 1),
      income: 0,
      expense: 0,
      count: 0,
    }));
    for (const e of rangeEntries) {
      const m = new Date(e.timestamp).getMonth();
      if (m >= 0 && m < buckets.length) {
        buckets[m].count += 1;
        if (e.type === 'income') buckets[m].income += e.amount;
        else buckets[m].expense += e.amount;
      }
    }
    return buckets.reverse();
  }, [rangeMode, rangeEntries, selectedYear, currentYear, currentMonth, monthNames]);

  const stats = useMemo(() => {
    let income = 0;
    let expense = 0;
    let cashIn = 0;
    let upiIn = 0;
    for (const e of rangeEntries) {
      if (e.type === 'income') {
        income += e.amount;
        if (e.paymentMode === 'upi') upiIn += e.amount;
        else cashIn += e.amount;
      } else {
        expense += e.amount;
      }
    }
    return {
      income,
      expense,
      net: income - expense,
      cashIn,
      upiIn,
      count: rangeEntries.length,
    };
  }, [rangeEntries]);

  const visibleEntries = useMemo(() => {
    if (typeFilter === 'all') return rangeEntries;
    return rangeEntries.filter((e) => e.type === typeFilter);
  }, [rangeEntries, typeFilter]);

  return (
    <div className="space-y-4">
      {/* Range Selector + Contextual Period Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-full sm:w-auto">
          {(
            [
              { id: 'day', label: t.today },
              { id: 'week', label: t.week },
              { id: 'month', label: t.month },
              { id: 'year', label: t.year },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setRangeMode(tab.id);
                if (tab.id === 'day') setSelectedDateKey(toDateKey(Date.now()));
              }}
              className={`flex-1 sm:flex-initial min-h-[38px] px-2.5 sm:px-3.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
                rangeMode === tab.id
                  ? 'bg-white text-slate-900 shadow-[0_1px_3px_rgba(15,23,42,0.1)]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* DAY MODE: Any-date Calendar Jump + Last 7 Days Strip */}
        {rangeMode === 'day' && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(() => {
              const todayKey = getTodayDateKey();
              const isOlderCustomDate = !last7Days.some((d) => d.key === selectedDateKey);
              return (
                <label
                  title={lang === 'ta' ? 'பழைய தேதி பார்' : 'Pick any past date'}
                  className={`relative min-h-[48px] ${
                    isOlderCustomDate ? 'px-3' : 'min-w-[46px] px-2'
                  } py-1.5 rounded-2xl flex flex-col items-center justify-center shrink-0 cursor-pointer transition-all ${
                    isOlderCustomDate
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'surface-card text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Calendar className="w-4 h-4 shrink-0" />
                  {isOlderCustomDate && (
                    <span className="text-[10px] font-semibold leading-tight mt-0.5 whitespace-nowrap">
                      {formatDateKeyShort(selectedDateKey, lang)}
                    </span>
                  )}
                  <input
                    type="date"
                    max={todayKey}
                    value={selectedDateKey}
                    onChange={(e) => {
                      if (e.target.value) {
                        setSelectedDateKey(clampToPastOrToday(e.target.value));
                      }
                    }}
                    onClick={(e) => {
                      try {
                        (
                          e.currentTarget as HTMLInputElement & { showPicker?: () => void }
                        ).showPicker?.();
                      } catch {
                        // Native picker fallback
                      }
                    }}
                    aria-label={lang === 'ta' ? 'பழைய தேதி பார்' : 'Pick any past date'}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </label>
              );
            })()}
            {last7Days.map((d) => {
              const active = selectedDateKey === d.key;
              return (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setSelectedDateKey(d.key)}
                  className={`min-h-[48px] min-w-[54px] px-2.5 py-1.5 rounded-2xl text-center shrink-0 transition-all cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'surface-card text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <p className={`text-[10px] leading-tight ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                    {d.isToday ? (lang === 'ta' ? 'இன்று' : 'Today') : d.dayShort}
                  </p>
                  <p className="text-sm font-bold font-mono tabular-nums leading-tight mt-0.5">
                    {d.dayNum}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {/* MONTH MODE: Previous / Next Month + Month & Year Selectors */}
        {rangeMode === 'month' && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="inline-flex items-center gap-1 surface-card rounded-2xl p-1">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                aria-label={lang === 'ta' ? 'முந்தைய மாதம்' : 'Previous month'}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 active:scale-[0.96] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <select
                aria-label={t.month}
                value={selectedMonthIndex}
                onChange={(e) => setSelectedMonthIndex(Number(e.target.value))}
                className="min-h-[36px] px-2 rounded-lg bg-transparent text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:bg-slate-50 cursor-pointer"
              >
                {monthNames.map((m) => {
                  const isFuture = selectedMonthYear === currentYear && m.index > currentMonth;
                  return (
                    <option key={m.index} value={m.index} disabled={isFuture}>
                      {m.long}
                    </option>
                  );
                })}
              </select>

              <select
                aria-label={t.year}
                value={selectedMonthYear}
                onChange={(e) => handleSelectMonthYear(Number(e.target.value))}
                className="min-h-[36px] px-2 rounded-lg bg-transparent text-xs sm:text-sm font-mono font-semibold text-slate-900 focus:outline-none focus:bg-slate-50 cursor-pointer"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={isCurrentMonthSelected}
                onClick={() => stepMonth(1)}
                aria-label={lang === 'ta' ? 'அடுத்த மாதம்' : 'Next month'}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent active:scale-[0.96] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {!isCurrentMonthSelected && (
              <button
                type="button"
                onClick={() => {
                  setSelectedMonthYear(currentYear);
                  setSelectedMonthIndex(currentMonth);
                }}
                className="min-h-[38px] px-3 rounded-xl bg-[#E8F5F0] text-[#0D6E52] text-xs font-semibold hover:bg-[#D7EEE5] whitespace-nowrap cursor-pointer"
              >
                {lang === 'ta' ? 'இந்த மாதம்' : 'This Month'}
              </button>
            )}
          </div>
        )}

        {/* YEAR MODE: Previous / Next Year + Year Selector */}
        {rangeMode === 'year' && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="inline-flex items-center gap-1 surface-card rounded-2xl p-1">
              <button
                type="button"
                onClick={() => stepYear(-1)}
                aria-label={lang === 'ta' ? 'முந்தைய ஆண்டு' : 'Previous year'}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 active:scale-[0.96] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <select
                aria-label={t.year}
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="min-h-[36px] px-3 rounded-lg bg-transparent text-sm font-mono font-bold text-slate-900 focus:outline-none focus:bg-slate-50 cursor-pointer"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={isCurrentYearSelected}
                onClick={() => stepYear(1)}
                aria-label={lang === 'ta' ? 'அடுத்த ஆண்டு' : 'Next year'}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent active:scale-[0.96] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {!isCurrentYearSelected && (
              <button
                type="button"
                onClick={() => setSelectedYear(currentYear)}
                className="min-h-[38px] px-3 rounded-xl bg-[#E8F5F0] text-[#0D6E52] text-xs font-semibold hover:bg-[#D7EEE5] whitespace-nowrap cursor-pointer"
              >
                {currentYear}
              </button>
            )}
          </div>
        )}
      </div>

      {/* YEAR MODE: Compact Horizontal Month Quick-Jump Strip */}
      {rangeMode === 'year' && yearlyMonthSummaries.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {yearlyMonthSummaries.map((m) => {
            const net = m.income - m.expense;
            const hasEntries = m.count > 0;
            return (
              <button
                key={m.monthIndex}
                type="button"
                onClick={() => {
                  setSelectedMonthYear(selectedYear);
                  setSelectedMonthIndex(m.monthIndex);
                  setRangeMode('month');
                }}
                className={`min-h-[52px] min-w-[78px] px-3 py-2 rounded-2xl text-left shrink-0 transition-all active:scale-[0.97] cursor-pointer ${
                  hasEntries
                    ? 'surface-card hover:ring-1 hover:ring-[#0D6E52]/30'
                    : 'bg-slate-200/50 text-slate-400 hover:bg-white hover:text-slate-700'
                }`}
              >
                <p className="text-[11px] font-semibold text-slate-500 leading-tight truncate">
                  {m.shortName}
                </p>
                <p
                  className={`text-xs font-bold font-mono tabular-nums leading-tight mt-1 ${
                    !hasEntries
                      ? 'text-slate-400'
                      : net >= 0
                        ? 'text-[#0D6E52]'
                        : 'text-rose-600'
                  }`}
                >
                  {hasEntries ? `${net >= 0 ? '+' : '-'}${formatInr(Math.abs(net))}` : '—'}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Hero Profit Summary Card */}
      <div
        className={`rounded-3xl p-5 sm:p-6 text-white shadow-[0_12px_28px_-10px_rgba(13,110,82,0.45)] ${
          stats.net >= 0
            ? 'bg-gradient-to-br from-[#0D6E52] via-[#0B6148] to-[#074432]'
            : 'bg-gradient-to-br from-rose-700 via-rose-800 to-rose-900 shadow-[0_12px_28px_-10px_rgba(190,18,60,0.42)]'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-white/75 tracking-wide uppercase">
              {t.netProfit}
            </p>
            <p className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums tracking-tight mt-1 leading-none">
              {stats.net >= 0 ? '+' : '-'}
              {formatInr(Math.abs(stats.net))}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-xs text-[11px] font-semibold font-mono tabular-nums whitespace-nowrap">
            {stats.count} {lang === 'ta' ? 'பதிவுகள்' : 'entries'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 mt-5 pt-4 border-t border-white/15">
          <div className="rounded-2xl bg-white/10 px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-white/80">
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <p className="text-[11px] font-medium">{t.totalIncome}</p>
            </div>
            <p className="text-lg sm:text-xl font-bold font-mono tabular-nums mt-1 leading-none">
              +{formatInr(stats.income)}
            </p>
            <p className="text-[11px] text-white/70 font-mono tabular-nums mt-1.5 truncate">
              {t.cash} {formatInr(stats.cashIn)} · {t.upi} {formatInr(stats.upiIn)}
            </p>
          </div>

          <div className="rounded-2xl bg-white/10 px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-white/80">
              <ArrowUpRight className="w-3.5 h-3.5" />
              <p className="text-[11px] font-medium">{t.totalExpense}</p>
            </div>
            <p className="text-lg sm:text-xl font-bold font-mono tabular-nums mt-1 leading-none">
              -{formatInr(stats.expense)}
            </p>
            <p className="text-[11px] text-white/70 mt-1.5 truncate">
              {rangeEntries.filter((e) => e.type === 'expense').length}{' '}
              {lang === 'ta' ? 'செலவுகள்' : 'expenses'}
            </p>
          </div>
        </div>
      </div>

      {/* Transaction Feed */}
      <div className="surface-card rounded-3xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'all', label: t.all },
                { id: 'income', label: t.income },
                { id: 'expense', label: t.expense },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTypeFilter(f.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  typeFilter === f.id
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[11px] text-slate-600 font-semibold font-mono tabular-nums">
            {visibleEntries.length}
          </span>
        </div>

        {visibleEntries.length === 0 ? (
          <div className="py-14 px-4 text-center">
            <p className="text-sm font-semibold text-slate-700">{t.noEntriesYet}</p>
            <p className="text-xs text-slate-500 mt-1">{t.noEntriesSub}</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleEntries.map((entry) => {
              const isExp = entry.type === 'expense';
              const entryDate = new Date(entry.timestamp);
              const time = entryDate.toLocaleTimeString(lang === 'ta' ? 'ta-IN' : 'en-IN', {
                hour: 'numeric',
                minute: '2-digit',
              });
              const datePrefix =
                rangeMode !== 'day'
                  ? `${entryDate.toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', {
                      day: 'numeric',
                      month: 'short',
                      ...(entryDate.getFullYear() !== currentYear ? { year: '2-digit' } : {}),
                    })} · `
                  : '';

              const itemSummary =
                entry.items && entry.items.length > 0
                  ? entry.items
                      .slice(0, 3)
                      .map((li) => `${li.qty}× ${lang === 'ta' ? li.nameTa : li.nameEn}`)
                      .join(', ')
                  : entry.note;

              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedEntry(entry)}
                  className="w-full min-h-[68px] px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/90 active:bg-slate-100/80 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                        isExp ? 'bg-rose-50 text-rose-600' : 'bg-[#E8F5F0] text-[#0D6E52]'
                      }`}
                    >
                      {isExp ? (
                        <ArrowUpRight className="w-[18px] h-[18px]" />
                      ) : (
                        <ArrowDownLeft className="w-[18px] h-[18px]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold text-slate-900 truncate leading-snug">
                        {lang === 'ta' ? entry.categoryNameTa : entry.categoryNameEn}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5 leading-snug">
                        {datePrefix}
                        {time} · {entry.paymentMode === 'upi' ? t.upi : t.cash}
                        {itemSummary ? ` · ${itemSummary}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[15px] font-bold font-mono tabular-nums ${
                        isExp ? 'text-rose-600' : 'text-[#0D6E52]'
                      }`}
                    >
                      {isExp ? '-' : '+'}
                      {formatInr(entry.amount)}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-300" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <TransactionDetailSheet
        entry={selectedEntry}
        lang={lang}
        onRepeat={onRepeatBill}
        onDelete={onDeleteEntry}
        onClose={() => setSelectedEntry(null)}
      />
    </div>
  );
}
