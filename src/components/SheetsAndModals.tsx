import React, { useState, useEffect } from 'react';
import {
  X,
  Trash2,
  RotateCcw,
  Plus,
  Minus,
  Banknote,
  Smartphone,
  Receipt,
} from 'lucide-react';
import type {
  BillLineItem,
  Language,
  LedgerEntry,
  MenuItem,
  PaymentMode,
  ProductCategory,
} from '../types/shop';
import { formatInr, getText } from '../data/i18n';
import {
  formatDateKeyShort,
  formatEntryDateChip,
  getTodayDateKey,
  isTodayDateKey,
} from '../utils/entryDate';
import { EntryDatePanel, EntryDateTrigger } from './EntryDatePicker';

// ============================================================================
// 1. QUANTITY PICKER BOTTOM SHEET
// ============================================================================

interface QuantityPickerSheetProps {
  item: MenuItem | null;
  currentQty: number;
  lang: Language;
  onSelect: (qty: number) => void;
  onClose: () => void;
}

const QUICK_QUANTITIES = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20];

export function QuantityPickerSheet({
  item,
  currentQty,
  lang,
  onSelect,
  onClose,
}: QuantityPickerSheetProps) {
  const t = getText(lang);
  const [customVal, setCustomVal] = useState('');

  useEffect(() => {
    setCustomVal(currentQty > 0 ? String(currentQty) : '');
  }, [item, currentQty]);

  if (!item) return null;

  const title = lang === 'ta' ? item.nameTa : item.nameEn;

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.max(0, Math.min(999, parseInt(customVal, 10) || 0));
    onSelect(num);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-3xl p-5 pb-safe-lg shadow-2xl animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300/80 rounded-full mx-auto mb-4 sm:hidden" />
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="min-w-0">
            <p className="text-xs text-slate-500">{t.qtyPickerTitle}</p>
            <h3 className="text-lg font-semibold text-slate-900 truncate">{title}</h3>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {formatInr(item.price)} / 1
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2 mb-4">
          <button
            type="button"
            onClick={() => {
              onSelect(0);
              onClose();
            }}
            className="min-h-[48px] rounded-xl border border-rose-200 text-rose-700 bg-rose-50/50 hover:bg-rose-50 font-mono tabular-nums text-base font-semibold active:scale-[0.98] transition-transform"
          >
            0
          </button>
          {QUICK_QUANTITIES.map((qty) => {
            const active = currentQty === qty;
            return (
              <button
                key={qty}
                type="button"
                onClick={() => {
                  onSelect(qty);
                  onClose();
                }}
                className={`min-h-[48px] rounded-xl border font-mono tabular-nums text-base font-semibold active:scale-[0.98] transition-all ${
                  active
                    ? 'bg-[#0D6E52] text-white border-[#0D6E52]'
                    : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                {qty}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleApplyCustom} className="flex items-center gap-2">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={999}
            value={customVal}
            onChange={(e) => setCustomVal(e.target.value)}
            placeholder={t.customQtyPlaceholder}
            className="flex-1 min-h-[48px] px-4 rounded-xl border border-slate-200 text-slate-900 font-mono tabular-nums text-base focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
          />
          <button
            type="submit"
            className="min-h-[48px] px-5 rounded-xl bg-[#0D6E52] text-white font-semibold text-sm hover:bg-[#09543E] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
          >
            {t.apply}
          </button>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 2. CUSTOM AMOUNT PARCEL MODAL (AD-HOC BILLING)
// ============================================================================

interface CustomAmountModalProps {
  open: boolean;
  lang: Language;
  paymentMode: PaymentMode;
  dateKey?: string;
  hasExistingCartItems: boolean;
  onAdd: (
    labelTa: string,
    labelEn: string,
    amount: number,
    paymentMode: PaymentMode,
    dateKey: string
  ) => void;
  onQuickSave?: (
    labelTa: string,
    labelEn: string,
    amount: number,
    paymentMode: PaymentMode,
    dateKey: string
  ) => void;
  onClose: () => void;
}

export function CustomAmountModal({
  open,
  lang,
  paymentMode,
  dateKey,
  hasExistingCartItems,
  onAdd,
  onQuickSave,
  onClose,
}: CustomAmountModalProps) {
  const t = getText(lang);
  const [amount, setAmount] = useState('');
  const [label, setLabel] = useState('');
  const [selectedMode, setSelectedMode] = useState<PaymentMode>(paymentMode);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => dateKey || getTodayDateKey());
  const [dateOpen, setDateOpen] = useState(false);

  useEffect(() => {
    if (open) {
      setAmount('');
      setLabel('');
      setSelectedMode(paymentMode);
      setSelectedDateKey(dateKey || getTodayDateKey());
      setDateOpen(false);
    }
  }, [open, paymentMode, dateKey]);

  if (!open) return null;

  const numAmount = Number(amount);
  const canSubmit = Number.isFinite(numAmount) && numAmount > 0;
  const isBackdated = !isTodayDateKey(selectedDateKey);

  const buildPayload = () => {
    const clean = label.trim();
    const rounded = Math.round(numAmount);
    const taLabel = clean || `${t.customParcelDefault} (${formatInr(rounded)})`;
    const enLabel = clean || `Custom Parcel (${formatInr(rounded)})`;
    return { taLabel, enLabel, rounded };
  };

  const handleAddToBill = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canSubmit) return;
    const { taLabel, enLabel, rounded } = buildPayload();
    onAdd(taLabel, enLabel, rounded, selectedMode, selectedDateKey);
    onClose();
  };

  const handleQuickSave = () => {
    if (!canSubmit || !onQuickSave) return;
    const { taLabel, enLabel, rounded } = buildPayload();
    onQuickSave(taLabel, enLabel, rounded, selectedMode, selectedDateKey);
    onClose();
  };

  const showQuickSave = !hasExistingCartItems && Boolean(onQuickSave);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-3xl p-5 pb-safe-lg shadow-2xl animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300/80 rounded-full mx-auto mb-4 sm:hidden" />
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-slate-900">{t.customParcelTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleAddToBill} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              {t.amountLabel}
            </label>
            <input
              type="number"
              inputMode="decimal"
              min={1}
              max={100000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="100"
              autoFocus
              className="w-full min-h-[52px] px-4 rounded-xl border border-slate-200 font-mono tabular-nums text-2xl font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
            />
            <div className="grid grid-cols-4 gap-2 mt-2">
              {[50, 100, 150, 200].map((presetAmt) => (
                <button
                  key={presetAmt}
                  type="button"
                  onClick={() => setAmount(String(presetAmt))}
                  className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 font-mono tabular-nums text-sm font-semibold active:scale-[0.98]"
                >
                  ₹{presetAmt}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-slate-600">
                {t.paymentLabel}
              </label>
              <EntryDateTrigger
                dateKey={selectedDateKey}
                open={dateOpen}
                lang={lang}
                onToggle={() => setDateOpen((v) => !v)}
                onResetToday={() => {
                  setSelectedDateKey(getTodayDateKey());
                  setDateOpen(false);
                }}
              />
            </div>
            <EntryDatePanel
              open={dateOpen}
              dateKey={selectedDateKey}
              lang={lang}
              onChange={(nextKey) => {
                setSelectedDateKey(nextKey);
                setDateOpen(false);
              }}
              onClose={() => setDateOpen(false)}
            />
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setSelectedMode('cash')}
                className={`min-h-[44px] rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  selectedMode === 'cash'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Banknote className="w-4 h-4" />
                <span>{t.cash}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedMode('upi')}
                className={`min-h-[44px] rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  selectedMode === 'upi'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                <span>{t.upi}</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              {t.customParcelName}
            </label>
            <input
              type="text"
              maxLength={80}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={lang === 'ta' ? 'சிக்கன் பக்கோடா பார்சல்' : 'Chicken Pakoda Parcel'}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
            />
          </div>

          {showQuickSave ? (
            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={!canSubmit}
                className="min-h-[48px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 font-semibold text-sm disabled:opacity-40 active:scale-[0.99] transition-all whitespace-nowrap shrink-0"
              >
                {t.apply}
              </button>
                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={handleQuickSave}
                  className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#0D6E52] text-white font-semibold text-sm hover:bg-[#09543E] disabled:opacity-40 active:scale-[0.99] transition-all whitespace-nowrap"
                >
                  {t.saveBill}
                  {isBackdated ? ` (${formatEntryDateChip(selectedDateKey, lang)})` : ''}{' '}
                  {canSubmit ? `· ${formatInr(numAmount)}` : ''}
                </button>
            </div>
          ) : (
            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full min-h-[48px] rounded-xl bg-[#0D6E52] text-white font-semibold text-sm hover:bg-[#09543E] disabled:opacity-40 active:scale-[0.99] transition-all"
            >
              {t.apply} {canSubmit ? `· ${formatInr(numAmount)}` : ''}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 3. PRODUCT ADD / EDIT / DELETE MODAL (ADMIN ONLY)
// ============================================================================

interface ProductEditorModalProps {
  open: boolean;
  product: MenuItem | null; // null = create new
  categories: ProductCategory[];
  lang: Language;
  onSave: (data: { nameTa: string; nameEn: string; price: number; category: string }) => void;
  onDelete?: (productId: string) => void;
  onClose: () => void;
}

export function ProductEditorModal({
  open,
  product,
  categories,
  lang,
  onSave,
  onDelete,
  onClose,
}: ProductEditorModalProps) {
  const t = getText(lang);
  const [nameTa, setNameTa] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (open) {
      setNameTa(product?.nameTa || '');
      setNameEn(product?.nameEn || '');
      setPrice(product ? String(product.price) : '');
      setCategory(product?.category || categories[0]?.id || 'other');
      setConfirmingDelete(false);
    }
  }, [open, product, categories]);

  if (!open) return null;

  const numericPrice = Number(price);
  const valid = nameTa.trim().length > 0 && Number.isFinite(numericPrice) && numericPrice >= 0 && price.trim() !== '';

  const adjustPrice = (delta: number) => {
    const cur = Number(price) || 0;
    setPrice(String(Math.max(0, cur + delta)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    onSave({
      nameTa: nameTa.trim(),
      nameEn: nameEn.trim() || nameTa.trim(),
      price: Math.round(numericPrice),
      category,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-3xl p-5 pb-safe-lg shadow-2xl max-h-[90vh] overflow-y-auto animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300/80 rounded-full mx-auto mb-4 sm:hidden" />
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-slate-900">
            {product ? t.editProduct : t.addProduct}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              {t.tamilName} *
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={nameTa}
              onChange={(e) => setNameTa(e.target.value)}
              placeholder={lang === 'ta' ? 'எ.கா: சிக்கன் பக்கோடா 100g' : 'e.g. சிக்கன் பக்கோடா 100g'}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              {t.englishName}
            </label>
            <input
              type="text"
              maxLength={80}
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder="e.g. Chicken Pakoda 100g"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              {t.priceInr} *
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => adjustPrice(-5)}
                className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-mono text-sm font-semibold active:scale-[0.97]"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="number"
                inputMode="numeric"
                required
                min={0}
                max={100000}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="60"
                className="flex-1 min-h-[48px] px-4 rounded-xl border border-slate-200 font-mono tabular-nums text-xl font-bold text-slate-900 text-center focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
              />
              <button
                type="button"
                onClick={() => adjustPrice(5)}
                className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-mono text-sm font-semibold active:scale-[0.97]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-2 mt-2">
              {[-10, +10, +20, +50].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => adjustPrice(delta)}
                  className="flex-1 min-h-[38px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-mono tabular-nums font-semibold text-slate-700"
                >
                  {delta > 0 ? `+₹${delta}` : `-₹${Math.abs(delta)}`}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              {t.categoryLabel}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {categories.map((cat) => {
                const selected = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium text-left truncate transition-colors ${
                      selected
                        ? 'bg-[#0D6E52] text-white border-[#0D6E52]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {lang === 'ta' ? cat.nameTa : cat.nameEn}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[48px] rounded-xl border border-slate-200 text-slate-700 font-medium text-sm hover:bg-slate-50"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={!valid}
              className="flex-[2] min-h-[48px] rounded-xl bg-[#0D6E52] text-white font-semibold text-sm hover:bg-[#09543E] disabled:opacity-40 active:scale-[0.99] transition-all"
            >
              {t.save}
            </button>
          </div>

          {product && onDelete && (
            <div className="pt-3 border-t border-slate-100">
              {!confirmingDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="w-full min-h-[44px] rounded-xl text-rose-700 hover:bg-rose-50 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{t.deleteProduct}</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-200 text-slate-700 text-sm font-medium"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(product.id);
                      onClose();
                    }}
                    className="flex-1 min-h-[44px] rounded-xl bg-rose-700 text-white text-sm font-semibold hover:bg-rose-800"
                  >
                    {t.confirmDelete}
                  </button>
                </div>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 4. TRANSACTION RECEIPT DETAIL SHEET
// ============================================================================

interface TransactionDetailSheetProps {
  entry: LedgerEntry | null;
  lang: Language;
  onRepeat?: (entry: LedgerEntry) => void;
  onDelete: (entryId: string) => void;
  onClose: () => void;
}

export function TransactionDetailSheet({
  entry,
  lang,
  onRepeat,
  onDelete,
  onClose,
}: TransactionDetailSheetProps) {
  const t = getText(lang);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    setConfirming(false);
  }, [entry]);

  if (!entry) return null;

  const isExpense = entry.type === 'expense';
  const timeStr = new Date(entry.timestamp).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-3xl p-5 pb-safe-lg shadow-2xl max-h-[85vh] overflow-y-auto animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300/80 rounded-full mx-auto mb-4 sm:hidden" />
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <p className="text-xs text-slate-500">
              {isExpense ? t.expense : t.income} · {entry.paymentMode === 'upi' ? t.upi : t.cash} ·{' '}
              {timeStr}
            </p>
            <h3 className="text-lg font-semibold text-slate-900 mt-1">
              {lang === 'ta' ? entry.categoryNameTa : entry.categoryNameEn}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-4">
          <div className="flex items-baseline justify-between mb-4">
            <span className="text-sm text-slate-500">{t.total}</span>
            <span
              className={`text-2xl font-bold font-mono tabular-nums ${
                isExpense ? 'text-rose-700' : 'text-[#0D6E52]'
              }`}
            >
              {isExpense ? '-' : '+'}
              {formatInr(entry.amount)}
            </span>
          </div>

          {entry.items && entry.items.length > 0 && (
            <div className="divide-y divide-slate-100 border-y border-slate-100 py-1 mb-4">
              {entry.items.map((li, idx) => (
                <div key={`${li.itemId}-${idx}`} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">
                      {lang === 'ta' ? li.nameTa : li.nameEn}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {li.qty} × {formatInr(li.unitPrice)}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                    {formatInr(li.unitPrice * li.qty)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {entry.note && (
            <p className="text-sm text-slate-600 bg-slate-50 rounded-xl px-3.5 py-2.5 mb-4">
              {entry.note}
            </p>
          )}

          <div className="space-y-2.5">
            {entry.items && entry.items.length > 0 && onRepeat && (
              <button
                type="button"
                onClick={() => {
                  onRepeat(entry);
                  onClose();
                }}
                className="w-full min-h-[48px] rounded-xl bg-[#0D6E52] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#09543E] active:scale-[0.99]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{t.repeatToBill}</span>
              </button>
            )}

            {!confirming ? (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="w-full min-h-[44px] rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 font-medium text-sm flex items-center justify-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t.delete}</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 text-slate-700 text-sm font-medium"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDelete(entry.id);
                    onClose();
                  }}
                  className="flex-1 min-h-[44px] rounded-xl bg-rose-700 text-white text-sm font-semibold hover:bg-rose-800"
                >
                  {t.confirmDelete}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 6. BILL PREVIEW SHEET (BEFORE SAVING)
// ============================================================================

interface BillPreviewSheetProps {
  open: boolean;
  shopName: string;
  items: BillLineItem[];
  paymentMode: PaymentMode;
  billDateKey?: string;
  lang: Language;
  onChangePaymentMode: (mode: PaymentMode) => void;
  onChangeBillDateKey?: (dateKey: string) => void;
  onAdjustItemQty: (itemId: string, delta: number) => void;
  onConfirmSave: () => void;
  onClose: () => void;
}

export function BillPreviewSheet({
  open,
  shopName,
  items,
  paymentMode,
  billDateKey,
  lang,
  onChangePaymentMode,
  onChangeBillDateKey,
  onAdjustItemQty,
  onConfirmSave,
  onClose,
}: BillPreviewSheetProps) {
  const t = getText(lang);
  const [editMode, setEditMode] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);

  // Always start in clean read-only preview mode whenever opened or closed
  useEffect(() => {
    setEditMode(false);
    setDateOpen(false);
  }, [open]);

  if (!open || items.length === 0) return null;

  const activeDateKey = billDateKey || getTodayDateKey();
  const isBackdated = !isTodayDateKey(activeDateKey);
  const totalCount = items.reduce((sum, li) => sum + li.qty, 0);
  const totalAmount = items.reduce((sum, li) => sum + li.unitPrice * li.qty, 0);
  const nowStr = new Date().toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
  const headerDateLabel = isBackdated ? formatDateKeyShort(activeDateKey, lang) : nowStr;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-3xl p-5 pb-safe-lg shadow-2xl max-h-[88vh] flex flex-col animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300/80 rounded-full mx-auto mb-3 sm:hidden shrink-0" />

        {/* Preview Header with Edit Toggle */}
        <div className="flex items-start justify-between gap-2 pb-3.5 border-b border-dashed border-slate-200 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#0D6E52] flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 truncate">
                {t.previewBill} ·{' '}
                <span className={isBackdated ? 'font-semibold text-amber-700' : ''}>
                  {headerDateLabel}
                </span>
              </p>
              <h3 className="text-base font-bold text-slate-900 truncate">{shopName}</h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              role="switch"
              aria-checked={editMode}
              onClick={() => setEditMode((prev) => !prev)}
              className="min-h-[44px] px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 active:scale-[0.98]"
            >
              <span>{t.backToEdit}</span>
              <span
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                  editMode ? 'bg-[#0D6E52]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
                    editMode ? 'translate-x-[18px]' : 'translate-x-[3px]'
                  }`}
                />
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Receipt Column Header (clean preview mode) */}
        {!editMode && (
          <div className="flex items-center justify-between gap-3 pt-3 pb-1.5 text-xs font-medium text-slate-500 border-b border-slate-100 shrink-0">
            <span className="flex-1">{t.itemCol}</span>
            <span className="w-12 text-center">{t.qtyCol}</span>
            <span className="w-20 text-right">{t.amountCol}</span>
          </div>
        )}

        {/* Itemized Receipt Lines */}
        <div className="overflow-y-auto divide-y divide-slate-100 my-1 flex-1">
          {items.map((li) => (
            <div key={li.itemId} className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {lang === 'ta' ? li.nameTa : li.nameEn}
                </p>
                <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                  {editMode
                    ? `${formatInr(li.unitPrice)} × ${li.qty} = ${formatInr(li.unitPrice * li.qty)}`
                    : formatInr(li.unitPrice)}
                </p>
              </div>

              {editMode ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50">
                    <button
                      type="button"
                      onClick={() => onAdjustItemQty(li.itemId, -1)}
                      aria-label="Decrease"
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-700 hover:bg-slate-200/70 rounded-l-lg"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="min-w-[28px] text-center font-mono tabular-nums text-xs font-bold text-slate-900">
                      {li.qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAdjustItemQty(li.itemId, 1)}
                      aria-label="Increase"
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[#0D6E52] hover:bg-emerald-50 rounded-r-lg"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onAdjustItemQty(li.itemId, -li.qty)}
                    aria-label={t.delete}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <>
                  <span className="w-12 text-center font-mono tabular-nums text-sm font-medium text-slate-700 shrink-0">
                    ×{li.qty}
                  </span>
                  <span className="w-20 text-right text-sm font-bold font-mono tabular-nums text-slate-900 shrink-0">
                    {formatInr(li.unitPrice * li.qty)}
                  </span>
                </>
              )}
            </div>
          ))}
        </div>

        {/* Summary + Payment Mode (editable only in Edit Mode) + Confirm Actions */}
        <div className="pt-3 border-t border-dashed border-slate-200 space-y-3 shrink-0">
          {editMode ? (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => onChangePaymentMode('cash')}
                  className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    paymentMode === 'cash'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Banknote className="w-4 h-4" />
                  <span>{t.cash}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangePaymentMode('upi')}
                  className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    paymentMode === 'upi'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  <span>{t.upi}</span>
                </button>
              </div>
              {onChangeBillDateKey && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-xs text-slate-500">
                      {lang === 'ta' ? 'பில் தேதி' : 'Bill Date'}
                    </span>
                    <EntryDateTrigger
                      dateKey={activeDateKey}
                      open={dateOpen}
                      lang={lang}
                      onToggle={() => setDateOpen((v) => !v)}
                      onResetToday={() => {
                        onChangeBillDateKey(getTodayDateKey());
                        setDateOpen(false);
                      }}
                    />
                  </div>
                  <EntryDatePanel
                    open={dateOpen}
                    dateKey={activeDateKey}
                    lang={lang}
                    onChange={(nextKey) => {
                      onChangeBillDateKey(nextKey);
                      setDateOpen(false);
                    }}
                    onClose={() => setDateOpen(false)}
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 px-0.5">
                <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                  {paymentMode === 'upi' ? (
                    <Smartphone className="w-3.5 h-3.5 text-slate-600" />
                  ) : (
                    <Banknote className="w-3.5 h-3.5 text-slate-600" />
                  )}
                  <span>{paymentMode === 'upi' ? t.upi : t.cash}</span>
                </span>
                {onChangeBillDateKey ? (
                  <EntryDateTrigger
                    dateKey={activeDateKey}
                    open={dateOpen}
                    lang={lang}
                    onToggle={() => setDateOpen((v) => !v)}
                    onResetToday={() => {
                      onChangeBillDateKey(getTodayDateKey());
                      setDateOpen(false);
                    }}
                  />
                ) : (
                  <span>{t.paymentLabel}</span>
                )}
              </div>
              {onChangeBillDateKey && (
                <EntryDatePanel
                  open={dateOpen}
                  dateKey={activeDateKey}
                  lang={lang}
                  onChange={(nextKey) => {
                    onChangeBillDateKey(nextKey);
                    setDateOpen(false);
                  }}
                  onClose={() => setDateOpen(false)}
                />
              )}
            </div>
          )}

          <div className="flex items-baseline justify-between px-0.5">
            <span className="text-sm text-slate-600">
              {t.total} · {totalCount} {t.items}
            </span>
            <span className="text-2xl font-bold font-mono tabular-nums text-[#0D6E52]">
              {formatInr(totalAmount)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold whitespace-nowrap shrink-0"
            >
              {t.close}
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirmSave();
                onClose();
              }}
              className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-sm font-semibold active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <span>
                {t.confirmSaveBill}
                {isBackdated ? ` (${formatEntryDateChip(activeDateKey, lang)})` : ''}
              </span>
              <span className="font-mono tabular-nums">· {formatInr(totalAmount)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}


