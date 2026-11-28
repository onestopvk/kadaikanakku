import React, { useState, useMemo } from 'react';
import { ChevronRight, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import type { Language, LedgerEntry } from '../types/shop';
import { formatInr, getText } from '../data/i18n';
import { TransactionDetailSheet } from './SheetsAndModals';

interface LedgerViewProps {
  lang: Language;
  entries: LedgerEntry[];
  onRepeatBill: (entry: LedgerEntry) => void;
  onDeleteEntry: (entryId: string) => void;
}

type RangeMode = 'day' | 'week' | 'month';
type TypeFilter = 'all' | 'income' | 'expense';

function toDateKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function LedgerView({
  lang,
  entries,
  onRepeatBill,
  onDeleteEntry,
}: LedgerViewProps) {
  const t = getText(lang);
  const [rangeMode, setRangeMode] = useState<RangeMode>('day');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => toDateKey(Date.now()));
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [selectedEntry, setSelectedEntry] = useState<LedgerEntry | null>(null);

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
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    return entries.filter((e) => e.timestamp >= startOfMonth);
  }, [entries, rangeMode, selectedDateKey]);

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
      {/* Range Selector + Date Scroller */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl self-start">
          {(
            [
              { id: 'day', label: t.today },
              { id: 'week', label: t.week },
              { id: 'month', label: t.month },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setRangeMode(tab.id);
                if (tab.id === 'day') setSelectedDateKey(toDateKey(Date.now()));
              }}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
                rangeMode === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {rangeMode === 'day' && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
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
      </div>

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
              const time = new Date(entry.timestamp).toLocaleTimeString(
                lang === 'ta' ? 'ta-IN' : 'en-IN',
                { hour: 'numeric', minute: '2-digit' }
              );
              const datePrefix =
                rangeMode !== 'day'
                  ? `${new Date(entry.timestamp).toLocaleDateString(
                      lang === 'ta' ? 'ta-IN' : 'en-IN',
                      { day: 'numeric', month: 'short' }
                    )} · `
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
