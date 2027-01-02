import React, { useState, useMemo } from 'react';
import {
  RotateCcw,
  Plus,
  Minus,
  Pencil,
  Check,
  Trash2,
  Banknote,
  Smartphone,
  ShoppingBag,
  Eye,
  ListChecks,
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
  BillPreviewSheet,
  CustomAmountModal,
  ProductEditorModal,
  QuantityPickerSheet,
} from './SheetsAndModals';
import {
  formatEntryDateChip,
  getTodayDateKey,
  isTodayDateKey,
  resolveEntryTimestamp,
} from '../utils/entryDate';
import { EntryDatePanel, EntryDateTrigger } from './EntryDatePicker';

interface CustomLine {
  tempId: string;
  nameTa: string;
  nameEn: string;
  unitPrice: number;
  qty: number;
}

interface BillingViewProps {
  lang: Language;
  shopName: string;
  products: MenuItem[];
  categories: ProductCategory[];
  recentBills: LedgerEntry[];
  defaultPaymentMode: PaymentMode;
  canEditProducts: boolean;
  externalRepeatItems: BillLineItem[] | null;
  onConsumeExternalRepeat: () => void;
  onSaveBill: (items: BillLineItem[], paymentMode: PaymentMode, timestamp?: number) => void;
  onAddProduct: (data: { nameTa: string; nameEn: string; price: number; category: string }) => void;
  onUpdateProduct: (
    productId: string,
    patch: Partial<Pick<MenuItem, 'nameTa' | 'nameEn' | 'price' | 'category'>>
  ) => void;
  onDeleteProduct: (productId: string) => void;
  todoDoneCount?: number;
  todoTotalCount?: number;
  todoAllDone?: boolean;
  onOpenDailyTodo?: () => void;
}

export function BillingView({
  lang,
  shopName,
  products,
  categories,
  recentBills,
  defaultPaymentMode,
  canEditProducts,
  externalRepeatItems,
  onConsumeExternalRepeat,
  onSaveBill,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  todoDoneCount = 0,
  todoTotalCount = 0,
  todoAllDone = false,
  onOpenDailyTodo,
}: BillingViewProps) {
  const t = getText(lang);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [cartQty, setCartQty] = useState<Record<string, number>>({});
  const [customLines, setCustomLines] = useState<CustomLine[]>([]);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(defaultPaymentMode);
  const [billDateKey, setBillDateKey] = useState<string>(() => getTodayDateKey());
  const [desktopDateOpen, setDesktopDateOpen] = useState(false);
  const [mobileDateOpen, setMobileDateOpen] = useState(false);
  const [priceEditMode, setPriceEditMode] = useState(false);

  // Sheet / Modal state
  const [qtyPickerItem, setQtyPickerItem] = useState<MenuItem | null>(null);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<MenuItem | null>(null);
  const [addingProduct, setAddingProduct] = useState(false);

  // Consume external repeat trigger (e.g. from Ledger receipt view)
  React.useEffect(() => {
    if (!externalRepeatItems || externalRepeatItems.length === 0) return;
    loadBillItemsIntoCart(externalRepeatItems);
    onConsumeExternalRepeat();
  }, [externalRepeatItems]); // eslint-disable-line react-hooks/exhaustive-deps

  // Exit edit mode automatically if role cannot edit products
  React.useEffect(() => {
    if (!canEditProducts && priceEditMode) {
      setPriceEditMode(false);
    }
  }, [canEditProducts, priceEditMode]);

  const productMap = useMemo(() => {
    const map = new Map<string, MenuItem>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const loadBillItemsIntoCart = (items: BillLineItem[]) => {
    const nextQty: Record<string, number> = {};
    const nextCustom: CustomLine[] = [];
    for (const li of items) {
      if (productMap.has(li.itemId)) {
        nextQty[li.itemId] = (nextQty[li.itemId] || 0) + li.qty;
      } else {
        nextCustom.push({
          tempId: `rep_${li.itemId}_${Math.random().toString(36).slice(2, 6)}`,
          nameTa: li.nameTa,
          nameEn: li.nameEn,
          unitPrice: li.unitPrice,
          qty: li.qty,
        });
      }
    }
    setCartQty(nextQty);
    setCustomLines(nextCustom);
  };

  const filteredProducts = useMemo(() => {
    const activeOnly = products.filter((p) => p.active !== false);
    if (selectedCategory === 'all') return activeOnly;
    return activeOnly.filter((p) => p.category === selectedCategory);
  }, [products, selectedCategory]);

  const activeBillLines: BillLineItem[] = useMemo(() => {
    const lines: BillLineItem[] = [];
    for (const p of products) {
      const q = cartQty[p.id] || 0;
      if (q > 0) {
        lines.push({
          itemId: p.id,
          nameTa: p.nameTa,
          nameEn: p.nameEn,
          unitPrice: p.price,
          qty: q,
        });
      }
    }
    for (const c of customLines) {
      if (c.qty > 0) {
        lines.push({
          itemId: c.tempId,
          nameTa: c.nameTa,
          nameEn: c.nameEn,
          unitPrice: c.unitPrice,
          qty: c.qty,
        });
      }
    }
    return lines;
  }, [products, cartQty, customLines]);

  const totalCount = useMemo(
    () => activeBillLines.reduce((sum, li) => sum + li.qty, 0),
    [activeBillLines]
  );

  // Close bill preview automatically if all line items are removed while editing
  React.useEffect(() => {
    if (previewOpen && activeBillLines.length === 0) {
      setPreviewOpen(false);
    }
  }, [previewOpen, activeBillLines.length]);

  const totalAmount = useMemo(
    () => activeBillLines.reduce((sum, li) => sum + li.unitPrice * li.qty, 0),
    [activeBillLines]
  );

  const incrementItem = (itemId: string) => {
    setCartQty((prev) => ({ ...prev, [itemId]: (prev[itemId] || 0) + 1 }));
  };

  const decrementItem = (itemId: string) => {
    setCartQty((prev) => {
      const next = (prev[itemId] || 0) - 1;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: next };
    });
  };

  const setItemQty = (itemId: string, qty: number) => {
    setCartQty((prev) => {
      if (qty <= 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: qty };
    });
  };

  const handleClearCart = () => {
    setCartQty({});
    setCustomLines([]);
    setMobileDateOpen(false);
  };

  const handleSave = () => {
    if (activeBillLines.length === 0) return;
    onSaveBill(activeBillLines, paymentMode, resolveEntryTimestamp(billDateKey));
    handleClearCart();
    setBillDateKey(getTodayDateKey());
    setDesktopDateOpen(false);
    setMobileDateOpen(false);
  };

  const isBillBackdated = !isTodayDateKey(billDateKey);

  const handleTogglePriceEdit = () => {
    if (!canEditProducts) return;
    setPriceEditMode((prev) => !prev);
  };

  const lastBill = recentBills[0] || null;

  return (
    <div className="lg:grid lg:grid-cols-12 lg:gap-6 items-start">
      {/* LEFT / MAIN: TILE BILLING PAD */}
      <div
        className={`lg:col-span-8 space-y-4 transition-[padding] duration-150 ${
          activeBillLines.length > 0 ? 'pb-36 md:pb-44 lg:pb-0' : ''
        }`}
      >
        {/* Quick Repeat Strip (Repeat Last + Recent Orders) + Desktop Actions */}
        {((onOpenDailyTodo && !priceEditMode) ||
          canEditProducts ||
          (lastBill && lastBill.items && !priceEditMode)) && (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar min-w-0 flex-1 py-0.5">
              {onOpenDailyTodo && !priceEditMode && (
                <button
                  type="button"
                  onClick={onOpenDailyTodo}
                  className={`hidden md:flex min-h-[38px] px-3.5 rounded-full text-xs font-semibold items-center gap-1.5 active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    todoAllDone && todoTotalCount > 0
                      ? 'bg-[#E8F5F0] text-[#0D6E52]'
                      : 'surface-card hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <ListChecks className="w-3.5 h-3.5 text-[#0D6E52] shrink-0" />
                  <span>{t.dailyTodoTitle}</span>
                  {todoTotalCount > 0 && (
                    <span className="font-mono tabular-nums text-[11px] font-bold text-[#0D6E52]">
                      {todoDoneCount}/{todoTotalCount}
                    </span>
                  )}
                </button>
              )}

              {lastBill && lastBill.items && !priceEditMode && (
                <>
                  <button
                    type="button"
                    onClick={() => loadBillItemsIntoCart(lastBill.items!)}
                    className="min-h-[38px] px-3.5 rounded-full bg-[#E8F5F0] hover:bg-[#D7EEE5] text-[#0D6E52] text-xs font-semibold flex items-center gap-1.5 active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.repeatLast}</span>
                    <span className="font-mono tabular-nums font-bold">
                      {formatInr(lastBill.amount)}
                    </span>
                  </button>
                  {recentBills.slice(1).map((bill) => {
                    const summary = (bill.items || [])
                      .slice(0, 2)
                      .map((i) => `${i.qty}× ${lang === 'ta' ? i.nameTa : i.nameEn}`)
                      .join(', ');
                    const extra = (bill.items?.length || 0) > 2 ? '…' : '';
                    return (
                      <button
                        key={bill.id}
                        type="button"
                        onClick={() => bill.items && loadBillItemsIntoCart(bill.items)}
                        className="min-h-[38px] px-3.5 rounded-full surface-card hover:bg-slate-50 text-xs text-slate-700 flex items-center gap-2 whitespace-nowrap shrink-0 active:scale-[0.97] transition-all cursor-pointer"
                      >
                        <span className="truncate max-w-[150px]">
                          {summary}
                          {extra}
                        </span>
                        <span className="font-mono tabular-nums font-bold text-slate-900">
                          {formatInr(bill.amount)}
                        </span>
                      </button>
                    );
                  })}
                </>
              )}
            </div>

            {/* Desktop only: on mobile edit prices via More → Products & Prices */}
            {canEditProducts && (
              <button
                type="button"
                onClick={handleTogglePriceEdit}
                className={`hidden md:flex min-h-[38px] px-3.5 rounded-full text-xs sm:text-sm font-semibold items-center gap-1.5 active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  priceEditMode
                    ? 'bg-amber-600 text-white shadow-[0_4px_12px_-2px_rgba(217,119,6,0.4)]'
                    : 'surface-card text-slate-700 hover:bg-slate-50'
                }`}
              >
                {priceEditMode ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>{t.doneEditing}</span>
                  </>
                ) : (
                  <>
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{t.editPrices}</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {/* Admin Price-Edit Mode Banner */}
        {priceEditMode && (
          <div className="rounded-2xl bg-amber-50 px-4 py-3 flex items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-amber-950 font-medium leading-snug">
              {lang === 'ta'
                ? 'விலை மாற்ற அல்லது நீக்க எந்தப் பொருளையும் தட்டவும். புதிய பொருள் சேர்க்க "+" தட்டவும்.'
                : 'Tap any product tile to fix its price or delete it. Tap "+" to add a new product.'}
            </p>
            <button
              type="button"
              onClick={() => setAddingProduct(true)}
              className="min-h-[40px] px-3.5 rounded-xl bg-amber-600 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-amber-700 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addProduct}</span>
            </button>
          </div>
        )}

        {/* Full-Width Category Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`min-h-[38px] px-4 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'surface-card text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.all}
          </button>
          {categories.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`min-h-[38px] px-4 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'surface-card text-slate-600 hover:text-slate-900'
                }`}
              >
                {lang === 'ta' ? cat.nameTa : cat.nameEn}
              </button>
            );
          })}
        </div>

        {/* Product Tile Grid — Simple Entry placed FIRST for instant counter access */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
          {priceEditMode ? (
            <button
              type="button"
              onClick={() => setAddingProduct(true)}
              className="min-h-[108px] p-3.5 rounded-2xl border-2 border-dashed border-amber-400 bg-amber-50/60 hover:bg-amber-50 text-amber-800 flex flex-col items-center justify-center gap-1.5 active:scale-[0.97] transition-all cursor-pointer"
            >
              <Plus className="w-6 h-6" />
              <span className="text-xs sm:text-sm font-semibold">{t.addProduct}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCustomModalOpen(true)}
              className="min-h-[112px] p-3.5 rounded-2xl border-2 border-dashed border-[#0D6E52]/35 bg-[#E8F5F0]/60 hover:bg-[#E8F5F0] hover:border-[#0D6E52] text-slate-900 flex flex-col items-center justify-center gap-1 active:scale-[0.97] transition-all cursor-pointer"
            >
              <span className="w-9 h-9 rounded-full bg-white text-[#0D6E52] shadow-[0_1px_2px_rgba(15,23,42,0.06)] flex items-center justify-center mb-0.5">
                <Plus className="w-5 h-5" />
              </span>
              <span className="text-xs sm:text-sm font-bold text-[#0D6E52] leading-snug text-center">
                {t.customAmount}
              </span>
              <span className="text-[11px] text-slate-500">
                {lang === 'ta' ? 'நேரடி தொகை சேர்' : 'Quick ₹ entry'}
              </span>
            </button>
          )}

          {filteredProducts.map((item) => {
              const qty = cartQty[item.id] || 0;
              const isSelected = qty > 0 && !priceEditMode;
              const primaryLabel = lang === 'ta' ? item.nameTa : item.nameEn;
              const secondaryLabel =
                lang === 'ta'
                  ? item.nameEn !== item.nameTa
                    ? item.nameEn
                    : ''
                  : item.nameTa !== item.nameEn
                  ? item.nameTa
                  : '';

              if (priceEditMode) {
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setEditingProduct(item)}
                    className="min-h-[108px] p-3.5 rounded-2xl bg-white ring-1 ring-amber-300 hover:ring-amber-500 shadow-[0_1px_3px_rgba(15,23,42,0.04)] text-left flex flex-col justify-between active:scale-[0.97] transition-all cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2 w-full">
                      <span className="text-sm font-semibold text-slate-900 leading-snug line-clamp-2">
                        {primaryLabel}
                      </span>
                      <Pencil className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    </div>
                    <div className="flex items-baseline justify-between w-full mt-2 pt-2 border-t border-slate-100">
                      <span className="text-base font-extrabold font-mono tabular-nums text-amber-700">
                        {formatInr(item.price)}
                      </span>
                      <span className="text-[11px] font-semibold text-amber-700">
                        {lang === 'ta' ? 'திருத்து' : 'Edit'}
                      </span>
                    </div>
                  </button>
                );
              }

              return (
                <div
                  key={item.id}
                  className={`min-h-[112px] rounded-2xl transition-all flex flex-col justify-between overflow-hidden ${
                    isSelected
                      ? 'bg-[#E8F5F0]/80 ring-2 ring-[#0D6E52] shadow-[0_4px_14px_-4px_rgba(13,110,82,0.28)]'
                      : 'surface-card hover:bg-slate-50/70'
                  }`}
                >
                  {/* Main Tile Tap Area */}
                  <button
                    type="button"
                    onClick={() => incrementItem(item.id)}
                    className="w-full flex-1 p-3.5 text-left flex flex-col justify-between active:scale-[0.97] transition-transform cursor-pointer"
                  >
                    <div className="w-full">
                      <p className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-snug line-clamp-2">
                        {primaryLabel}
                      </p>
                      {secondaryLabel && (
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {secondaryLabel}
                        </p>
                      )}
                    </div>

                    <div className="flex items-baseline justify-between w-full mt-2.5">
                      <span className="text-base font-extrabold font-mono tabular-nums text-[#0D6E52]">
                        {formatInr(item.price)}
                      </span>
                      {qty > 0 && (
                        <span className="text-xs font-mono tabular-nums font-bold text-[#0D6E52] bg-white px-2 py-0.5 rounded-full shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
                          {formatInr(item.price * qty)}
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Inline Quantity Stepper (revealed immediately when selected) */}
                  {qty > 0 && (
                    <div className="flex items-center border-t border-[#0D6E52]/15 bg-white">
                      <button
                        type="button"
                        onClick={() => decrementItem(item.id)}
                        aria-label="Decrease quantity"
                        className="min-h-[40px] flex-1 flex items-center justify-center text-slate-700 hover:bg-slate-100 active:bg-slate-200 transition-colors cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setQtyPickerItem(item)}
                        aria-label={t.qtyPickerTitle}
                        className="min-h-[40px] min-w-[44px] px-2 font-mono tabular-nums text-sm font-extrabold text-[#0D6E52] hover:bg-[#E8F5F0] border-x border-slate-100 cursor-pointer"
                      >
                        {qty}
                      </button>
                      <button
                        type="button"
                        onClick={() => incrementItem(item.id)}
                        aria-label="Increase quantity"
                        className="min-h-[40px] flex-1 flex items-center justify-center text-[#0D6E52] hover:bg-[#E8F5F0] active:bg-[#D7EEE5] transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </div>

      {/* RIGHT: PERSISTENT DESKTOP LIVE BILL SLIP */}
      <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-20">
        <div className="surface-card rounded-3xl p-5">
          <div className="pb-3.5 border-b border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShoppingBag className="w-4 h-4 text-[#0D6E52] shrink-0" />
                <h2 className="text-base font-semibold text-slate-900 truncate">
                  {lang === 'ta' ? 'தற்போதைய பில்' : 'Current Bill'}
                </h2>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <EntryDateTrigger
                  dateKey={billDateKey}
                  open={desktopDateOpen}
                  lang={lang}
                  onToggle={() => setDesktopDateOpen((v) => !v)}
                  onResetToday={() => {
                    setBillDateKey(getTodayDateKey());
                    setDesktopDateOpen(false);
                  }}
                />
                {activeBillLines.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearCart}
                    className="text-xs font-medium text-rose-700 hover:underline flex items-center gap-1 pl-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t.clear}</span>
                  </button>
                )}
              </div>
            </div>
            <EntryDatePanel
              open={desktopDateOpen}
              dateKey={billDateKey}
              lang={lang}
              onChange={(nextKey) => {
                setBillDateKey(nextKey);
                setDesktopDateOpen(false);
              }}
              onClose={() => setDesktopDateOpen(false)}
            />
          </div>

          {activeBillLines.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-500">{t.emptyBillHint}</p>
              {lastBill && lastBill.items && (
                <button
                  type="button"
                  onClick={() => loadBillItemsIntoCart(lastBill.items!)}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-200 hover:border-[#0D6E52] text-xs font-semibold text-slate-800 inline-flex items-center gap-2"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#0D6E52]" />
                  <span>
                    {t.repeatLast} · {formatInr(lastBill.amount)}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto my-2">
                {activeBillLines.map((li) => {
                  const isCustom = customLines.some((c) => c.tempId === li.itemId);
                  return (
                    <div key={li.itemId} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {lang === 'ta' ? li.nameTa : li.nameEn}
                        </p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          {li.qty} × {formatInr(li.unitPrice)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-mono tabular-nums font-semibold text-slate-900">
                          {formatInr(li.unitPrice * li.qty)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (isCustom) {
                              setCustomLines((prev) => prev.filter((c) => c.tempId !== li.itemId));
                            } else {
                              setItemQty(li.itemId, 0);
                            }
                          }}
                          aria-label={t.delete}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Cash / UPI Toggle */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl mt-3">
                <button
                  type="button"
                  onClick={() => setPaymentMode('cash')}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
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
                  onClick={() => setPaymentMode('upi')}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    paymentMode === 'upi'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  <span>{t.upi}</span>
                </button>
              </div>

              <div className="flex items-baseline justify-between mt-4 mb-3">
                <span className="text-sm text-slate-500">
                  {totalCount} {t.items}
                </span>
                <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {formatInr(totalAmount)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewOpen(true)}
                  className="min-h-[50px] px-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 font-semibold text-xs sm:text-sm active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Eye className="w-4 h-4" />
                  <span>{t.previewBill}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="flex-1 min-h-[50px] rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white font-semibold text-sm active:scale-[0.99] transition-all flex items-center justify-center gap-1.5"
                >
                  <span>
                    {t.saveBill}
                    {isBillBackdated ? ` (${formatEntryDateChip(billDateKey, lang)})` : ''}
                  </span>
                  <span className="font-mono tabular-nums">· {formatInr(totalAmount)}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </aside>

      {/* MOBILE / TABLET STICKY BILL TRAY (appears above bottom tab bar only when items are selected) */}
      {activeBillLines.length > 0 && (
        <div className="lg:hidden fixed bottom-[calc(74px+env(safe-area-inset-bottom,0px))] md:bottom-4 left-0 right-0 z-30 px-3 pb-1 pointer-events-none">
          <div className="max-w-lg mx-auto bg-slate-900/95 backdrop-blur-md text-white rounded-3xl p-3.5 shadow-[0_16px_40px_-8px_rgba(15,23,42,0.42)] pointer-events-auto border border-white/10">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="min-w-0">
                <p className="text-[11px] text-slate-300 truncate">
                  {totalCount} {t.items} ·{' '}
                  {activeBillLines
                    .slice(0, 2)
                    .map((i) => `${i.qty}× ${lang === 'ta' ? i.nameTa : i.nameEn}`)
                    .join(', ')}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <EntryDateTrigger
                  dateKey={billDateKey}
                  open={mobileDateOpen}
                  lang={lang}
                  variant="dark"
                  compactIconWhenToday
                  onToggle={() => setMobileDateOpen((v) => !v)}
                  onResetToday={() => {
                    setBillDateKey(getTodayDateKey());
                    setMobileDateOpen(false);
                  }}
                />
                <button
                  type="button"
                  onClick={() => setPaymentMode(paymentMode === 'cash' ? 'upi' : 'cash')}
                  className="min-h-[32px] px-2.5 rounded-lg bg-slate-800 text-slate-100 text-xs font-medium flex items-center gap-1"
                >
                  {paymentMode === 'cash' ? (
                    <Banknote className="w-3.5 h-3.5" />
                  ) : (
                    <Smartphone className="w-3.5 h-3.5" />
                  )}
                  <span>{paymentMode === 'cash' ? t.cash : t.upi}</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearCart}
                  aria-label={t.clear}
                  className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:text-white"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <EntryDatePanel
              open={mobileDateOpen}
              dateKey={billDateKey}
              lang={lang}
              variant="dark"
              onChange={(nextKey) => {
                setBillDateKey(nextKey);
                setMobileDateOpen(false);
              }}
              onClose={() => setMobileDateOpen(false)}
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="min-h-[46px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform whitespace-nowrap shrink-0"
              >
                <Eye className="w-4 h-4" />
                <span>{t.previewBill}</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="flex-1 min-h-[46px] rounded-xl bg-[#0D6E52] hover:bg-[#0f7e5e] text-white font-semibold text-sm flex items-center justify-between px-4 active:scale-[0.98] transition-transform gap-2"
              >
                <span className="truncate">
                  {t.saveBill}
                  {isBillBackdated ? ` · ${formatEntryDateChip(billDateKey, lang)}` : ''}
                </span>
                <span className="text-base font-bold font-mono tabular-nums shrink-0">
                  {formatInr(totalAmount)}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHEETS & MODALS */}
      <QuantityPickerSheet
        item={qtyPickerItem}
        currentQty={qtyPickerItem ? cartQty[qtyPickerItem.id] || 0 : 0}
        lang={lang}
        onSelect={(qty) => qtyPickerItem && setItemQty(qtyPickerItem.id, qty)}
        onClose={() => setQtyPickerItem(null)}
      />

      <CustomAmountModal
        open={customModalOpen}
        lang={lang}
        paymentMode={paymentMode}
        dateKey={billDateKey}
        hasExistingCartItems={activeBillLines.length > 0}
        onAdd={(nameTa, nameEn, amount, chosenMode, chosenDateKey) => {
          setPaymentMode(chosenMode);
          setBillDateKey(chosenDateKey);
          setCustomLines((prev) => [
            ...prev,
            {
              tempId: `custom_${Date.now().toString(36)}`,
              nameTa,
              nameEn,
              unitPrice: amount,
              qty: 1,
            },
          ]);
        }}
        onQuickSave={(nameTa, nameEn, amount, chosenMode, chosenDateKey) => {
          setPaymentMode(chosenMode);
          onSaveBill(
            [
              {
                itemId: `custom_${Date.now().toString(36)}`,
                nameTa,
                nameEn,
                unitPrice: amount,
                qty: 1,
              },
            ],
            chosenMode,
            resolveEntryTimestamp(chosenDateKey)
          );
          setBillDateKey(getTodayDateKey());
        }}
        onClose={() => setCustomModalOpen(false)}
      />

      <ProductEditorModal
        open={Boolean(editingProduct) || addingProduct}
        product={editingProduct}
        categories={categories}
        lang={lang}
        onSave={(data) => {
          if (editingProduct) {
            onUpdateProduct(editingProduct.id, data);
          } else {
            onAddProduct(data);
          }
        }}
        onDelete={
          editingProduct
            ? (id) => {
                onDeleteProduct(id);
                setItemQty(id, 0);
              }
            : undefined
        }
        onClose={() => {
          setEditingProduct(null);
          setAddingProduct(false);
        }}
      />
      <BillPreviewSheet
        open={previewOpen}
        shopName={shopName}
        items={activeBillLines}
        paymentMode={paymentMode}
        billDateKey={billDateKey}
        lang={lang}
        onChangePaymentMode={setPaymentMode}
        onChangeBillDateKey={setBillDateKey}
        onAdjustItemQty={(itemId, delta) => {
          const isCustom = customLines.some((c) => c.tempId === itemId);
          if (isCustom) {
            setCustomLines((prev) =>
              prev
                .map((c) => (c.tempId === itemId ? { ...c, qty: c.qty + delta } : c))
                .filter((c) => c.qty > 0)
            );
          } else {
            const cur = cartQty[itemId] || 0;
            setItemQty(itemId, Math.max(0, cur + delta));
          }
        }}
        onConfirmSave={handleSave}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}
