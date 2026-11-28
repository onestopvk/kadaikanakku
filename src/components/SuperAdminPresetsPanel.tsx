import React, { useState } from 'react';
import {
  Layers,
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  ArrowLeft,
  Save,
  Tag,
  Package,
  Wallet,
} from 'lucide-react';
import type {
  ExpenseCategory,
  Language,
  ProductCategory,
  ShopPresetTemplate,
} from '../types/shop';
import { formatInr, getText } from '../data/i18n';

interface SuperAdminPresetsPanelProps {
  lang: Language;
  token: string | null;
  presetsList: ShopPresetTemplate[];
  onSavePreset: (
    token: string | null,
    preset: ShopPresetTemplate
  ) => Promise<{ ok: boolean; preset?: ShopPresetTemplate; error?: string }>;
  onDeletePreset: (
    token: string | null,
    type: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onResetDefaults: (token: string | null) => Promise<{ ok: boolean; error?: string }>;
  onNotify: (msg: string) => void;
}

interface DraftProduct {
  id: string;
  nameTa: string;
  nameEn: string;
  price: number;
  category: string;
}

interface PresetDraft {
  isNew: boolean;
  type: string;
  labelTa: string;
  labelEn: string;
  subtitleTa: string;
  subtitleEn: string;
  defaultShopNameTa: string;
  defaultShopNameEn: string;
  categories: ProductCategory[];
  products: DraftProduct[];
  expenseCategories: ExpenseCategory[];
}

function makeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

function createEmptyDraft(): PresetDraft {
  return {
    isNew: true,
    type: '',
    labelTa: '',
    labelEn: '',
    subtitleTa: '',
    subtitleEn: '',
    defaultShopNameTa: '',
    defaultShopNameEn: '',
    categories: [{ id: 'main', nameTa: 'முக்கிய பொருட்கள்', nameEn: 'Main Items' }],
    products: [],
    expenseCategories: [
      { id: 'exp_stock', nameTa: 'சரக்கு கொள்முதல்', nameEn: 'Stock Purchase' },
      { id: 'exp_gas_eb', nameTa: 'கேஸ் & மின்சாரம்', nameEn: 'Gas & EB Bill' },
      { id: 'exp_other', nameTa: 'இதர செலவு', nameEn: 'Other Expense' },
    ],
  };
}

function toDraft(preset: ShopPresetTemplate): PresetDraft {
  return {
    isNew: false,
    type: preset.type,
    labelTa: preset.labelTa,
    labelEn: preset.labelEn,
    subtitleTa: preset.subtitleTa,
    subtitleEn: preset.subtitleEn,
    defaultShopNameTa: preset.defaultShopNameTa,
    defaultShopNameEn: preset.defaultShopNameEn,
    categories: preset.categories.map((c) => ({ ...c })),
    products: preset.products.map((p) => ({ ...p })),
    expenseCategories: preset.expenseCategories.map((e) => ({ ...e })),
  };
}

export function SuperAdminPresetsPanel({
  lang,
  token,
  presetsList,
  onSavePreset,
  onDeletePreset,
  onResetDefaults,
  onNotify,
}: SuperAdminPresetsPanelProps) {
  const t = getText(lang);
  const [draft, setDraft] = useState<PresetDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteType, setConfirmDeleteType] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // Quick-add inline inputs inside editor
  const [newCatTa, setNewCatTa] = useState('');
  const [newCatEn, setNewCatEn] = useState('');

  const [newProdTa, setNewProdTa] = useState('');
  const [newProdEn, setNewProdEn] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdCat, setNewProdCat] = useState('');

  const [newExpTa, setNewExpTa] = useState('');
  const [newExpEn, setNewExpEn] = useState('');

  const openEditor = (preset?: ShopPresetTemplate) => {
    const next = preset ? toDraft(preset) : createEmptyDraft();
    setDraft(next);
    setNewProdCat(next.categories[0]?.id || 'main');
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setError(null);

    const slug = draft.isNew ? makeSlug(draft.type || draft.labelEn || draft.labelTa) : draft.type;
    if (slug.length < 2) {
      setError(
        lang === 'ta'
          ? 'வகை குறியீடு (ID) குறைந்தது 2 ஆங்கில எழுத்துகள் இருக்க வேண்டும்.'
          : 'Category ID must be at least 2 lowercase letters/numbers.'
      );
      return;
    }

    if (!draft.labelTa.trim() && !draft.labelEn.trim()) {
      setError(
        lang === 'ta'
          ? 'தமிழ் அல்லது ஆங்கிலப் பெயரை உள்ளிடவும்.'
          : 'Please enter a Tamil or English category name.'
      );
      return;
    }

    setSaving(true);
    const res = await onSavePreset(token, {
      type: slug,
      labelTa: draft.labelTa.trim() || draft.labelEn.trim(),
      labelEn: draft.labelEn.trim() || draft.labelTa.trim(),
      subtitleTa: draft.subtitleTa.trim() || draft.subtitleEn.trim(),
      subtitleEn: draft.subtitleEn.trim() || draft.subtitleTa.trim(),
      defaultShopNameTa:
        draft.defaultShopNameTa.trim() || draft.labelTa.trim() || draft.labelEn.trim(),
      defaultShopNameEn:
        draft.defaultShopNameEn.trim() || draft.labelEn.trim() || draft.labelTa.trim(),
      categories: draft.categories,
      products: draft.products,
      expenseCategories: draft.expenseCategories,
    });
    setSaving(false);

    if (res.ok) {
      setDraft(null);
      onNotify(
        lang === 'ta'
          ? 'கடை வகை & முன்-அமைப்பு சேமிக்கப்பட்டது'
          : 'Shop category & preset saved'
      );
    } else {
      setError(res.error || 'Failed to save shop preset');
    }
  };

  const handleDelete = async (type: string) => {
    const res = await onDeletePreset(token, type);
    setConfirmDeleteType(null);
    if (res.ok) {
      onNotify(lang === 'ta' ? 'கடை வகை நீக்கப்பட்டது' : 'Shop category deleted');
    } else {
      onNotify(res.error || 'Failed to delete category');
    }
  };

  const handleReset = async () => {
    const res = await onResetDefaults(token);
    setConfirmReset(false);
    if (res.ok) {
      onNotify(
        lang === 'ta'
          ? 'இயல்புநிலை கடை வகைகள் மீட்டமைக்கப்பட்டன'
          : 'Built-in presets restored to defaults'
      );
    } else {
      onNotify(res.error || 'Reset failed');
    }
  };

  // =========================================================================
  // EDITOR MODE (CREATE / EDIT SHOP CATEGORY & ITS PRESETS)
  // =========================================================================
  if (draft) {
    const activeCatId =
      draft.categories.some((c) => c.id === newProdCat)
        ? newProdCat
        : draft.categories[0]?.id || 'main';

    const addProductCategory = () => {
      const ta = newCatTa.trim();
      const en = newCatEn.trim();
      if (!ta && !en) return;
      const baseId = makeSlug(en || ta) || `cat_${Date.now().toString(36)}`;
      const uniqueId = draft.categories.some((c) => c.id === baseId)
        ? `${baseId}_${draft.categories.length + 1}`
        : baseId;
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              categories: [...prev.categories, { id: uniqueId, nameTa: ta || en, nameEn: en || ta }],
            }
          : prev
      );
      setNewCatTa('');
      setNewCatEn('');
    };

    const addPresetProduct = () => {
      const ta = newProdTa.trim();
      const en = newProdEn.trim();
      const priceNum = Number(newProdPrice);
      if ((!ta && !en) || !Number.isFinite(priceNum) || priceNum < 0) return;
      const id = `${makeSlug(draft.type || 'cat') || 'cat'}_${Date.now().toString(36)}`;
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              products: [
                ...prev.products,
                {
                  id,
                  nameTa: ta || en,
                  nameEn: en || ta,
                  price: Math.round(priceNum),
                  category: activeCatId,
                },
              ],
            }
          : prev
      );
      setNewProdTa('');
      setNewProdEn('');
      setNewProdPrice('');
    };

    const addExpenseCategory = () => {
      const ta = newExpTa.trim();
      const en = newExpEn.trim();
      if (!ta && !en) return;
      const id = `exp_${makeSlug(en || ta) || Date.now().toString(36)}`;
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              expenseCategories: [
                ...prev.expenseCategories,
                { id, nameTa: ta || en, nameEn: en || ta },
              ],
            }
          : prev
      );
      setNewExpTa('');
      setNewExpEn('');
    };

    return (
      <form onSubmit={handleSave} className="space-y-4">
        {/* Editor Top Bar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDraft(null)}
              aria-label={t.cancel}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 truncate">
                {draft.isNew ? t.addShopCategory : `${t.editShopCategory} · ${draft.type}`}
              </h3>
              <p className="text-xs text-slate-500">
                {lang === 'ta'
                  ? 'புதிய கடைகள் பதிவு செய்யும்போதும் கடை நிர்வாகிகள் முன்-அமைப்பு மாற்றும்போதும் இது உடனே தோன்றும்.'
                  : 'Changes immediately update Shop Sign Up and Shop Admin preset templates.'}
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-4 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? '...' : t.save}</span>
          </button>
        </div>

        {error && (
          <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
            {error}
          </p>
        )}

        {/* Section 1: Category Identity */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#0D6E52]" />
            <h4 className="text-sm font-bold text-slate-900">
              {lang === 'ta' ? 'கடை வகை விவரங்கள்' : 'Category Details'}
            </h4>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {draft.isNew && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t.categoryIdLabel} *
                </label>
                <input
                  type="text"
                  required
                  value={draft.type}
                  onChange={(e) => setDraft({ ...draft, type: e.target.value })}
                  placeholder="e.g. juice_shop, biryani_stall"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.categoryNameTaLabel} *
              </label>
              <input
                type="text"
                required
                value={draft.labelTa}
                onChange={(e) => setDraft({ ...draft, labelTa: e.target.value })}
                placeholder="எ.கா: ஜூஸ் & ஸ்நாக்ஸ் கடை"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.categoryNameEnLabel} *
              </label>
              <input
                type="text"
                required
                value={draft.labelEn}
                onChange={(e) => setDraft({ ...draft, labelEn: e.target.value })}
                placeholder="e.g. Juice & Snacks Shop"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.subtitleTaLabel}
              </label>
              <input
                type="text"
                value={draft.subtitleTa}
                onChange={(e) => setDraft({ ...draft, subtitleTa: e.target.value })}
                placeholder="எ.கா: பிரெஷ் ஜூஸ், மில்க்ஷேக், சான்ட்விச்"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.subtitleEnLabel}
              </label>
              <input
                type="text"
                value={draft.subtitleEn}
                onChange={(e) => setDraft({ ...draft, subtitleEn: e.target.value })}
                placeholder="e.g. Fresh juice, milkshakes & sandwiches"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.shopNameTaLabel}
              </label>
              <input
                type="text"
                value={draft.defaultShopNameTa}
                onChange={(e) => setDraft({ ...draft, defaultShopNameTa: e.target.value })}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.shopNameEnLabel}
              </label>
              <input
                type="text"
                value={draft.defaultShopNameEn}
                onChange={(e) => setDraft({ ...draft, defaultShopNameEn: e.target.value })}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Product Categories */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#0D6E52]" />
            <h4 className="text-sm font-bold text-slate-900">
              {t.productCategoriesTitle} ({draft.categories.length})
            </h4>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
            {draft.categories.map((cat, idx) => (
              <div key={cat.id} className="p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2">
                <input
                  type="text"
                  value={cat.nameTa}
                  onChange={(e) => {
                    const next = [...draft.categories];
                    next[idx] = { ...cat, nameTa: e.target.value };
                    setDraft({ ...draft, categories: next });
                  }}
                  placeholder={t.tamilName}
                  className="flex-1 min-w-[120px] min-h-[40px] px-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
                />
                <input
                  type="text"
                  value={cat.nameEn}
                  onChange={(e) => {
                    const next = [...draft.categories];
                    next[idx] = { ...cat, nameEn: e.target.value };
                    setDraft({ ...draft, categories: next });
                  }}
                  placeholder={t.englishName}
                  className="flex-1 min-w-[120px] min-h-[40px] px-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
                />
                <button
                  type="button"
                  disabled={draft.categories.length <= 1}
                  onClick={() => {
                    const remaining = draft.categories.filter((c) => c.id !== cat.id);
                    const fallback = remaining[0]?.id || 'main';
                    setDraft({
                      ...draft,
                      categories: remaining,
                      products: draft.products.map((p) =>
                        p.category === cat.id ? { ...p, category: fallback } : p
                      ),
                    });
                  }}
                  aria-label={t.delete}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-rose-700 hover:bg-rose-50 disabled:opacity-30 shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-1">
            <input
              type="text"
              value={newCatTa}
              onChange={(e) => setNewCatTa(e.target.value)}
              placeholder={lang === 'ta' ? 'புதிய பிரிவு (தமிழ்)' : 'New category (Tamil)'}
              className="flex-1 min-w-[120px] min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs sm:text-sm"
            />
            <input
              type="text"
              value={newCatEn}
              onChange={(e) => setNewCatEn(e.target.value)}
              placeholder={lang === 'ta' ? 'பிரிவு (English)' : 'Category (English)'}
              className="flex-1 min-w-[120px] min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs sm:text-sm"
            />
            <button
              type="button"
              onClick={addProductCategory}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 text-[#0D6E52]" />
              <span>{t.apply}</span>
            </button>
          </div>
        </div>

        {/* Section 3: Preset Menu Items & Prices */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-[#0D6E52]" />
            <h4 className="text-sm font-bold text-slate-900">
              {t.presetItemsTitle} ({draft.products.length})
            </h4>
          </div>

          {draft.products.length > 0 && (
            <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
              {draft.products.map((prod, idx) => (
                <div
                  key={prod.id}
                  className="p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                >
                  <input
                    type="text"
                    value={prod.nameTa}
                    onChange={(e) => {
                      const next = [...draft.products];
                      next[idx] = { ...prod, nameTa: e.target.value };
                      setDraft({ ...draft, products: next });
                    }}
                    placeholder={t.tamilName}
                    className="sm:col-span-4 min-h-[40px] px-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
                  />
                  <input
                    type="text"
                    value={prod.nameEn}
                    onChange={(e) => {
                      const next = [...draft.products];
                      next[idx] = { ...prod, nameEn: e.target.value };
                      setDraft({ ...draft, products: next });
                    }}
                    placeholder={t.englishName}
                    className="sm:col-span-3 min-h-[40px] px-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
                  />
                  <select
                    value={prod.category}
                    onChange={(e) => {
                      const next = [...draft.products];
                      next[idx] = { ...prod, category: e.target.value };
                      setDraft({ ...draft, products: next });
                    }}
                    className="sm:col-span-2 min-h-[40px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700"
                  >
                    {draft.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {lang === 'ta' ? c.nameTa : c.nameEn}
                      </option>
                    ))}
                  </select>
                  <div className="sm:col-span-3 flex items-center gap-1.5">
                    <span className="text-xs font-mono text-slate-400">₹</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={100000}
                      value={String(prod.price)}
                      onChange={(e) => {
                        const next = [...draft.products];
                        next[idx] = {
                          ...prod,
                          price: Math.max(0, Math.round(Number(e.target.value) || 0)),
                        };
                        setDraft({ ...draft, products: next });
                      }}
                      className="flex-1 min-w-0 min-h-[40px] px-2.5 rounded-lg border border-slate-200 font-mono tabular-nums text-sm font-bold text-right"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          products: draft.products.filter((p) => p.id !== prod.id),
                        })
                      }
                      aria-label={t.delete}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-rose-700 hover:bg-rose-50 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add New Preset Product Row */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1 items-center">
            <input
              type="text"
              value={newProdTa}
              onChange={(e) => setNewProdTa(e.target.value)}
              placeholder={lang === 'ta' ? 'பொருள் (தமிழ்)' : 'Item (Tamil)'}
              className="sm:col-span-4 min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs sm:text-sm"
            />
            <input
              type="text"
              value={newProdEn}
              onChange={(e) => setNewProdEn(e.target.value)}
              placeholder={lang === 'ta' ? 'பொருள் (English)' : 'Item (English)'}
              className="sm:col-span-3 min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs sm:text-sm"
            />
            <select
              value={activeCatId}
              onChange={(e) => setNewProdCat(e.target.value)}
              className="sm:col-span-2 min-h-[42px] px-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700"
            >
              {draft.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'ta' ? c.nameTa : c.nameEn}
                </option>
              ))}
            </select>
            <div className="sm:col-span-3 flex items-center gap-1.5">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={100000}
                value={newProdPrice}
                onChange={(e) => setNewProdPrice(e.target.value)}
                placeholder="₹"
                className="flex-1 min-w-0 min-h-[42px] px-2.5 rounded-xl border border-slate-200 font-mono tabular-nums text-sm font-bold text-right"
              />
              <button
                type="button"
                onClick={addPresetProduct}
                className="min-h-[42px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.apply}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Section 4: Expense Categories */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[#0D6E52]" />
            <h4 className="text-sm font-bold text-slate-900">
              {t.expenseCategoriesTitle} ({draft.expenseCategories.length})
            </h4>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
            {draft.expenseCategories.map((exp, idx) => (
              <div key={exp.id} className="p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2">
                <input
                  type="text"
                  value={exp.nameTa}
                  onChange={(e) => {
                    const next = [...draft.expenseCategories];
                    next[idx] = { ...exp, nameTa: e.target.value };
                    setDraft({ ...draft, expenseCategories: next });
                  }}
                  placeholder={t.tamilName}
                  className="flex-1 min-w-[120px] min-h-[40px] px-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
                />
                <input
                  type="text"
                  value={exp.nameEn}
                  onChange={(e) => {
                    const next = [...draft.expenseCategories];
                    next[idx] = { ...exp, nameEn: e.target.value };
                    setDraft({ ...draft, expenseCategories: next });
                  }}
                  placeholder={t.englishName}
                  className="flex-1 min-w-[120px] min-h-[40px] px-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
                />
                <button
                  type="button"
                  disabled={draft.expenseCategories.length <= 1}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      expenseCategories: draft.expenseCategories.filter((x) => x.id !== exp.id),
                    })
                  }
                  aria-label={t.delete}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-rose-700 hover:bg-rose-50 disabled:opacity-30 shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-1">
            <input
              type="text"
              value={newExpTa}
              onChange={(e) => setNewExpTa(e.target.value)}
              placeholder={lang === 'ta' ? 'புதிய செலவு வகை (தமிழ்)' : 'New expense (Tamil)'}
              className="flex-1 min-w-[120px] min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs sm:text-sm"
            />
            <input
              type="text"
              value={newExpEn}
              onChange={(e) => setNewExpEn(e.target.value)}
              placeholder={lang === 'ta' ? 'செலவு வகை (English)' : 'Expense (English)'}
              className="flex-1 min-w-[120px] min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs sm:text-sm"
            />
            <button
              type="button"
              onClick={addExpenseCategory}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 text-[#0D6E52]" />
              <span>{t.apply}</span>
            </button>
          </div>
        </div>

        {/* Sticky Bottom Save Action */}
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setDraft(null)}
            className="min-h-[46px] px-4 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[46px] px-5 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? '...' : t.save}</span>
          </button>
        </div>
      </form>
    );
  }

  // =========================================================================
  // LIST MODE: ALL SHOP CATEGORIES & PRESETS
  // =========================================================================
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Layers className="w-5 h-5 text-[#0D6E52] shrink-0" />
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900">{t.presetsTab}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {presetsList.length}{' '}
              {lang === 'ta' ? 'கடை வகைகள் செயலில் உள்ளன' : 'active shop categories'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {confirmReset ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-700"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleReset()}
                className="min-h-[40px] px-3 rounded-xl bg-amber-700 text-white text-xs font-semibold"
              >
                {t.resetDefaultsBtn}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[42px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.resetDefaultsBtn}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => openEditor()}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addShopCategory}</span>
          </button>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-3">
        {presetsList.map((preset) => {
          const isDeleting = confirmDeleteType === preset.type;
          const previewItems = preset.products
            .slice(0, 4)
            .map((p) => `${lang === 'ta' ? p.nameTa : p.nameEn} ${formatInr(p.price)}`)
            .join(' · ');

          return (
            <div
              key={preset.type}
              className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                      {lang === 'ta' ? preset.labelTa : preset.labelEn}
                    </h4>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {lang === 'ta' ? preset.labelEn : preset.labelTa} ·{' '}
                      <span className="font-mono text-slate-400">{preset.type}</span>
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-600">
                  <span className="font-mono font-semibold text-slate-900">
                    {preset.products.length}
                  </span>{' '}
                  {t.items} ·{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {preset.categories.length}
                  </span>{' '}
                  {lang === 'ta' ? 'பிரிவுகள்' : 'categories'} ·{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {preset.expenseCategories.length}
                  </span>{' '}
                  {lang === 'ta' ? 'செலவு வகைகள்' : 'expenses'}
                </p>

                {previewItems && (
                  <p className="text-xs text-slate-500 line-clamp-2 pt-1">{previewItems}</p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEditor(preset)}
                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 hover:border-[#0D6E52] hover:bg-emerald-50/40 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#0D6E52]" />
                  <span>{t.editShopCategory}</span>
                </button>

                {isDeleting ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteType(null)}
                      className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700"
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(preset.type)}
                      className="min-h-[40px] px-3 rounded-xl bg-rose-700 text-white text-xs font-semibold"
                    >
                      {t.delete}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={presetsList.length <= 1}
                    onClick={() => setConfirmDeleteType(preset.type)}
                    aria-label={t.delete}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-rose-700 hover:bg-rose-50 disabled:opacity-30 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
