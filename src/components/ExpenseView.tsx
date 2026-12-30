import React, { useState, useMemo } from 'react';
import { Banknote, Smartphone, Trash2, Check, Plus, X } from 'lucide-react';
import type { ExpenseCategory, Language, LedgerEntry, PaymentMode } from '../types/shop';
import { formatInr, getText } from '../data/i18n';
import {
  formatDateKeyShort,
  formatEntryDateChip,
  getTodayDateKey,
  isTodayDateKey,
  resolveEntryTimestamp,
  toDateKey,
} from '../utils/entryDate';
import { EntryDatePanel, EntryDateTrigger } from './EntryDatePicker';

interface ExpenseViewProps {
  lang: Language;
  expenseCategories: ExpenseCategory[];
  entries: LedgerEntry[];
  defaultPaymentMode: PaymentMode;
  onAddEntry: (params: {
    type: 'income' | 'expense';
    amount: number;
    paymentMode: PaymentMode;
    categoryId: string;
    categoryNameTa: string;
    categoryNameEn: string;
    note?: string;
    timestamp?: number;
  }) => void;
  onDeleteEntry: (entryId: string) => void;
  onAddExpenseCategory?: (input: { nameTa: string; nameEn: string }) => ExpenseCategory | null;
  quickEntryTrigger?: { mode: 'expense' | 'income'; seq: number } | null;
}

const OTHER_INCOME_CATEGORIES: ExpenseCategory[] = [
  { id: 'inc_bulk_order', nameTa: 'பார்சல் / ஆர்டர் வரவு', nameEn: 'Bulk / Party Order' },
  { id: 'inc_advance', nameTa: 'முன்பணம் / அட்வான்ஸ்', nameEn: 'Advance Received' },
  { id: 'inc_kadan_collect', nameTa: 'பாக்கி வசூல்', nameEn: 'Due Collection' },
  { id: 'inc_misc', nameTa: 'இதர வரவு', nameEn: 'Other Income' },
];

const FALLBACK_EXPENSE_CATEGORY: ExpenseCategory = {
  id: 'exp_other',
  nameTa: 'இதர செலவு',
  nameEn: 'Other Expense',
};

export function ExpenseView({
  lang,
  expenseCategories,
  entries,
  defaultPaymentMode,
  onAddEntry,
  onDeleteEntry,
  onAddExpenseCategory,
  quickEntryTrigger,
}: ExpenseViewProps) {
  const t = getText(lang);
  const [entryType, setEntryType] = useState<'expense' | 'income'>(
    quickEntryTrigger?.mode ?? 'expense'
  );
  const [selectedCatId, setSelectedCatId] = useState<string>(expenseCategories[0]?.id || 'exp_other');
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(defaultPaymentMode);
  const [note, setNote] = useState('');
  const [entryDateKey, setEntryDateKey] = useState<string>(() => getTodayDateKey());
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [addingCatOpen, setAddingCatOpen] = useState(false);
  const [newCatTa, setNewCatTa] = useState('');
  const [newCatEn, setNewCatEn] = useState('');
  const amountInputRef = React.useRef<HTMLInputElement | null>(null);
  const newCatInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!quickEntryTrigger) return;
    setEntryType(quickEntryTrigger.mode);
    setEntryDateKey(getTodayDateKey());
    setDatePickerOpen(false);
    const timer = window.setTimeout(() => {
      amountInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [quickEntryTrigger]);

  React.useEffect(() => {
    if (entryType !== 'expense') {
      setAddingCatOpen(false);
    }
  }, [entryType]);

  React.useEffect(() => {
    if (!addingCatOpen) return;
    const timer = window.setTimeout(() => {
      newCatInputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [addingCatOpen]);

  const activeCategories = entryType === 'expense' ? expenseCategories : OTHER_INCOME_CATEGORIES;

  // Keep selected category valid when switching expense/income or editing categories
  React.useEffect(() => {
    if (activeCategories.length > 0 && !activeCategories.some((c) => c.id === selectedCatId)) {
      setSelectedCatId(activeCategories[0].id);
    }
  }, [activeCategories, selectedCatId]);

  const numericAmount = Number(amount);
  const canSave = Number.isFinite(numericAmount) && numericAmount > 0;
  const canCreateCategory = newCatTa.trim().length > 0 || newCatEn.trim().length > 0;

  const addQuickAmount = (delta: number) => {
    const cur = Number(amount) || 0;
    setAmount(String(cur + delta));
  };

  const handleCreateCategory = () => {
    if (!onAddExpenseCategory || !canCreateCategory) return;
    const created = onAddExpenseCategory({
      nameTa: newCatTa.trim(),
      nameEn: newCatEn.trim(),
    });
    if (created) {
      setSelectedCatId(created.id);
      setNewCatTa('');
      setNewCatEn('');
      setAddingCatOpen(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    const cat =
      activeCategories.find((c) => c.id === selectedCatId) ||
      activeCategories[0] ||
      FALLBACK_EXPENSE_CATEGORY;
    onAddEntry({
      type: entryType,
      amount: Math.round(numericAmount),
      paymentMode,
      categoryId: cat.id,
      categoryNameTa: cat.nameTa,
      categoryNameEn: cat.nameEn,
      note: note.trim(),
      timestamp: resolveEntryTimestamp(entryDateKey),
    });
    setAmount('');
    setNote('');
  };

  const isBackdated = !isTodayDateKey(entryDateKey);

  const recentNonBillEntries = useMemo(() => {
    return entries
      .filter((e) => e.source !== 'bill' && toDateKey(e.timestamp) === entryDateKey)
      .slice(0, 10);
  }, [entries, entryDateKey]);

  return (
    <div className="lg:grid lg:grid-cols-12 lg:gap-6 items-start space-y-5 lg:space-y-0">
      {/* LEFT: QUICK EXPENSE / MISC INCOME FORM */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 surface-card rounded-3xl p-4 sm:p-6 space-y-5"
      >
        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-2xl">
          <button
            type="button"
            onClick={() => setEntryType('expense')}
            className={`min-h-[44px] rounded-xl text-sm font-semibold transition-all cursor-pointer ${
              entryType === 'expense'
                ? 'bg-white text-rose-600 shadow-[0_1px_3px_rgba(15,23,42,0.1)]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.shopExpense}
          </button>
          <button
            type="button"
            onClick={() => setEntryType('income')}
            className={`min-h-[44px] rounded-xl text-sm font-semibold transition-all cursor-pointer ${
              entryType === 'income'
                ? 'bg-white text-[#0D6E52] shadow-[0_1px_3px_rgba(15,23,42,0.1)]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.otherIncome}
          </button>
        </div>

        {/* Hero Amount + Quick Add Pills */}
        <div
          className={`rounded-2xl p-4 space-y-3 transition-colors ${
            entryType === 'expense' ? 'bg-rose-50/60' : 'bg-[#E8F5F0]/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <label
              className={`text-xs font-semibold ${
                entryType === 'expense' ? 'text-rose-700' : 'text-[#0D6E52]'
              }`}
            >
              {t.amountLabel}
            </label>
            <EntryDateTrigger
              dateKey={entryDateKey}
              open={datePickerOpen}
              lang={lang}
              onToggle={() => setDatePickerOpen((v) => !v)}
              onResetToday={() => {
                setEntryDateKey(getTodayDateKey());
                setDatePickerOpen(false);
              }}
            />
          </div>
          <div className="relative">
            <span
              className={`absolute left-3.5 top-1/2 -translate-y-1/2 text-2xl font-bold font-mono ${
                entryType === 'expense' ? 'text-rose-400' : 'text-[#0D6E52]/50'
              }`}
            >
              ₹
            </span>
            <input
              ref={amountInputRef}
              type="number"
              inputMode="decimal"
              min={1}
              max={10000000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full min-h-[60px] pl-10 pr-4 rounded-2xl bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)] font-mono tabular-nums text-3xl font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30"
            />
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[50, 100, 500, 1000].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => addQuickAmount(val)}
                className="min-h-[38px] rounded-full bg-white hover:bg-slate-50 shadow-[0_1px_2px_rgba(15,23,42,0.05)] text-slate-800 font-mono tabular-nums text-xs sm:text-sm font-semibold active:scale-[0.96] transition-all cursor-pointer"
              >
                +₹{val}
              </button>
            ))}
          </div>
        </div>

        <EntryDatePanel
          open={datePickerOpen}
          dateKey={entryDateKey}
          lang={lang}
          onChange={(nextKey) => {
            setEntryDateKey(nextKey);
            setDatePickerOpen(false);
          }}
          onClose={() => setDatePickerOpen(false)}
        />

        {/* Category Tile Grid + Inline Add Category Button */}
        <div className="space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-500 px-0.5">
            {t.selectCategory}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {activeCategories.map((cat) => {
              const selected = selectedCatId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCatId(cat.id)}
                  className={`min-h-[48px] px-3 py-2 rounded-2xl text-left text-xs sm:text-sm transition-all active:scale-[0.97] flex items-center justify-between gap-2 cursor-pointer ${
                    selected
                      ? entryType === 'expense'
                        ? 'bg-rose-600 text-white font-semibold shadow-[0_4px_12px_-4px_rgba(220,38,38,0.4)]'
                        : 'bg-[#0D6E52] text-white font-semibold shadow-[0_4px_12px_-4px_rgba(13,110,82,0.4)]'
                      : 'bg-slate-100/80 text-slate-700 font-medium hover:bg-slate-200/70'
                  }`}
                >
                  <span className="line-clamp-2 leading-snug">
                    {lang === 'ta' ? cat.nameTa : cat.nameEn}
                  </span>
                  {selected && <Check className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}

            {entryType === 'expense' && onAddExpenseCategory && (
              <button
                type="button"
                onClick={() => setAddingCatOpen((v) => !v)}
                className={`min-h-[48px] px-3 py-2 rounded-2xl border border-dashed text-xs sm:text-sm font-semibold transition-all active:scale-[0.97] flex items-center justify-center gap-1.5 cursor-pointer ${
                  addingCatOpen
                    ? 'bg-rose-50 border-rose-400 text-rose-700'
                    : 'bg-white border-slate-300 text-slate-600 hover:border-rose-400 hover:text-rose-700'
                }`}
              >
                {addingCatOpen ? <X className="w-4 h-4 shrink-0" /> : <Plus className="w-4 h-4 shrink-0" />}
                <span>{lang === 'ta' ? 'புதிய வகை' : 'Add'}</span>
              </button>
            )}
          </div>

          {/* Lightweight Inline Add Expense Category Form */}
          {entryType === 'expense' && addingCatOpen && onAddExpenseCategory && (
            <div className="rounded-2xl bg-slate-50 p-3.5 space-y-2.5">
              <p className="text-xs font-semibold text-slate-700">
                {lang === 'ta' ? 'புதிய செலவு வகை சேர்' : 'Add New Expense Category'}
              </p>
              <div className="grid sm:grid-cols-2 gap-2">
                <input
                  ref={lang === 'ta' ? newCatInputRef : undefined}
                  type="text"
                  maxLength={80}
                  value={newCatTa}
                  onChange={(e) => setNewCatTa(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreateCategory();
                    }
                  }}
                  placeholder={lang === 'ta' ? 'தமிழ் பெயர் (எ.கா. தண்ணீர்)' : 'Tamil name (optional)'}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-900/10 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30"
                />
                <input
                  ref={lang === 'en' ? newCatInputRef : undefined}
                  type="text"
                  maxLength={80}
                  value={newCatEn}
                  onChange={(e) => setNewCatEn(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreateCategory();
                    }
                  }}
                  placeholder={lang === 'ta' ? 'English name (விருப்பம்)' : 'English name (e.g. Water Can)'}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-900/10 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAddingCatOpen(false);
                    setNewCatTa('');
                    setNewCatEn('');
                  }}
                  className="min-h-[38px] px-3.5 rounded-xl bg-white border border-slate-900/10 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  disabled={!canCreateCategory}
                  onClick={handleCreateCategory}
                  className="min-h-[38px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'ta' ? 'சேர்' : 'Add'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Payment Mode + Note */}
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-500 mb-1.5 px-0.5">
              {lang === 'ta' ? 'பணம் செலுத்தும் முறை' : 'Payment Mode'}
            </p>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-2xl">
              <button
                type="button"
                onClick={() => setPaymentMode('cash')}
                className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  paymentMode === 'cash'
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600'
                }`}
              >
                <Banknote className="w-4 h-4" />
                <span>{t.cash}</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMode('upi')}
                className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  paymentMode === 'upi'
                    ? 'bg-white text-sky-700 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                <span>{t.upi}</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-slate-500 mb-1.5 px-0.5">
              {t.noteLabel}
            </label>
            <input
              type="text"
              maxLength={120}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.notePlaceholder}
              className="w-full min-h-[50px] px-3.5 rounded-2xl bg-slate-100/80 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={!canSave}
          className={`w-full min-h-[52px] rounded-2xl text-white font-bold text-[15px] active:scale-[0.98] transition-all disabled:opacity-40 cursor-pointer ${
            entryType === 'expense'
              ? 'bg-rose-600 hover:bg-rose-700 shadow-[0_4px_14px_-2px_rgba(220,38,38,0.38)]'
              : 'bg-[#0D6E52] hover:bg-[#09543E] shadow-[0_4px_14px_-2px_rgba(13,110,82,0.38)]'
          }`}
        >
          {entryType === 'expense' ? t.saveExpense : t.saveIncome}
          {isBackdated ? ` (${formatEntryDateChip(entryDateKey, lang)})` : ''}
          {canSave ? ` · ${formatInr(numericAmount)}` : ''}
        </button>
      </form>

      {/* RIGHT: SELECTED DATE'S RECENT EXPENSE / MISC ENTRIES */}
      <div className="lg:col-span-5 surface-card rounded-3xl overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-slate-100">
          <h2 className="text-[15px] font-bold text-slate-900 truncate">
            {isBackdated
              ? `${formatDateKeyShort(entryDateKey, lang)} · ${
                  lang === 'ta' ? 'பதிவுகள்' : 'Entries'
                }`
              : t.todayExpenses}
          </h2>
          {isBackdated && (
            <button
              type="button"
              onClick={() => {
                setEntryDateKey(getTodayDateKey());
                setDatePickerOpen(false);
              }}
              className="text-xs font-semibold text-[#0D6E52] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.today}
            </button>
          )}
        </div>

        {recentNonBillEntries.length === 0 ? (
          <div className="py-12 px-4 text-center">
            <p className="text-sm font-semibold text-slate-600">{t.noEntriesYet}</p>
            <p className="text-xs text-slate-500 mt-1">{t.noEntriesSub}</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentNonBillEntries.map((entry) => {
              const isExp = entry.type === 'expense';
              const time = new Date(entry.timestamp).toLocaleTimeString(
                lang === 'ta' ? 'ta-IN' : 'en-IN',
                { hour: 'numeric', minute: '2-digit' }
              );
              return (
                <div key={entry.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 truncate leading-snug">
                      {lang === 'ta' ? entry.categoryNameTa : entry.categoryNameEn}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5 leading-snug">
                      {time} · {entry.paymentMode === 'upi' ? t.upi : t.cash}
                      {entry.note ? ` · ${entry.note}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-sm font-bold font-mono tabular-nums ${
                        isExp ? 'text-rose-600' : 'text-[#0D6E52]'
                      }`}
                    >
                      {isExp ? '-' : '+'}
                      {formatInr(entry.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      aria-label={t.delete}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
