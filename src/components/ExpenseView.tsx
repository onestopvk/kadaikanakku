import React, { useState, useMemo } from 'react';
import { Banknote, Smartphone, Trash2, Check } from 'lucide-react';
import type { ExpenseCategory, Language, LedgerEntry, PaymentMode } from '../types/shop';
import { formatInr, getText } from '../data/i18n';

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
  }) => void;
  onDeleteEntry: (entryId: string) => void;
  quickEntryTrigger?: { mode: 'expense' | 'income'; seq: number } | null;
}

const OTHER_INCOME_CATEGORIES: ExpenseCategory[] = [
  { id: 'inc_bulk_order', nameTa: 'பார்சல் / ஆர்டர் வரவு', nameEn: 'Bulk / Party Order' },
  { id: 'inc_advance', nameTa: 'முன்பணம் / அட்வான்ஸ்', nameEn: 'Advance Received' },
  { id: 'inc_kadan_collect', nameTa: 'பாக்கி வசூல்', nameEn: 'Due Collection' },
  { id: 'inc_misc', nameTa: 'இதர வரவு', nameEn: 'Other Income' },
];

export function ExpenseView({
  lang,
  expenseCategories,
  entries,
  defaultPaymentMode,
  onAddEntry,
  onDeleteEntry,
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
  const amountInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!quickEntryTrigger) return;
    setEntryType(quickEntryTrigger.mode);
    const timer = window.setTimeout(() => {
      amountInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [quickEntryTrigger]);

  const activeCategories = entryType === 'expense' ? expenseCategories : OTHER_INCOME_CATEGORIES;

  // Keep selected category valid when switching expense/income or shop preset
  React.useEffect(() => {
    if (!activeCategories.some((c) => c.id === selectedCatId)) {
      setSelectedCatId(activeCategories[0]?.id || 'exp_other');
    }
  }, [activeCategories, selectedCatId]);

  const numericAmount = Number(amount);
  const canSave = Number.isFinite(numericAmount) && numericAmount > 0;

  const addQuickAmount = (delta: number) => {
    const cur = Number(amount) || 0;
    setAmount(String(cur + delta));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    const cat = activeCategories.find((c) => c.id === selectedCatId) || activeCategories[0];
    onAddEntry({
      type: entryType,
      amount: Math.round(numericAmount),
      paymentMode,
      categoryId: cat.id,
      categoryNameTa: cat.nameTa,
      categoryNameEn: cat.nameEn,
      note: note.trim(),
    });
    setAmount('');
    setNote('');
  };

  const recentNonBillEntries = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    return entries
      .filter((e) => e.source !== 'bill' && e.timestamp >= startOfToday.getTime())
      .slice(0, 10);
  }, [entries]);

  return (
    <div className="lg:grid lg:grid-cols-12 lg:gap-6 items-start space-y-5 lg:space-y-0">
      {/* LEFT: QUICK EXPENSE / MISC INCOME FORM */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-5"
      >
        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setEntryType('expense')}
            className={`min-h-[44px] rounded-lg text-sm font-semibold transition-all ${
              entryType === 'expense'
                ? 'bg-white text-rose-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.shopExpense}
          </button>
          <button
            type="button"
            onClick={() => setEntryType('income')}
            className={`min-h-[44px] rounded-lg text-sm font-semibold transition-all ${
              entryType === 'income'
                ? 'bg-white text-[#0D6E52] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.otherIncome}
          </button>
        </div>

        {/* Category Tile Grid */}
        <div>
          <p className="text-xs font-medium text-slate-600 mb-2">{t.selectCategory}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {activeCategories.map((cat) => {
              const selected = selectedCatId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCatId(cat.id)}
                  className={`min-h-[48px] px-3 py-2 rounded-xl border text-left text-xs sm:text-sm font-medium transition-all active:scale-[0.98] flex items-center justify-between gap-2 ${
                    selected
                      ? entryType === 'expense'
                        ? 'bg-rose-50 border-rose-700 text-rose-900 font-semibold'
                        : 'bg-emerald-50 border-[#0D6E52] text-emerald-950 font-semibold'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="line-clamp-2 leading-snug">
                    {lang === 'ta' ? cat.nameTa : cat.nameEn}
                  </span>
                  {selected && <Check className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Amount + Quick Add Chips */}
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1.5">
            {t.amountLabel}
          </label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold font-mono text-slate-400">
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
              className="w-full min-h-[56px] pl-10 pr-4 rounded-xl border border-slate-200 font-mono tabular-nums text-2xl font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
            />
          </div>
          <div className="grid grid-cols-4 gap-2 mt-2">
            {[50, 100, 500, 1000].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => addQuickAmount(val)}
                className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 font-mono tabular-nums text-xs sm:text-sm font-semibold active:scale-[0.98]"
              >
                +₹{val}
              </button>
            ))}
          </div>
        </div>

        {/* Payment Mode + Note */}
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <p className="text-xs font-medium text-slate-600 mb-1.5">
              {lang === 'ta' ? 'பணம் செலுத்தும் முறை' : 'Payment Mode'}
            </p>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setPaymentMode('cash')}
                className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${
                  paymentMode === 'cash'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                <Banknote className="w-4 h-4" />
                <span>{t.cash}</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMode('upi')}
                className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${
                  paymentMode === 'upi'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                <span>{t.upi}</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              {t.noteLabel}
            </label>
            <input
              type="text"
              maxLength={120}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.notePlaceholder}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={!canSave}
          className={`w-full min-h-[52px] rounded-xl text-white font-semibold text-sm active:scale-[0.99] transition-all disabled:opacity-40 ${
            entryType === 'expense'
              ? 'bg-rose-700 hover:bg-rose-800'
              : 'bg-[#0D6E52] hover:bg-[#09543E]'
          }`}
        >
          {entryType === 'expense' ? t.saveExpense : t.saveIncome}
          {canSave ? ` · ${formatInr(numericAmount)}` : ''}
        </button>
      </form>

      {/* RIGHT: TODAY'S RECENT EXPENSE / MISC ENTRIES */}
      <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
        <h2 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-100">
          {t.todayExpenses}
        </h2>

        {recentNonBillEntries.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-medium text-slate-600">{t.noEntriesYet}</p>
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
                <div key={entry.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {lang === 'ta' ? entry.categoryNameTa : entry.categoryNameEn}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {time} · {entry.paymentMode === 'upi' ? t.upi : t.cash}
                      {entry.note ? ` · ${entry.note}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-sm font-bold font-mono tabular-nums ${
                        isExp ? 'text-rose-700' : 'text-[#0D6E52]'
                      }`}
                    >
                      {isExp ? '-' : '+'}
                      {formatInr(entry.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      aria-label={t.delete}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50"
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
