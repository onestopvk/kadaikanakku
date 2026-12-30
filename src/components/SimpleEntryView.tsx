import React, { useState, useMemo } from 'react';
import {
  Banknote,
  Smartphone,
  Trash2,
  Check,
  Plus,
  X,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react';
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

interface SimpleEntryViewProps {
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

const FALLBACK_EXPENSE_CATEGORY: ExpenseCategory = {
  id: 'exp_other',
  nameTa: 'இதர செலவு',
  nameEn: 'Other Expense',
};

export function SimpleEntryView({
  lang,
  expenseCategories,
  entries,
  defaultPaymentMode,
  onAddEntry,
  onDeleteEntry,
  onAddExpenseCategory,
  quickEntryTrigger,
}: SimpleEntryViewProps) {
  const t = getText(lang);
  const [entryType, setEntryType] = useState<'income' | 'expense'>(
    quickEntryTrigger?.mode ?? 'income'
  );
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(defaultPaymentMode);
  const [selectedCatId, setSelectedCatId] = useState<string>(
    expenseCategories[0]?.id || 'exp_other'
  );
  const [amount, setAmount] = useState('');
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

  React.useEffect(() => {
    if (
      expenseCategories.length > 0 &&
      !expenseCategories.some((c) => c.id === selectedCatId)
    ) {
      setSelectedCatId(expenseCategories[0].id);
    }
  }, [expenseCategories, selectedCatId]);

  const numericAmount = Number(amount);
  const canSave = Number.isFinite(numericAmount) && numericAmount > 0;
  const canCreateCategory = newCatTa.trim().length > 0 || newCatEn.trim().length > 0;
  const isBackdated = !isTodayDateKey(entryDateKey);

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

    if (entryType === 'income') {
      onAddEntry({
        type: 'income',
        amount: Math.round(numericAmount),
        paymentMode,
        categoryId: paymentMode === 'upi' ? 'simple_upi_income' : 'simple_cash_income',
        categoryNameTa: paymentMode === 'upi' ? 'யூ.பி.ஐ வரவு' : 'பணம் வரவு',
        categoryNameEn: paymentMode === 'upi' ? 'UPI Income' : 'Cash Income',
        note: note.trim(),
        timestamp: resolveEntryTimestamp(entryDateKey),
      });
    } else {
      const cat =
        expenseCategories.find((c) => c.id === selectedCatId) ||
        expenseCategories[0] ||
        FALLBACK_EXPENSE_CATEGORY;
      onAddEntry({
        type: 'expense',
        amount: Math.round(numericAmount),
        paymentMode,
        categoryId: cat.id,
        categoryNameTa: cat.nameTa,
        categoryNameEn: cat.nameEn,
        note: note.trim(),
        timestamp: resolveEntryTimestamp(entryDateKey),
      });
    }

    setAmount('');
    setNote('');
  };

  const dayEntries = useMemo(
    () => entries.filter((e) => toDateKey(e.timestamp) === entryDateKey),
    [entries, entryDateKey]
  );

  const dayTotals = useMemo(() => {
    let cashIn = 0;
    let upiIn = 0;
    let expense = 0;
    for (const e of dayEntries) {
      if (e.type === 'income') {
        if (e.paymentMode === 'upi') upiIn += e.amount;
        else cashIn += e.amount;
      } else {
        expense += e.amount;
      }
    }
    return { cashIn, upiIn, expense };
  }, [dayEntries]);

  const saveButtonLabel =
    entryType === 'income'
      ? paymentMode === 'upi'
        ? t.saveUpiIncome
        : t.saveCashIncome
      : t.saveExpense;

  return (
    <div className="lg:grid lg:grid-cols-12 lg:gap-6 items-start space-y-5 lg:space-y-0">
      {/* LEFT: ELDER-FRIENDLY SIMPLE INCOME (CASH / UPI) & EXPENSE FORM */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 surface-card rounded-3xl p-4 sm:p-6 space-y-5"
      >
        {/* Big High-Contrast Mode Switch: Income vs Expense */}
        <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-slate-200/70 rounded-2xl">
          <button
            type="button"
            onClick={() => setEntryType('income')}
            className={`min-h-[54px] rounded-xl text-base font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${
              entryType === 'income'
                ? 'bg-[#0D6E52] text-white shadow-[0_4px_12px_-2px_rgba(13,110,82,0.4)]'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <ArrowDownLeft className="w-5 h-5 shrink-0" />
            <span>{t.income}</span>
          </button>
          <button
            type="button"
            onClick={() => setEntryType('expense')}
            className={`min-h-[54px] rounded-xl text-base font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${
              entryType === 'expense'
                ? 'bg-rose-600 text-white shadow-[0_4px_12px_-2px_rgba(220,38,38,0.4)]'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <ArrowUpRight className="w-5 h-5 shrink-0" />
            <span>{t.expense}</span>
          </button>
        </div>

        {/* Large Hero Amount Input + Big Quick-Add Chips */}
        <div
          className={`rounded-2xl p-4 space-y-3 transition-colors ${
            entryType === 'income' ? 'bg-[#E8F5F0]/75' : 'bg-rose-50/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <label
              className={`text-sm font-bold ${
                entryType === 'income' ? 'text-[#0D6E52]' : 'text-rose-700'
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
              className={`absolute left-4 top-1/2 -translate-y-1/2 text-3xl font-bold font-mono ${
                entryType === 'income' ? 'text-[#0D6E52]/50' : 'text-rose-400'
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
              className="w-full min-h-[68px] pl-12 pr-4 rounded-2xl bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)] font-mono tabular-nums text-4xl font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30"
            />
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[50, 100, 500, 1000].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => addQuickAmount(val)}
                className="min-h-[46px] rounded-full bg-white hover:bg-slate-50 shadow-[0_1px_2px_rgba(15,23,42,0.05)] text-slate-900 font-mono tabular-nums text-sm font-bold active:scale-[0.96] transition-all cursor-pointer"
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

        {/* Payment Mode: Big Clear Cash / UPI Buttons */}
        <div className="space-y-2">
          <p className="text-sm font-semibold text-slate-700">
            {entryType === 'income'
              ? lang === 'ta'
                ? 'வரவு வகை (பணம் / யூ.பி.ஐ)'
                : 'Income Mode (Cash / UPI)'
              : lang === 'ta'
                ? 'பணம் செலுத்தும் முறை'
                : 'Payment Mode'}
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setPaymentMode('cash')}
              className={`min-h-[58px] px-4 rounded-2xl text-base font-bold flex items-center justify-center gap-2.5 transition-all active:scale-[0.97] cursor-pointer ${
                paymentMode === 'cash'
                  ? entryType === 'income'
                    ? 'bg-[#E8F5F0] text-[#0D6E52] ring-2 ring-[#0D6E52]'
                    : 'bg-rose-50 text-rose-700 ring-2 ring-rose-600'
                  : 'bg-slate-100/80 text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <Banknote className="w-5 h-5 shrink-0" />
              <span>{t.cash}</span>
            </button>
            <button
              type="button"
              onClick={() => setPaymentMode('upi')}
              className={`min-h-[58px] px-4 rounded-2xl text-base font-bold flex items-center justify-center gap-2.5 transition-all active:scale-[0.97] cursor-pointer ${
                paymentMode === 'upi'
                  ? entryType === 'income'
                    ? 'bg-[#E8F5F0] text-[#0D6E52] ring-2 ring-[#0D6E52]'
                    : 'bg-rose-50 text-rose-700 ring-2 ring-rose-600'
                  : 'bg-slate-100/80 text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <Smartphone className="w-5 h-5 shrink-0" />
              <span>{t.upi}</span>
            </button>
          </div>
        </div>

        {/* Expense Categories (only when Expense mode is active) */}
        {entryType === 'expense' && (
          <div className="space-y-2.5">
            <p className="text-sm font-semibold text-slate-700">{t.selectCategory}</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {expenseCategories.map((cat) => {
                const selected = selectedCatId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCatId(cat.id)}
                    className={`min-h-[52px] px-3 py-2 rounded-2xl text-left text-sm font-semibold transition-all active:scale-[0.97] flex items-center justify-between gap-2 cursor-pointer ${
                      selected
                        ? 'bg-rose-600 text-white shadow-[0_4px_12px_-4px_rgba(220,38,38,0.4)]'
                        : 'bg-slate-100/80 text-slate-700 hover:bg-slate-200/70'
                    }`}
                  >
                    <span className="line-clamp-2 leading-snug">
                      {lang === 'ta' ? cat.nameTa : cat.nameEn}
                    </span>
                    {selected && <Check className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}

              {onAddExpenseCategory && (
                <button
                  type="button"
                  onClick={() => setAddingCatOpen((v) => !v)}
                  className={`min-h-[52px] px-3 py-2 rounded-2xl border-2 border-dashed text-sm font-semibold transition-all active:scale-[0.97] flex items-center justify-center gap-1.5 cursor-pointer ${
                    addingCatOpen
                      ? 'bg-rose-50 border-rose-400 text-rose-700'
                      : 'bg-white border-slate-300 text-slate-600 hover:border-rose-400 hover:text-rose-700'
                  }`}
                >
                  {addingCatOpen ? (
                    <X className="w-4 h-4 shrink-0" />
                  ) : (
                    <Plus className="w-4 h-4 shrink-0" />
                  )}
                  <span>{lang === 'ta' ? 'புதிய வகை' : 'Add'}</span>
                </button>
              )}
            </div>

            {addingCatOpen && onAddExpenseCategory && (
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
                    className="min-h-[40px] px-3.5 rounded-xl bg-white border border-slate-900/10 text-xs font-semibold text-slate-600 cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    disabled={!canCreateCategory}
                    onClick={handleCreateCategory}
                    className="min-h-[40px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'ta' ? 'சேர்' : 'Add'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Optional Note */}
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            {t.noteLabel}
          </label>
          <input
            type="text"
            maxLength={120}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              entryType === 'income'
                ? lang === 'ta'
                  ? 'எ.கா: காலை விற்பனை, பார்சல் வரவு'
                  : 'e.g. Morning sales, counter cash'
                : t.notePlaceholder
            }
            className="w-full min-h-[50px] px-4 rounded-2xl bg-slate-100/80 text-base text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30"
          />
        </div>

        {/* Giant Save Button */}
        <button
          type="submit"
          disabled={!canSave}
          className={`w-full min-h-[58px] rounded-2xl text-white font-bold text-base active:scale-[0.98] transition-all disabled:opacity-40 cursor-pointer ${
            entryType === 'expense'
              ? 'bg-rose-600 hover:bg-rose-700 shadow-[0_6px_16px_-4px_rgba(220,38,38,0.45)]'
              : 'bg-[#0D6E52] hover:bg-[#09543E] shadow-[0_6px_16px_-4px_rgba(13,110,82,0.45)]'
          }`}
        >
          {saveButtonLabel}
          {isBackdated ? ` (${formatEntryDateChip(entryDateKey, lang)})` : ''}
          {canSave ? ` · ${formatInr(numericAmount)}` : ''}
        </button>
      </form>

      {/* RIGHT: SELECTED DATE SUMMARY + RECENT ENTRIES */}
      <div className="lg:col-span-5 space-y-4">
        {/* Compact 3-Metric Summary for Selected Date */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="surface-card rounded-2xl p-3.5">
            <p className="text-[11px] font-semibold text-slate-500 truncate">{t.cash}</p>
            <p className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-[#0D6E52] mt-1 leading-none">
              +{formatInr(dayTotals.cashIn)}
            </p>
          </div>
          <div className="surface-card rounded-2xl p-3.5">
            <p className="text-[11px] font-semibold text-slate-500 truncate">{t.upi}</p>
            <p className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-sky-600 mt-1 leading-none">
              +{formatInr(dayTotals.upiIn)}
            </p>
          </div>
          <div className="surface-card rounded-2xl p-3.5">
            <p className="text-[11px] font-semibold text-slate-500 truncate">{t.expense}</p>
            <p className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-rose-600 mt-1 leading-none">
              -{formatInr(dayTotals.expense)}
            </p>
          </div>
        </div>

        {/* Entries List for Selected Date */}
        <div className="surface-card rounded-3xl overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900 truncate">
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

          {dayEntries.length === 0 ? (
            <div className="py-12 px-4 text-center">
              <p className="text-sm font-semibold text-slate-600">{t.noEntriesYet}</p>
              <p className="text-xs text-slate-500 mt-1">{t.noEntriesSub}</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {dayEntries.slice(0, 15).map((entry) => {
                const isExp = entry.type === 'expense';
                const time = new Date(entry.timestamp).toLocaleTimeString(
                  lang === 'ta' ? 'ta-IN' : 'en-IN',
                  { hour: 'numeric', minute: '2-digit' }
                );
                return (
                  <div key={entry.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm sm:text-base font-semibold text-slate-900 truncate leading-snug">
                        {lang === 'ta' ? entry.categoryNameTa : entry.categoryNameEn}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5 leading-snug">
                        {time} · {entry.paymentMode === 'upi' ? t.upi : t.cash}
                        {entry.note ? ` · ${entry.note}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-base font-bold font-mono tabular-nums ${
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
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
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
    </div>
  );
}
