import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Banknote,
  Smartphone,
  Trash2,
  Pencil,
  Check,
  Plus,
  X,
  Search,
  ChevronLeft,
  ChevronRight,
  Lock,
} from 'lucide-react';
import type {
  Language,
  PaymentMode,
  PersonalExpenseCategory,
  PersonalExpenseEntry,
} from '../types/shop';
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

interface PersonalExpenseViewProps {
  lang: Language;
  entries: PersonalExpenseEntry[];
  categories: PersonalExpenseCategory[];
  defaultPaymentMode: PaymentMode;
  onAddEntry: (params: {
    amount: number;
    categoryId: string;
    categoryNameTa: string;
    categoryNameEn: string;
    paymentMode: PaymentMode;
    note?: string;
    timestamp?: number;
  }) => PersonalExpenseEntry | null;
  onUpdateEntry: (
    entryId: string,
    patch: {
      amount: number;
      categoryId: string;
      categoryNameTa: string;
      categoryNameEn: string;
      paymentMode: PaymentMode;
      note?: string;
      timestamp: number;
    }
  ) => PersonalExpenseEntry | null;
  onDeleteEntry: (entryId: string) => void;
  onAddCategory: (input: { nameTa: string; nameEn: string }) => PersonalExpenseCategory | null;
  onDeleteCategory: (catId: string) => void;
  onNotify?: (msg: string) => void;
}

type FilterPeriod = 'today' | 'month' | 'year' | 'all';

const FALLBACK_PERSONAL_CATEGORY: PersonalExpenseCategory = {
  id: 'pcat_other',
  nameTa: 'மற்றவை',
  nameEn: 'Other',
  isDefault: true,
  createdAt: 0,
};

export function PersonalExpenseView({
  lang,
  entries,
  categories,
  defaultPaymentMode,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onAddCategory,
  onDeleteCategory,
  onNotify,
}: PersonalExpenseViewProps) {
  const t = getText(lang);
  const nowRef = new Date();
  const currentYear = nowRef.getFullYear();
  const currentMonth = nowRef.getMonth();

  // Form state (supports Add + Inline Edit)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedCatId, setSelectedCatId] = useState<string>(categories[0]?.id || 'pcat_other');
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(defaultPaymentMode);
  const [note, setNote] = useState('');
  const [entryDateKey, setEntryDateKey] = useState<string>(() => getTodayDateKey());
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  // Add category inline form
  const [addingCatOpen, setAddingCatOpen] = useState(false);
  const [newCatTa, setNewCatTa] = useState('');
  const [newCatEn, setNewCatEn] = useState('');

  // History & filter state
  const [period, setPeriod] = useState<FilterPeriod>('month');
  const [selectedMonthYear, setSelectedMonthYear] = useState<number>(currentYear);
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number>(currentMonth);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const newCatInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.id === selectedCatId)) {
      setSelectedCatId(categories[0].id);
    }
  }, [categories, selectedCatId]);

  useEffect(() => {
    if (!addingCatOpen) return;
    const timer = window.setTimeout(() => {
      newCatInputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [addingCatOpen]);

  const numericAmount = Number(amount);
  const canSave = Number.isFinite(numericAmount) && numericAmount > 0;
  const canCreateCategory = newCatTa.trim().length > 0 || newCatEn.trim().length > 0;
  const isBackdated = !isTodayDateKey(entryDateKey);

  const addQuickAmount = (delta: number) => {
    const cur = Number(amount) || 0;
    setAmount(String(cur + delta));
  };

  const resetForm = () => {
    setEditingId(null);
    setAmount('');
    setNote('');
    setPaymentMode(defaultPaymentMode);
    setEntryDateKey(getTodayDateKey());
    setDatePickerOpen(false);
    setSelectedCatId(categories[0]?.id || 'pcat_other');
  };

  const handleCreateCategory = () => {
    if (!canCreateCategory) return;
    const created = onAddCategory({
      nameTa: newCatTa.trim(),
      nameEn: newCatEn.trim(),
    });
    if (created) {
      setSelectedCatId(created.id);
      setNewCatTa('');
      setNewCatEn('');
      setAddingCatOpen(false);
      onNotify?.(
        lang === 'ta'
          ? `சொந்த செலவு வகை "${created.nameTa}" சேர்க்கப்பட்டது`
          : `Personal category "${created.nameEn}" added`
      );
    }
  };

  const handleStartEdit = (entry: PersonalExpenseEntry) => {
    setEditingId(entry.id);
    setAmount(String(entry.amount));
    setPaymentMode(entry.paymentMode);
    setNote(entry.note || '');
    setEntryDateKey(toDateKey(entry.timestamp));
    setDatePickerOpen(false);
    const matchingCat = categories.find((c) => c.id === entry.categoryId);
    if (matchingCat) {
      setSelectedCatId(matchingCat.id);
    }
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => {
      amountInputRef.current?.focus();
    }, 120);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;

    const editingTarget = editingId ? entries.find((item) => item.id === editingId) : null;
    const chosenCat =
      categories.find((c) => c.id === selectedCatId) ||
      (editingTarget
        ? {
            id: editingTarget.categoryId,
            nameTa: editingTarget.categoryNameTa,
            nameEn: editingTarget.categoryNameEn,
            createdAt: 0,
          }
        : null) ||
      categories[0] ||
      FALLBACK_PERSONAL_CATEGORY;

    const roundedAmount = Math.round(numericAmount * 100) / 100;
    const resolvedTimestamp = resolveEntryTimestamp(entryDateKey);

    if (editingId && editingTarget) {
      const updated = onUpdateEntry(editingId, {
        amount: roundedAmount,
        categoryId: chosenCat.id,
        categoryNameTa: chosenCat.nameTa,
        categoryNameEn: chosenCat.nameEn,
        paymentMode,
        note: note.trim(),
        timestamp:
          toDateKey(editingTarget.timestamp) === entryDateKey
            ? editingTarget.timestamp
            : resolvedTimestamp,
      });
      if (updated) {
        onNotify?.(`${t.personalUpdatedToast} · ${formatInr(updated.amount)}`);
      }
      resetForm();
      return;
    }

    const saved = onAddEntry({
      amount: roundedAmount,
      categoryId: chosenCat.id,
      categoryNameTa: chosenCat.nameTa,
      categoryNameEn: chosenCat.nameEn,
      paymentMode,
      note: note.trim(),
      timestamp: resolvedTimestamp,
    });
    if (saved) {
      const dateSuffix = !isTodayDateKey(toDateKey(saved.timestamp))
        ? ` (${formatDateKeyShort(toDateKey(saved.timestamp), lang)})`
        : '';
      onNotify?.(`${t.personalSavedToast}${dateSuffix} · ${formatInr(saved.amount)}`);
    }
    setAmount('');
    setNote('');
  };

  // Summary KPIs
  const summaryStats = useMemo(() => {
    const todayKey = getTodayDateKey();
    const monthStart = new Date(currentYear, currentMonth, 1).getTime();
    const monthEnd = new Date(currentYear, currentMonth + 1, 1).getTime();
    let todayTotal = 0;
    let monthTotal = 0;
    let allTotal = 0;

    for (const item of entries) {
      allTotal += item.amount;
      if (toDateKey(item.timestamp) === todayKey) {
        todayTotal += item.amount;
      }
      if (item.timestamp >= monthStart && item.timestamp < monthEnd) {
        monthTotal += item.amount;
      }
    }
    return { todayTotal, monthTotal, allTotal };
  }, [entries, currentYear, currentMonth]);

  // Month/Year helpers
  const monthNames = useMemo(() => {
    const locale = lang === 'ta' ? 'ta-IN' : 'en-IN';
    return Array.from({ length: 12 }, (_, idx) => ({
      index: idx,
      short: new Date(2024, idx, 1).toLocaleDateString(locale, { month: 'short' }),
      long: new Date(2024, idx, 1).toLocaleDateString(locale, { month: 'long' }),
    }));
  }, [lang]);

  const yearOptions = useMemo(() => {
    let minYear = currentYear - 5;
    for (const item of entries) {
      const y = new Date(item.timestamp).getFullYear();
      if (Number.isFinite(y) && y < minYear) minYear = y;
    }
    minYear = Math.min(minYear, selectedMonthYear, selectedYear);
    const list: number[] = [];
    for (let y = currentYear; y >= minYear; y--) {
      list.push(y);
    }
    return list;
  }, [entries, currentYear, selectedMonthYear, selectedYear]);

  const isCurrentMonthSelected =
    selectedMonthYear === currentYear && selectedMonthIndex === currentMonth;
  const isCurrentYearSelected = selectedYear === currentYear;

  const stepMonth = (delta: -1 | 1) => {
    const target = new Date(selectedMonthYear, selectedMonthIndex + delta, 1);
    const nextY = target.getFullYear();
    const nextM = target.getMonth();
    if (nextY > currentYear || (nextY === currentYear && nextM > currentMonth)) return;
    setSelectedMonthYear(nextY);
    setSelectedMonthIndex(nextM);
  };

  const stepYear = (delta: -1 | 1) => {
    const nextY = selectedYear + delta;
    if (nextY > currentYear || nextY < 1970) return;
    setSelectedYear(nextY);
  };

  // Filtered entries
  const filteredEntries = useMemo(() => {
    const todayKey = getTodayDateKey();
    const q = searchQuery.trim().toLowerCase();

    return entries.filter((item) => {
      if (period === 'today') {
        if (toDateKey(item.timestamp) !== todayKey) return false;
      } else if (period === 'month') {
        const start = new Date(selectedMonthYear, selectedMonthIndex, 1).getTime();
        const end = new Date(selectedMonthYear, selectedMonthIndex + 1, 1).getTime();
        if (item.timestamp < start || item.timestamp >= end) return false;
      } else if (period === 'year') {
        const start = new Date(selectedYear, 0, 1).getTime();
        const end = new Date(selectedYear + 1, 0, 1).getTime();
        if (item.timestamp < start || item.timestamp >= end) return false;
      }

      if (categoryFilter !== 'all' && item.categoryId !== categoryFilter) {
        return false;
      }

      if (q) {
        const hay = `${item.categoryNameTa} ${item.categoryNameEn} ${item.note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    entries,
    period,
    selectedMonthYear,
    selectedMonthIndex,
    selectedYear,
    categoryFilter,
    searchQuery,
  ]);

  const filteredTotals = useMemo(() => {
    let total = 0;
    let cash = 0;
    let upi = 0;
    for (const item of filteredEntries) {
      total += item.amount;
      if (item.paymentMode === 'upi') upi += item.amount;
      else cash += item.amount;
    }
    return { total, cash, upi };
  }, [filteredEntries]);

  return (
    <div className="space-y-5">
      {/* Hero Personal Spend Summary Card */}
      <div className="rounded-3xl p-5 sm:p-6 text-white bg-gradient-to-br from-amber-600 via-amber-700 to-orange-800 shadow-[0_12px_28px_-10px_rgba(180,83,9,0.42)]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-white/80 tracking-wide uppercase">
              {t.personalMonthTotal}
            </p>
            <p className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums tracking-tight mt-1 leading-none">
              {formatInr(summaryStats.monthTotal)}
            </p>
          </div>
          <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-semibold whitespace-nowrap">
            <Lock className="w-3 h-3" />
            <span>{lang === 'ta' ? 'தனிப்பட்ட' : 'Private'}</span>
          </span>
        </div>

        <p className="text-xs text-white/80 mt-2 leading-snug">{t.personalIsolationNotice}</p>

        <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-white/15">
          <div className="rounded-2xl bg-white/12 px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-white/80">{t.personalTodayTotal}</p>
            <p className="text-lg font-bold font-mono tabular-nums mt-0.5 leading-none">
              {formatInr(summaryStats.todayTotal)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/12 px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-white/80">{t.personalAllTotal}</p>
            <p className="text-lg font-bold font-mono tabular-nums mt-0.5 leading-none">
              {formatInr(summaryStats.allTotal)}
            </p>
          </div>
        </div>
      </div>

      {/* MAIN 2-COLUMN WORKSPACE */}
      <div className="lg:grid lg:grid-cols-12 lg:gap-6 items-start space-y-5 lg:space-y-0">
        {/* LEFT: ADD / EDIT PERSONAL EXPENSE FORM */}
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className={`lg:col-span-6 surface-card rounded-3xl p-4 sm:p-6 space-y-5 ${
            editingId ? 'ring-2 ring-amber-500' : ''
          }`}
        >
          {editingId && (
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-amber-100">
              <span className="text-xs font-bold text-amber-700 flex items-center gap-1.5">
                <Pencil className="w-3.5 h-3.5" />
                <span>{t.personalEditingNotice}</span>
              </span>
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[34px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {t.personalCancelEdit}
              </button>
            </div>
          )}

          {/* Hero Amount Input + Quick Chips */}
          <div className="rounded-2xl bg-amber-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-amber-800">{t.amountLabel}</label>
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
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-2xl font-bold font-mono text-amber-500/70">
                ₹
              </span>
              <input
                ref={amountInputRef}
                type="number"
                inputMode="decimal"
                min={1}
                max={10000000}
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className="w-full min-h-[60px] pl-10 pr-4 rounded-2xl bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)] font-mono tabular-nums text-3xl font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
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

          {/* Category Tile Grid + Add Category */}
          <div className="space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-500 px-0.5">
              {t.selectCategory}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {categories.map((cat) => {
                const selected = selectedCatId === cat.id;
                const isCustom = !cat.isDefault;
                return (
                  <div key={cat.id} className="relative group">
                    <button
                      type="button"
                      onClick={() => setSelectedCatId(cat.id)}
                      className={`w-full min-h-[48px] px-3 py-2 rounded-2xl text-left text-xs sm:text-sm transition-all active:scale-[0.97] flex items-center justify-between gap-2 cursor-pointer ${
                        selected
                          ? 'bg-amber-600 text-white font-semibold shadow-[0_4px_12px_-4px_rgba(217,119,6,0.4)]'
                          : 'bg-slate-100/80 text-slate-700 font-medium hover:bg-slate-200/70'
                      } ${isCustom && categories.length > 1 ? 'pr-8' : ''}`}
                    >
                      <span className="line-clamp-2 leading-snug">
                        {lang === 'ta' ? cat.nameTa : cat.nameEn}
                      </span>
                      {selected && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                    {isCustom && categories.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCategory(cat.id);
                        }}
                        aria-label={`${t.delete} ${lang === 'ta' ? cat.nameTa : cat.nameEn}`}
                        className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center cursor-pointer ${
                          selected
                            ? 'text-white/80 hover:text-white hover:bg-white/20'
                            : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => setAddingCatOpen((v) => !v)}
                className={`min-h-[48px] px-3 py-2 rounded-2xl border border-dashed text-xs sm:text-sm font-semibold transition-all active:scale-[0.97] flex items-center justify-center gap-1.5 cursor-pointer ${
                  addingCatOpen
                    ? 'bg-amber-50 border-amber-400 text-amber-700'
                    : 'bg-white border-slate-300 text-slate-600 hover:border-amber-400 hover:text-amber-700'
                }`}
              >
                {addingCatOpen ? (
                  <X className="w-4 h-4 shrink-0" />
                ) : (
                  <Plus className="w-4 h-4 shrink-0" />
                )}
                <span>{t.personalAddCategory}</span>
              </button>
            </div>

            {addingCatOpen && (
              <div className="rounded-2xl bg-slate-50 p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-slate-700">
                  {lang === 'ta' ? 'புதிய சொந்த செலவு வகை' : 'Add Personal Category'}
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
                    placeholder={
                      lang === 'ta' ? 'தமிழ் பெயர் (எ.கா. வாடகை)' : 'Tamil name (optional)'
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-900/10 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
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
                    placeholder={
                      lang === 'ta' ? 'English name (விருப்பம்)' : 'English name (e.g. House Rent)'
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-900/10 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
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
                  className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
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
                  className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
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
                placeholder={t.personalNotePlaceholder}
                className="w-full min-h-[50px] px-3.5 rounded-2xl bg-slate-100/80 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={!canSave}
            className="w-full min-h-[52px] rounded-2xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-[15px] shadow-[0_4px_14px_-2px_rgba(217,119,6,0.4)] active:scale-[0.98] transition-all disabled:opacity-40 cursor-pointer"
          >
            {editingId ? t.personalUpdateExpense : t.personalSaveExpense}
            {isBackdated ? ` (${formatEntryDateChip(entryDateKey, lang)})` : ''}
            {canSave ? ` · ${formatInr(numericAmount)}` : ''}
          </button>
        </form>

        {/* RIGHT: PERSONAL EXPENSE LEDGER & FILTERS */}
        <div className="lg:col-span-6 surface-card rounded-3xl p-4 sm:p-5 space-y-4">
          {/* Period Segmented Tabs */}
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'today', label: t.today },
                { id: 'month', label: t.month },
                { id: 'year', label: t.year },
                { id: 'all', label: t.personalAllFilter },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriod(tab.id)}
                className={`min-h-[38px] rounded-lg text-xs font-semibold transition-all ${
                  period === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Month Navigator */}
          {period === 'month' && (
            <div className="flex items-center justify-between gap-2 bg-slate-50 rounded-xl p-2 border border-slate-200">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                aria-label="Previous Month"
                className="min-h-[38px] min-w-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5 min-w-0 flex-1 justify-center">
                <select
                  value={selectedMonthIndex}
                  onChange={(e) => setSelectedMonthIndex(Number(e.target.value))}
                  aria-label="Select Month"
                  className="min-h-[38px] px-2.5 rounded-lg bg-white border border-slate-200 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                >
                  {monthNames.map((m) => {
                    const disabled = selectedMonthYear === currentYear && m.index > currentMonth;
                    return (
                      <option key={m.index} value={m.index} disabled={disabled}>
                        {m.long}
                      </option>
                    );
                  })}
                </select>
                <select
                  value={selectedMonthYear}
                  onChange={(e) => {
                    const nextY = Number(e.target.value);
                    setSelectedMonthYear(nextY);
                    if (nextY === currentYear && selectedMonthIndex > currentMonth) {
                      setSelectedMonthIndex(currentMonth);
                    }
                  }}
                  aria-label="Select Year"
                  className="min-h-[38px] px-2.5 rounded-lg bg-white border border-slate-200 font-mono text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                >
                  {yearOptions.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                disabled={isCurrentMonthSelected}
                onClick={() => stepMonth(1)}
                aria-label="Next Month"
                className="min-h-[38px] min-w-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 disabled:opacity-35"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Year Navigator */}
          {period === 'year' && (
            <div className="flex items-center justify-between gap-2 bg-slate-50 rounded-xl p-2 border border-slate-200">
              <button
                type="button"
                onClick={() => stepYear(-1)}
                aria-label="Previous Year"
                className="min-h-[38px] min-w-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                aria-label="Select Year"
                className="min-h-[38px] px-4 rounded-lg bg-white border border-slate-200 font-mono text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              >
                {yearOptions.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={isCurrentYearSelected}
                onClick={() => stepYear(1)}
                aria-label="Next Year"
                className="min-h-[38px] min-w-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 disabled:opacity-35"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Search + Category Filter */}
          <div className="grid sm:grid-cols-2 gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.personalSearchPlaceholder}
                className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-slate-100/80 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label={t.selectCategory}
              className="w-full min-h-[42px] px-3 rounded-xl bg-slate-100/80 text-xs sm:text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
            >
              <option value="all">{t.personalAllFilter}</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {lang === 'ta' ? cat.nameTa : cat.nameEn}
                </option>
              ))}
            </select>
          </div>

          {/* Filtered Period Total Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 px-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs">
            <div className="flex items-center gap-2 text-amber-950 font-semibold">
              <span>{t.total}:</span>
              <span className="font-mono tabular-nums text-sm font-bold">
                {formatInr(filteredTotals.total)}
              </span>
              <span className="text-amber-800/70 font-normal">({filteredEntries.length})</span>
            </div>
            <div className="flex items-center gap-3 text-slate-700 font-mono tabular-nums">
              <span>
                {t.cash}: {formatInr(filteredTotals.cash)}
              </span>
              <span>
                {t.upi}: {formatInr(filteredTotals.upi)}
              </span>
            </div>
          </div>

          {/* Entry List */}
          {filteredEntries.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-slate-600">{t.personalNoEntries}</p>
              <p className="text-xs text-slate-500 mt-1">{t.personalNoEntriesSub}</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto pr-0.5">
              {filteredEntries.map((item) => {
                const dateStr = formatDateKeyShort(toDateKey(item.timestamp), lang);
                const timeStr = new Date(item.timestamp).toLocaleTimeString(
                  lang === 'ta' ? 'ta-IN' : 'en-IN',
                  { hour: 'numeric', minute: '2-digit' }
                );
                const isEditingThis = editingId === item.id;
                const confirmingDelete = confirmDeleteId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`py-3 flex items-center justify-between gap-3 ${
                      isEditingThis ? 'bg-amber-50/50 -mx-2 px-2 rounded-xl' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {lang === 'ta' ? item.categoryNameTa : item.categoryNameEn}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {dateStr} · {timeStr} · {item.paymentMode === 'upi' ? t.upi : t.cash}
                        {item.note ? ` · ${item.note}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-sm font-bold font-mono tabular-nums text-amber-800 mr-1">
                        -{formatInr(item.amount)}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleStartEdit(item)}
                        aria-label={t.backToEdit}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-amber-800 hover:bg-amber-50"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>

                      {confirmingDelete ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (editingId === item.id) resetForm();
                              onDeleteEntry(item.id);
                              setConfirmDeleteId(null);
                              onNotify?.(t.personalDeletedToast);
                            }}
                            className="min-h-[34px] px-2.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold"
                          >
                            {t.delete}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[34px] px-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={t.delete}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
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
