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
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl self-start">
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
              className={`min-h-[38px] px-3 sm:px-3.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
                rangeMode === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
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
                  className={`relative min-h-[44px] ${
                    isOlderCustomDate ? 'px-2.5' : 'min-w-[44px] px-2'
                  } py-1.5 rounded-xl border flex flex-col items-center justify-center shrink-0 cursor-pointer transition-colors ${
                    isOlderCustomDate
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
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
                  className={`min-h-[44px] min-w-[54px] px-2.5 py-1.5 rounded-xl border text-center shrink-0 transition-colors ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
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
            <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                aria-label={lang === 'ta' ? 'முந்தைய மாதம்' : 'Previous month'}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 active:scale-[0.96] transition-colors"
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
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent active:scale-[0.96] transition-colors"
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
                className="min-h-[38px] px-2.5 rounded-xl border border-[#0D6E52]/30 bg-emerald-50 text-[#0D6E52] text-xs font-semibold hover:bg-emerald-100/70 whitespace-nowrap"
              >
                {lang === 'ta' ? 'இந்த மாதம்' : 'This Month'}
              </button>
            )}
          </div>
        )}

        {/* YEAR MODE: Previous / Next Year + Year Selector */}
        {rangeMode === 'year' && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
              <button
                type="button"
                onClick={() => stepYear(-1)}
                aria-label={lang === 'ta' ? 'முந்தைய ஆண்டு' : 'Previous year'}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 active:scale-[0.96] transition-colors"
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
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent active:scale-[0.96] transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {!isCurrentYearSelected && (
              <button
                type="button"
                onClick={() => setSelectedYear(currentYear)}
                className="min-h-[38px] px-2.5 rounded-xl border border-[#0D6E52]/30 bg-emerald-50 text-[#0D6E52] text-xs font-semibold hover:bg-emerald-100/70 whitespace-nowrap"
              >
                {currentYear}
              </button>
            )}
          </div>
        )}
      </div>

      {/* YEAR MODE: Compact Horizontal Month Quick-Jump Strip */}
      {rangeMode === 'year' && yearlyMonthSummaries.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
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
                className={`min-h-[48px] min-w-[74px] px-2.5 py-1.5 rounded-xl border text-left shrink-0 transition-colors active:scale-[0.98] ${
                  hasEntries
                    ? 'bg-white border-slate-200 hover:border-[#0D6E52]'
                    : 'bg-slate-50/70 border-slate-200/70 text-slate-400 hover:bg-white hover:text-slate-700'
                }`}
              >
                <p className="text-[11px] font-semibold text-slate-600 leading-tight truncate">
                  {m.shortName}
                </p>
                <p
                  className={`text-xs font-bold font-mono tabular-nums leading-tight mt-0.5 ${
                    !hasEntries
                      ? 'text-slate-400'
                      : net >= 0
                        ? 'text-[#0D6E52]'
                        : 'text-rose-700'
                  }`}
                >
                  {hasEntries ? `${net >= 0 ? '+' : '-'}${formatInr(Math.abs(net))}` : '—'}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* 3-Metric Profit Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">{t.totalIncome}</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0D6E52] mt-1">
            +{formatInr(stats.income)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums mt-2">
            {t.cash} {formatInr(stats.cashIn)} · {t.upi} {formatInr(stats.upiIn)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">{t.totalExpense}</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-rose-700 mt-1">
            -{formatInr(stats.expense)}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            {rangeEntries.filter((e) => e.type === 'expense').length}{' '}
            {lang === 'ta' ? 'செலவு பதிவுகள்' : 'expense entries'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">{t.netProfit}</p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              stats.net >= 0 ? 'text-slate-900' : 'text-rose-700'
            }`}
          >
            {stats.net >= 0 ? '+' : '-'}
            {formatInr(Math.abs(stats.net))}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            {stats.count} {lang === 'ta' ? 'மொத்த பதிவுகள்' : 'total entries'}
          </p>
        </div>
      </div>

      {/* Transaction Feed */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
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
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-all ${
                  typeFilter === f.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {visibleEntries.length}
          </span>
        </div>

        {visibleEntries.length === 0 ? (
          <div className="py-12 px-4 text-center">
            <p className="text-sm font-medium text-slate-700">{t.noEntriesYet}</p>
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
                  className="w-full min-h-[64px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 active:bg-slate-100/70 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isExp ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-[#0D6E52]'
                      }`}
                    >
                      {isExp ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : (
                        <ArrowDownLeft className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {lang === 'ta' ? entry.categoryNameTa : entry.categoryNameEn}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {datePrefix}
                        {time} · {entry.paymentMode === 'upi' ? t.upi : t.cash}
                        {itemSummary ? ` · ${itemSummary}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-sm sm:text-base font-bold font-mono tabular-nums ${
                        isExp ? 'text-rose-700' : 'text-[#0D6E52]'
                      }`}
                    >
                      {isExp ? '-' : '+'}
                      {formatInr(entry.amount)}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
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
