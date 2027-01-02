import React, { useState, useMemo, useRef } from 'react';
import {
  ShieldCheck,
  Plus,
  Pencil,
  Trash2,
  Search,
  Cloud,
  CloudUpload,
  CloudDownload,
  Download,
  Upload,
  Check,
  Store,
  KeyRound,
  RefreshCw,
  HardDrive,
  Tag,
  RotateCcw,
  ListChecks,
} from 'lucide-react';
import { SurfaceCard } from './ui';
import { ChecklistSettingsPanel } from './ChecklistSettingsPanel';
import type {
  DailyTodoItem,
  DailyTodoPhase,
  ExpenseCategory,
  Language,
  MenuItem,
  PaymentMode,
  ProductCategory,
  ShopPresetTemplate,
  ShopProfile,
  ShopType,
  SyncStatusInfo,
  UserAccount,
  ShopContact,
} from '../types/shop';
import type { ContactInput } from '../hooks/useShopGenericTable';
import { formatInr, getText } from '../data/i18n';
import { ProductEditorModal } from './SheetsAndModals';
import { ShopStaffPanel } from './ShopStaffPanel';
import { ContactsView } from './ContactsView';
import { DefaultScreenCard } from './DefaultScreenCard';
import { AppBrandingCard } from './AppBrandingCard';
import { SimpleModeCard } from './SimpleModeCard';
import { ApkDownloadCard } from './ApkDownloadCard';
import type { DefaultScreenId } from '../hooks/useDefaultScreen';

interface ShopAdminViewProps {
  lang: Language;
  user: UserAccount;
  token: string | null;
  profile: ShopProfile;
  products: MenuItem[];
  categories: ProductCategory[];
  expenseCategories: ExpenseCategory[];
  entriesCount: number;
  presetsList: ShopPresetTemplate[];
  presetsMap: Record<string, ShopPresetTemplate>;
  syncInfo: SyncStatusInfo;
  syncBusy: boolean;
  syncMessage: string | null;
  lastSyncedAt: number | null;
  pendingSyncCount: number;
  onAddProduct: (data: { nameTa: string; nameEn: string; price: number; category: string }) => void;
  onUpdateProduct: (
    productId: string,
    patch: Partial<Pick<MenuItem, 'nameTa' | 'nameEn' | 'price' | 'category'>>
  ) => void;
  onDeleteProduct: (productId: string) => void;
  onAddProductCategory: (input: { nameTa: string; nameEn: string }) => ProductCategory | null;
  onUpdateProductCategory: (id: string, patch: { nameTa?: string; nameEn?: string }) => void;
  onDeleteProductCategory: (id: string) => void;
  onResetProductCategories: () => void;
  onAddExpenseCategory: (input: { nameTa: string; nameEn: string }) => ExpenseCategory | null;
  onUpdateExpenseCategory: (id: string, patch: { nameTa?: string; nameEn?: string }) => void;
  onDeleteExpenseCategory: (id: string) => void;
  onResetExpenseCategories: () => void;
  onUpdateProfile: (
    patch: Partial<
      Pick<
        ShopProfile,
        | 'shopNameTa'
        | 'shopNameEn'
        | 'defaultPaymentMode'
        | 'autoSync'
        | 'logoDataUrl'
        | 'iconPreset'
        | 'iconColor'
        | 'mobileAppIcon'
      >
    >
  ) => void;
  onApplyPreset: (shopType: ShopType, mode: 'replace' | 'append') => void;
  onBackupToCloud: () => Promise<{ ok: boolean; message: string }>;
  onRestoreFromCloud: () => Promise<{ ok: boolean; message: string }>;
  onRefreshSyncStatus: () => Promise<SyncStatusInfo | null>;
  onExportJson: () => string;
  onImportJson: (text: string) => { ok: boolean; error?: string };
  onChangePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  contacts: ShopContact[];
  onAddContact: (input: ContactInput) => ShopContact | null;
  onUpdateContact: (id: string, patch: Partial<ContactInput>) => void;
  onToggleContactPin: (id: string) => void;
  onDeleteContact: (id: string) => void;
  todos: DailyTodoItem[];
  onAddTodo: (text: string, phase: DailyTodoPhase) => void;
  onUpdateTodo: (id: string, patch: { text?: string; phase?: DailyTodoPhase }) => void;
  onDeleteTodo: (id: string) => void;
  onResetTodosToday: (phase?: DailyTodoPhase) => void;
  localTodosCount: number;
  onOpenLocalBackup: () => void;
  defaultScreen: DefaultScreenId;
  onChangeDefaultScreen: (screen: DefaultScreenId) => void;
  simpleMode: boolean;
  onChangeSimpleMode: (enabled: boolean) => void;
  activeSection?: AdminSection;
  onChangeSection?: (section: AdminSection) => void;
  onNotify: (msg: string) => void;
}

export type AdminSection =
  | 'products'
  | 'expense_categories'
  | 'checklist'
  | 'staff'
  | 'contacts'
  | 'presets'
  | 'sync';

export function ShopAdminView({
  lang,
  user,
  token,
  profile,
  products,
  categories,
  expenseCategories,
  entriesCount,
  presetsList,
  presetsMap,
  syncInfo,
  syncBusy,
  syncMessage,
  lastSyncedAt,
  pendingSyncCount,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onAddProductCategory,
  onUpdateProductCategory,
  onDeleteProductCategory,
  onResetProductCategories,
  onAddExpenseCategory,
  onUpdateExpenseCategory,
  onDeleteExpenseCategory,
  onResetExpenseCategories,
  onUpdateProfile,
  onApplyPreset,
  onBackupToCloud,
  onRestoreFromCloud,
  onRefreshSyncStatus,
  onExportJson,
  onImportJson,
  onChangePassword,
  contacts,
  onAddContact,
  onUpdateContact,
  onToggleContactPin,
  onDeleteContact,
  todos,
  onAddTodo,
  onUpdateTodo,
  onDeleteTodo,
  onResetTodosToday,
  localTodosCount,
  onOpenLocalBackup,
  defaultScreen,
  onChangeDefaultScreen,
  simpleMode,
  onChangeSimpleMode,
  activeSection,
  onChangeSection,
  onNotify,
}: ShopAdminViewProps) {
  const t = getText(lang);

  const [internalSection, setInternalSection] = useState<AdminSection>(() =>
    simpleMode ? 'presets' : 'products'
  );
  const section = activeSection ?? internalSection;
  const setSection = (next: AdminSection) => {
    setInternalSection(next);
    onChangeSection?.(next);
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCat, setFilterCat] = useState<string>('all');
  const [editingProduct, setEditingProduct] = useState<MenuItem | null>(null);
  const [addingProduct, setAddingProduct] = useState(false);
  const [inlinePriceDrafts, setInlinePriceDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Expense category management state
  const [newExpCatTa, setNewExpCatTa] = useState('');
  const [newExpCatEn, setNewExpCatEn] = useState('');
  const [editingExpCatId, setEditingExpCatId] = useState<string | null>(null);
  const [editExpCatTa, setEditExpCatTa] = useState('');
  const [editExpCatEn, setEditExpCatEn] = useState('');
  const [confirmDeleteExpCatId, setConfirmDeleteExpCatId] = useState<string | null>(null);
  const [confirmResetExpCats, setConfirmResetExpCats] = useState(false);

  // Selling item (bill/product) category management state
  const [prodCatsOpen, setProdCatsOpen] = useState(false);
  const [newProdCatTa, setNewProdCatTa] = useState('');
  const [newProdCatEn, setNewProdCatEn] = useState('');
  const [editingProdCatId, setEditingProdCatId] = useState<string | null>(null);
  const [editProdCatTa, setEditProdCatTa] = useState('');
  const [editProdCatEn, setEditProdCatEn] = useState('');
  const [confirmDeleteProdCatId, setConfirmDeleteProdCatId] = useState<string | null>(null);
  const [confirmResetProdCats, setConfirmResetProdCats] = useState(false);

  const [pendingPreset, setPendingPreset] = useState<ShopType | null>(null);
  const [shopNameTa, setShopNameTa] = useState(profile.shopNameTa);
  const [shopNameEn, setShopNameEn] = useState(profile.shopNameEn);

  // Change password state
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passMsg, setPassMsg] = useState<string | null>(null);
  const [passBusy, setPassBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    setShopNameTa(profile.shopNameTa);
    setShopNameEn(profile.shopNameEn);
  }, [profile.shopNameTa, profile.shopNameEn]);

  React.useEffect(() => {
    if (simpleMode && section === 'products') {
      setSection('presets');
    }
  }, [simpleMode, section]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (filterCat !== 'all' && p.category !== filterCat) return false;
      if (!q) return true;
      return (
        p.nameTa.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        String(p.price).includes(q)
      );
    });
  }, [products, searchQuery, filterCat]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.id, lang === 'ta' ? c.nameTa : c.nameEn);
    }
    return map;
  }, [categories, lang]);

  const handleQuickPriceCommit = (item: MenuItem) => {
    const raw = inlinePriceDrafts[item.id];
    if (raw === undefined) return;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed !== item.price) {
      onUpdateProduct(item.id, { price: Math.round(parsed) });
      onNotify(
        lang === 'ta'
          ? `${item.nameTa} விலை ${formatInr(Math.round(parsed))} என மாற்றப்பட்டது`
          : `Updated ${item.nameEn} price to ${formatInr(Math.round(parsed))}`
      );
    }
    setInlinePriceDrafts((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
  };

  const handleSaveShopNames = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      shopNameTa: shopNameTa.trim() || profile.shopNameTa,
      shopNameEn: shopNameEn.trim() || profile.shopNameEn,
    });
    onNotify(lang === 'ta' ? 'கடை பெயர் சேமிக்கப்பட்டது' : 'Shop name updated');
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg(null);
    if (newPass.trim().length < 6) {
      setPassMsg(lang === 'ta' ? 'குறைந்தது 6 எழுத்துகள் தேவை' : 'Use at least 6 characters');
      return;
    }
    setPassBusy(true);
    const res = await onChangePassword(curPass, newPass);
    setPassBusy(false);
    if (res.ok) {
      setCurPass('');
      setNewPass('');
      setPassMsg(lang === 'ta' ? 'கடவுச்சொல் மாற்றப்பட்டது' : 'Password updated');
    } else {
      setPassMsg(res.error || 'Failed to update password');
    }
  };

  const handleDownloadJson = () => {
    const content = onExportJson();
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kadai-kanakku-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(lang === 'ta' ? 'JSON பேக்கப் பதிவிறக்கப்பட்டது' : 'JSON backup downloaded');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = onImportJson(text);
      if (res.ok) {
        onNotify(lang === 'ta' ? 'பேக்கப் மீட்டெடுக்கப்பட்டது' : 'Backup restored successfully');
      } else {
        onNotify(res.error || 'Import failed');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const adminTabs: Array<{ id: AdminSection; label: string }> = [
    ...(!simpleMode
      ? [{ id: 'products' as AdminSection, label: lang === 'ta' ? 'பொருட்கள் & விலை' : 'Products' }]
      : []),
    { id: 'expense_categories', label: lang === 'ta' ? 'செலவு வகைகள்' : 'Expense Categories' },
    { id: 'checklist', label: lang === 'ta' ? 'பட்டியல்' : 'Checklist' },
    { id: 'staff', label: t.staffOtpTab },
    { id: 'contacts', label: t.contactsTitle },
    { id: 'presets', label: lang === 'ta' ? 'கடை & அமைப்பு' : 'Shop & Settings' },
    { id: 'sync', label: lang === 'ta' ? 'சின்க் & பேக்கப்' : 'Sync & Backup' },
  ];

  return (
    <div className="space-y-4">
      {/* Desktop Identity + Pill Sub-Navigation (mobile jumps directly from More Hub) */}
      <SurfaceCard className="hidden md:flex flex-wrap items-center justify-between gap-3 rounded-3xl">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#E8F5F0] text-[#0D6E52] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 leading-snug">{t.adminTitle}</h2>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              {user.name} · {user.email} · {products.length} {t.items}
            </p>
          </div>
        </div>
      </SurfaceCard>

      {/* DESKTOP: Clean Pill Sub-Navigation */}
      <div className="hidden md:flex items-center gap-1.5 p-1.5 bg-slate-200/70 rounded-2xl overflow-x-auto no-scrollbar">
        {adminTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`flex-1 min-h-[40px] px-3 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
              section === tab.id
                ? 'bg-white text-[#0D6E52] shadow-[0_1px_3px_rgba(15,23,42,0.1)]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SECTION CONTENT */}
      <div className="space-y-4">

      {/* TAB: DAILY CHECKLIST EDITOR (ADD / MODIFY / DELETE) */}
      {section === 'checklist' && (
        <ChecklistSettingsPanel
          lang={lang}
          items={todos}
          onAdd={onAddTodo}
          onUpdate={onUpdateTodo}
          onDelete={onDeleteTodo}
          onResetToday={onResetTodosToday}
          onNotify={onNotify}
        />
      )}

      {/* TAB: EXPENSE CATEGORIES MANAGEMENT (ADD / EDIT / DELETE) */}
      {section === 'expense_categories' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newExpCatTa.trim() && !newExpCatEn.trim()) return;
              const created = onAddExpenseCategory({
                nameTa: newExpCatTa.trim(),
                nameEn: newExpCatEn.trim(),
              });
              if (created) {
                setNewExpCatTa('');
                setNewExpCatEn('');
                onNotify(
                  lang === 'ta'
                    ? 'புதிய செலவு வகை சேர்க்கப்பட்டது'
                    : 'Expense category added'
                );
              }
            }}
            className="surface-card rounded-3xl p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#0D6E52]" />
                <h3 className="text-base font-semibold text-slate-900">
                  {lang === 'ta' ? 'செலவு வகைகள் நிர்வாகம்' : 'Manage Expense Categories'}
                </h3>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {expenseCategories.length} {lang === 'ta' ? 'வகைகள்' : 'categories'}
              </span>
            </div>

            <div className="grid sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                maxLength={80}
                value={newExpCatTa}
                onChange={(e) => setNewExpCatTa(e.target.value)}
                placeholder={lang === 'ta' ? 'தமிழ் பெயர் (எ.கா. தண்ணீர் கேன்)' : 'Tamil name (optional)'}
                className="sm:col-span-5 min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
              />
              <input
                type="text"
                maxLength={80}
                value={newExpCatEn}
                onChange={(e) => setNewExpCatEn(e.target.value)}
                placeholder={lang === 'ta' ? 'English name (விருப்பம்)' : 'English name (e.g. Water Can)'}
                className="sm:col-span-5 min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
              />
              <button
                type="submit"
                disabled={!newExpCatTa.trim() && !newExpCatEn.trim()}
                className="sm:col-span-2 min-h-[44px] px-4 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === 'ta' ? 'சேர்' : 'Add'}</span>
              </button>
            </div>
          </form>

          <div className="surface-card rounded-3xl divide-y divide-slate-100 overflow-hidden">
            {expenseCategories.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2">
                <p className="text-sm font-medium text-slate-600">
                  {lang === 'ta' ? 'செலவு வகைகள் எதுவும் இல்லை' : 'No expense categories configured'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onResetExpenseCategories();
                    onNotify(
                      lang === 'ta'
                        ? 'முன்-அமைப்பு செலவு வகைகள் மீட்டமைக்கப்பட்டன'
                        : 'Default expense categories restored'
                    );
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{lang === 'ta' ? 'இயல்பு வகைகளை ஏற்று' : 'Restore Default Categories'}</span>
                </button>
              </div>
            ) : (
              expenseCategories.map((cat) => {
                const isEditing = editingExpCatId === cat.id;
                const isConfirmDel = confirmDeleteExpCatId === cat.id;

                if (isEditing) {
                  return (
                    <div key={cat.id} className="p-3.5 sm:px-4 bg-emerald-50/40 space-y-2.5">
                      <div className="grid sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          maxLength={80}
                          value={editExpCatTa}
                          onChange={(e) => setEditExpCatTa(e.target.value)}
                          placeholder={lang === 'ta' ? 'தமிழ் பெயர்' : 'Tamil name'}
                          className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                        />
                        <input
                          type="text"
                          maxLength={80}
                          value={editExpCatEn}
                          onChange={(e) => setEditExpCatEn(e.target.value)}
                          placeholder={lang === 'ta' ? 'English name' : 'English name'}
                          className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingExpCatId(null)}
                          className="min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                        >
                          {t.cancel}
                        </button>
                        <button
                          type="button"
                          disabled={!editExpCatTa.trim() && !editExpCatEn.trim()}
                          onClick={() => {
                            onUpdateExpenseCategory(cat.id, {
                              nameTa: editExpCatTa.trim(),
                              nameEn: editExpCatEn.trim(),
                            });
                            setEditingExpCatId(null);
                            onNotify(
                              lang === 'ta'
                                ? 'செலவு வகை புதுப்பிக்கப்பட்டது'
                                : 'Expense category updated'
                            );
                          }}
                          className="min-h-[38px] px-3.5 rounded-lg bg-[#0D6E52] hover:bg-[#09543E] text-white text-xs font-semibold disabled:opacity-40 inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{t.save}</span>
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={cat.id}
                    className="p-3.5 sm:px-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 truncate">{cat.nameTa}</p>
                      {cat.nameEn !== cat.nameTa && (
                        <p className="text-xs text-slate-500 truncate mt-0.5">{cat.nameEn}</p>
                      )}
                    </div>

                    {isConfirmDel ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteExpCatId(null)}
                          className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
                        >
                          {t.cancel}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteExpenseCategory(cat.id);
                            setConfirmDeleteExpCatId(null);
                            onNotify(
                              lang === 'ta'
                                ? `${cat.nameTa} நீக்கப்பட்டது`
                                : `Deleted ${cat.nameEn}`
                            );
                          }}
                          className="min-h-[38px] px-3 rounded-lg bg-rose-700 text-white text-xs font-semibold"
                        >
                          {t.delete}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteExpCatId(null);
                            setEditingExpCatId(cat.id);
                            setEditExpCatTa(cat.nameTa);
                            setEditExpCatEn(cat.nameEn);
                          }}
                          aria-label={lang === 'ta' ? 'வகை திருத்து' : 'Edit category'}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExpCatId(null);
                            setConfirmDeleteExpCatId(cat.id);
                          }}
                          aria-label={lang === 'ta' ? 'வகை நீக்கு' : 'Delete category'}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {expenseCategories.length > 0 && (
            <div className="flex justify-end">
              {confirmResetExpCats ? (
                <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
                  <span className="text-xs text-slate-700">
                    {lang === 'ta'
                      ? 'இயல்பு செலவு வகைகளை மீட்டமைக்கவா?'
                      : 'Reset expense categories to preset defaults?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmResetExpCats(false)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetExpenseCategories();
                      setConfirmResetExpCats(false);
                      onNotify(
                        lang === 'ta'
                          ? 'இயல்பு செலவு வகைகள் மீட்டமைக்கப்பட்டன'
                          : 'Default expense categories restored'
                      );
                    }}
                    className="min-h-[34px] px-3 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                  >
                    {lang === 'ta' ? 'மீட்டமை' : 'Reset'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmResetExpCats(true)}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{lang === 'ta' ? 'இயல்பு வகைகளை மீட்டமை' : 'Reset Preset Defaults'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB: STAFF & OTP MANAGEMENT */}
      {section === 'staff' && (
        <ShopStaffPanel
          lang={lang}
          shopName={lang === 'ta' ? profile.shopNameTa : profile.shopNameEn}
          token={token}
          onNotify={onNotify}
        />
      )}

      {/* TAB: IMPORTANT CONTACTS (LOCAL DEVICE STORAGE) */}
      {section === 'contacts' && (
        <ContactsView
          lang={lang}
          contacts={contacts}
          onAddContact={onAddContact}
          onUpdateContact={onUpdateContact}
          onTogglePin={onToggleContactPin}
          onDeleteContact={onDeleteContact}
          onOpenLocalBackup={onOpenLocalBackup}
          onNotify={onNotify}
        />
      )}

      {/* TAB: LOCAL PRODUCT CATALOG */}
      {section === 'products' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchProducts}
                className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
              />
            </div>

            <button
              type="button"
              onClick={() => setAddingProduct(true)}
              className="min-h-[46px] px-4 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addProduct}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setFilterCat('all')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  filterCat === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                {t.all} ({products.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFilterCat(cat.id)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    filterCat === cat.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  {lang === 'ta' ? cat.nameTa : cat.nameEn}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setProdCatsOpen((v) => !v)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                prodCatsOpen
                  ? 'bg-[#E8F5F0] text-[#0D6E52] ring-1 ring-[#0D6E52]/30'
                  : 'surface-card text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>{lang === 'ta' ? 'பிரிவுகள்' : 'Categories'}</span>
            </button>
          </div>

          {prodCatsOpen && (
            <SurfaceCard className="rounded-3xl space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-[#0D6E52]" />
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    {lang === 'ta' ? 'பொருள் பிரிவுகள் நிர்வாகம்' : 'Manage Selling Item Categories'}
                  </h3>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {categories.length}
                </span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newProdCatTa.trim() && !newProdCatEn.trim()) return;
                  const created = onAddProductCategory({
                    nameTa: newProdCatTa.trim(),
                    nameEn: newProdCatEn.trim(),
                  });
                  if (created) {
                    setNewProdCatTa('');
                    setNewProdCatEn('');
                    onNotify(
                      lang === 'ta'
                        ? 'புதிய பொருள் பிரிவு சேர்க்கப்பட்டது'
                        : 'Item category added'
                    );
                  }
                }}
                className="grid sm:grid-cols-12 gap-2"
              >
                <input
                  type="text"
                  maxLength={80}
                  value={newProdCatTa}
                  onChange={(e) => setNewProdCatTa(e.target.value)}
                  placeholder={lang === 'ta' ? 'தமிழ் பெயர் (எ.கா. ஜூஸ்)' : 'Tamil name (optional)'}
                  className="sm:col-span-5 min-h-[42px] px-3.5 rounded-xl bg-slate-100/80 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30"
                />
                <input
                  type="text"
                  maxLength={80}
                  value={newProdCatEn}
                  onChange={(e) => setNewProdCatEn(e.target.value)}
                  placeholder={lang === 'ta' ? 'English name (விருப்பம்)' : 'English name (e.g. Juices)'}
                  className="sm:col-span-5 min-h-[42px] px-3.5 rounded-xl bg-slate-100/80 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30"
                />
                <button
                  type="submit"
                  disabled={!newProdCatTa.trim() && !newProdCatEn.trim()}
                  className="sm:col-span-2 min-h-[42px] px-3 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{lang === 'ta' ? 'சேர்' : 'Add'}</span>
                </button>
              </form>

              <div className="divide-y divide-slate-100 rounded-2xl bg-slate-50/70 overflow-hidden">
                {categories.map((cat) => {
                  const isEditing = editingProdCatId === cat.id;
                  const isConfirmDel = confirmDeleteProdCatId === cat.id;
                  const itemCount = products.filter((p) => p.category === cat.id).length;

                  if (isEditing) {
                    return (
                      <div key={cat.id} className="p-3 bg-white space-y-2.5">
                        <div className="grid sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            maxLength={80}
                            value={editProdCatTa}
                            onChange={(e) => setEditProdCatTa(e.target.value)}
                            placeholder={t.tamilName}
                            className="w-full min-h-[40px] px-3 rounded-xl bg-slate-100/80 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30"
                          />
                          <input
                            type="text"
                            maxLength={80}
                            value={editProdCatEn}
                            onChange={(e) => setEditProdCatEn(e.target.value)}
                            placeholder={t.englishName}
                            className="w-full min-h-[40px] px-3 rounded-xl bg-slate-100/80 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingProdCatId(null)}
                            className="min-h-[34px] px-3 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            {t.cancel}
                          </button>
                          <button
                            type="button"
                            disabled={!editProdCatTa.trim() && !editProdCatEn.trim()}
                            onClick={() => {
                              onUpdateProductCategory(cat.id, {
                                nameTa: editProdCatTa.trim(),
                                nameEn: editProdCatEn.trim(),
                              });
                              setEditingProdCatId(null);
                              onNotify(
                                lang === 'ta'
                                  ? 'பொருள் பிரிவு புதுப்பிக்கப்பட்டது'
                                  : 'Item category updated'
                              );
                            }}
                            className="min-h-[34px] px-3.5 rounded-xl bg-[#0D6E52] text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{t.save}</span>
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={cat.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {cat.nameTa}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {cat.nameEn !== cat.nameTa ? `${cat.nameEn} · ` : ''}
                          {itemCount} {t.items}
                        </p>
                      </div>

                      {isConfirmDel ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProdCatId(null)}
                            className="min-h-[32px] px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
                          >
                            {t.cancel}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProductCategory(cat.id);
                              if (filterCat === cat.id) setFilterCat('all');
                              setConfirmDeleteProdCatId(null);
                              onNotify(
                                lang === 'ta'
                                  ? `${cat.nameTa} நீக்கப்பட்டது`
                                  : `Deleted ${cat.nameEn}`
                              );
                            }}
                            className="min-h-[32px] px-2.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            {t.delete}
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteProdCatId(null);
                              setEditingProdCatId(cat.id);
                              setEditProdCatTa(cat.nameTa);
                              setEditProdCatEn(cat.nameEn);
                            }}
                            aria-label={lang === 'ta' ? 'பிரிவு திருத்து' : 'Edit category'}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-500 hover:text-[#0D6E52] hover:bg-[#E8F5F0] cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProdCatId(null);
                              setConfirmDeleteProdCatId(cat.id);
                            }}
                            aria-label={lang === 'ta' ? 'பிரிவு நீக்கு' : 'Delete category'}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end">
                {confirmResetProdCats ? (
                  <div className="flex items-center gap-2 bg-slate-100 rounded-xl px-3 py-1.5">
                    <span className="text-xs text-slate-700">
                      {lang === 'ta' ? 'இயல்பு பிரிவுகளை மீட்டமைக்கவா?' : 'Reset to preset defaults?'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmResetProdCats(false)}
                      className="min-h-[30px] px-2 rounded-lg bg-white text-xs font-semibold text-slate-600 cursor-pointer"
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onResetProductCategories();
                        setFilterCat('all');
                        setConfirmResetProdCats(false);
                        onNotify(
                          lang === 'ta'
                            ? 'இயல்பு பொருள் பிரிவுகள் மீட்டமைக்கப்பட்டன'
                            : 'Default item categories restored'
                        );
                      }}
                      className="min-h-[30px] px-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                    >
                      {lang === 'ta' ? 'மீட்டமை' : 'Reset'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetProdCats(true)}
                    className="min-h-[34px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200/70 text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{lang === 'ta' ? 'இயல்பு பிரிவுகளை மீட்டமை' : 'Reset Preset Defaults'}</span>
                  </button>
                )}
              </div>
            </SurfaceCard>
          )}

          <div className="surface-card rounded-3xl divide-y divide-slate-100 overflow-hidden">
            {filteredProducts.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <p className="text-sm font-medium text-slate-600">{t.noProductsInCat}</p>
                <button
                  type="button"
                  onClick={() => setAddingProduct(true)}
                  className="mt-3 min-h-[44px] px-4 rounded-xl bg-[#0D6E52] text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t.addProduct}</span>
                </button>
              </div>
            ) : (
              filteredProducts.map((item) => {
                const draft = inlinePriceDrafts[item.id];
                const isConfirmingDel = confirmDeleteId === item.id;
                return (
                  <div
                    key={item.id}
                    className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {item.nameTa}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {item.nameEn !== item.nameTa ? `${item.nameEn} · ` : ''}
                        {categoryNameMap.get(item.category) || item.category}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2">
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-mono text-slate-400">₹</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={100000}
                          aria-label={`${item.nameEn} price`}
                          value={draft !== undefined ? draft : String(item.price)}
                          onChange={(e) =>
                            setInlinePriceDrafts((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          onBlur={() => handleQuickPriceCommit(item)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.currentTarget.blur();
                            }
                          }}
                          className="w-20 min-h-[40px] px-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white font-mono tabular-nums text-sm font-bold text-slate-900 text-right focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                        />
                        {draft !== undefined && Number(draft) !== item.price && (
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleQuickPriceCommit(item)}
                            aria-label={t.save}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#0D6E52] text-white"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {isConfirmingDel ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
                          >
                            {t.cancel}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProduct(item.id);
                              setConfirmDeleteId(null);
                              onNotify(
                                lang === 'ta'
                                  ? `${item.nameTa} நீக்கப்பட்டது`
                                  : `Deleted ${item.nameEn}`
                              );
                            }}
                            className="min-h-[40px] px-3 rounded-lg bg-rose-700 text-white text-xs font-semibold"
                          >
                            {t.delete}
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingProduct(item)}
                            aria-label={t.editProduct}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label={t.deleteProduct}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB: SHOP TYPE PRESETS, SHOP PROFILE & PASSWORD */}
      {section === 'presets' && (
        <div className="grid lg:grid-cols-2 gap-4 items-start">
          <div className="surface-card rounded-3xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <Store className="w-4 h-4 text-[#0D6E52]" />
              <h3 className="text-base font-semibold text-slate-900">{t.shopPresetsSection}</h3>
            </div>
            <p className="text-xs text-slate-500">
              {lang === 'ta'
                ? 'கடை வகையைத் தேர்வு செய்தால் அதற்கான பொருட்கள் மற்றும் செலவு வகைகள் தானாக ஏற்றப்படும்.'
                : 'Choose a shop type to preload tailored products and expense categories.'}
            </p>

            <div className="space-y-2">
              {presetsList.map((preset) => {
                const active = profile.shopType === preset.type;
                return (
                  <button
                    key={preset.type}
                    type="button"
                    onClick={() => setPendingPreset(preset.type)}
                    className={`w-full p-3.5 rounded-xl border text-left transition-all flex items-center justify-between gap-3 ${
                      active
                        ? 'bg-emerald-50/70 border-[#0D6E52]'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {lang === 'ta' ? preset.labelTa : preset.labelEn}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {lang === 'ta' ? preset.subtitleTa : preset.subtitleEn} ·{' '}
                        <span className="font-mono tabular-nums">{preset.products.length}</span>{' '}
                        {t.items}
                      </p>
                    </div>
                    {active && <Check className="w-4 h-4 text-[#0D6E52] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            <SimpleModeCard
              lang={lang}
              enabled={simpleMode}
              onChange={onChangeSimpleMode}
              onNotify={onNotify}
            />

            <AppBrandingCard
              lang={lang}
              profile={profile}
              onUpdateProfile={onUpdateProfile}
              onNotify={onNotify}
            />

            <DefaultScreenCard
              lang={lang}
              role={user.role}
              value={defaultScreen}
              simpleMode={simpleMode}
              onChange={onChangeDefaultScreen}
              onNotify={onNotify}
            />

            <ApkDownloadCard lang={lang} />

            <form
              onSubmit={handleSaveShopNames}
              className="surface-card rounded-3xl p-4 sm:p-5 space-y-4"
            >
              <h3 className="text-base font-semibold text-slate-900">
                {lang === 'ta' ? 'கடை விவரங்கள்' : 'Shop Details'}
              </h3>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  {t.shopNameTaLabel}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={shopNameTa}
                  onChange={(e) => setShopNameTa(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  {t.shopNameEnLabel}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={shopNameEn}
                  onChange={(e) => setShopNameEn(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  {t.defaultPaymentLabel}
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                  {(['cash', 'upi'] as PaymentMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onUpdateProfile({ defaultPaymentMode: mode })}
                      className={`min-h-[40px] rounded-lg text-xs font-semibold ${
                        profile.defaultPaymentMode === mode
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {mode === 'cash' ? t.cash : t.upi}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
              >
                {t.save}
              </button>
            </form>

            {user.role !== 'super_admin' && (
              <div className="surface-card rounded-3xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-slate-700" />
                  <h3 className="text-base font-semibold text-slate-900">
                    {t.changePasswordTitle}
                  </h3>
                </div>

                <form onSubmit={handlePasswordUpdate} className="space-y-3">
                  <input
                    type="password"
                    required
                    value={curPass}
                    onChange={(e) => setCurPass(e.target.value)}
                    placeholder={t.currentPasswordLabel}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    placeholder={t.newPasswordLabel}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm"
                  />
                  {passMsg && <p className="text-xs font-medium text-slate-700">{passMsg}</p>}
                  <button
                    type="submit"
                    disabled={passBusy}
                    className="min-h-[42px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-800 disabled:opacity-50"
                  >
                    {passBusy ? '...' : t.updatePasswordBtn}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: UPSTASH VECTOR CLOUD SYNC & OFFLINE JSON BACKUP */}
      {section === 'sync' && (
        <div className="grid lg:grid-cols-2 gap-4 items-start">
          <div className="surface-card rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Cloud className="w-5 h-5 text-[#0D6E52]" />
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{t.syncSection}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {syncInfo.configured ? t.syncConnected : t.syncNotConfigured}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onRefreshSyncStatus()}
                aria-label="Refresh status"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {!syncInfo.configured && (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3.5 leading-relaxed">
                {t.syncNotConfiguredDesc}
              </p>
            )}

            {syncInfo.error && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
                {lang === 'ta'
                  ? 'தற்போது சின்க் செய்ய முடியவில்லை. சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும்.'
                  : 'Unable to sync right now. Please try again later.'}
              </p>
            )}

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                <p className="text-[11px] text-slate-500">{t.cloudRecords}</p>
                <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {syncInfo.vectorCount}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                <p className="text-[11px] text-slate-500">{t.pendingChanges}</p>
                <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {pendingSyncCount}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                <p className="text-[11px] text-slate-500">{t.lastSynced}</p>
                <p className="text-xs font-semibold font-mono tabular-nums text-slate-900 mt-1.5 truncate">
                  {lastSyncedAt
                    ? new Date(lastSyncedAt).toLocaleTimeString(
                        lang === 'ta' ? 'ta-IN' : 'en-IN',
                        { hour: 'numeric', minute: '2-digit' }
                      )
                    : t.neverSynced}
                </p>
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
              <span className="text-sm font-medium text-slate-700">{t.autoSyncLabel}</span>
              <input
                type="checkbox"
                checked={profile.autoSync}
                onChange={(e) => onUpdateProfile({ autoSync: e.target.checked })}
                className="w-5 h-5 accent-[#0D6E52] rounded"
              />
            </label>

            {syncMessage && (
              <p className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                {syncMessage}
              </p>
            )}

            <div className="grid sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!syncInfo.configured || syncBusy}
                onClick={() => void onBackupToCloud()}
                className="min-h-[48px] px-4 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.99]"
              >
                <CloudUpload className="w-4 h-4" />
                <span>{t.backupNow}</span>
              </button>
              <button
                type="button"
                disabled={!syncInfo.configured || syncBusy}
                onClick={() => void onRestoreFromCloud()}
                className="min-h-[48px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.99]"
              >
                <CloudDownload className="w-4 h-4" />
                <span>{t.restoreNow}</span>
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {/* UNIFIED FULL SHOP BACKUP & EXPORT (HANDLES EVERYTHING) */}
            <div className="surface-card rounded-3xl p-4 sm:p-5 space-y-4">
              <div className="flex items-start gap-2.5">
                <HardDrive className="w-5 h-5 text-[#0D6E52] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-slate-900">
                    {t.localBackupTitle}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {t.localBackupDesc}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                  <p className="text-[10px] text-slate-500 truncate">
                    {lang === 'ta' ? 'பொருட்கள்' : 'Products'}
                  </p>
                  <p className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {products.length}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                  <p className="text-[10px] text-slate-500 truncate">
                    {lang === 'ta' ? 'கணக்கு' : 'Ledger'}
                  </p>
                  <p className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {entriesCount}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                  <p className="text-[10px] text-slate-500 truncate">
                    {lang === 'ta' ? 'வகைகள்' : 'Categories'}
                  </p>
                  <p className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {expenseCategories.length}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                  <p className="text-[10px] text-slate-500 truncate">{t.contactsCountLabel}</p>
                  <p className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {contacts.length}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                  <p className="text-[10px] text-slate-500 truncate">{t.dailyChecksCountLabel}</p>
                  <p className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {localTodosCount}
                  </p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="min-h-[46px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.99] transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>{t.exportJson}</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[46px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <Upload className="w-4 h-4" />
                  <span>{t.importJson}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </div>

              <button
                type="button"
                onClick={onOpenLocalBackup}
                className="w-full min-h-[42px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <HardDrive className="w-3.5 h-3.5 text-[#0D6E52]" />
                <span>
                  {lang === 'ta'
                    ? 'நகலெடு / ஒட்டு & சேர்த்து மீட்டெடு (Merge / Replace)'
                    : 'Copy / Paste JSON & Merge / Replace Restore'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRESET CONFIRMATION MODAL */}
      {pendingPreset && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] animate-fade-in"
          onClick={() => setPendingPreset(null)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-3xl p-5 pb-safe-lg shadow-2xl space-y-4 animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300/80 rounded-full mx-auto sm:hidden" />
            <div>
              <h3 className="text-lg font-bold text-slate-900">{t.applyPresetTitle}</h3>
              <p className="text-sm text-slate-600 mt-1">
                {presetsMap[pendingPreset]
                  ? lang === 'ta'
                    ? presetsMap[pendingPreset].labelTa
                    : presetsMap[pendingPreset].labelEn
                  : pendingPreset}
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  onApplyPreset(pendingPreset, 'replace');
                  setPendingPreset(null);
                  onNotify(
                    lang === 'ta' ? 'புதிய கடை பொருட்கள் ஏற்றப்பட்டன' : 'Shop preset loaded'
                  );
                }}
                className="w-full min-h-[48px] rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-sm font-semibold"
              >
                {t.replaceMenu}
              </button>
              <button
                type="button"
                onClick={() => {
                  onApplyPreset(pendingPreset, 'append');
                  setPendingPreset(null);
                  onNotify(
                    lang === 'ta' ? 'முன்-அமைப்பு பொருட்கள் சேர்க்கப்பட்டன' : 'Preset items appended'
                  );
                }}
                className="w-full min-h-[46px] rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold"
              >
                {t.appendMenu}
              </button>
              <button
                type="button"
                onClick={() => setPendingPreset(null)}
                className="w-full min-h-[44px] rounded-xl text-slate-500 text-sm font-medium hover:bg-slate-50"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRODUCT ADD / EDIT MODAL */}
      {/* Soft card upgrade across ShopAdminView */}
      </div>
      <ProductEditorModal
        open={Boolean(editingProduct) || addingProduct}
        product={editingProduct}
        categories={categories}
        lang={lang}
        onSave={(data) => {
          if (editingProduct) {
            onUpdateProduct(editingProduct.id, data);
            onNotify(lang === 'ta' ? 'பொருள் புதுப்பிக்கப்பட்டது' : 'Product updated');
          } else {
            onAddProduct(data);
            onNotify(lang === 'ta' ? 'புதிய பொருள் சேர்க்கப்பட்டது' : 'New product added');
          }
        }}
        onDelete={
          editingProduct
            ? (id) => {
                onDeleteProduct(id);
                onNotify(lang === 'ta' ? 'பொருள் நீக்கப்பட்டது' : 'Product deleted');
              }
            : undefined
        }
        onClose={() => {
          setEditingProduct(null);
          setAddingProduct(false);
        }}
      />
    </div>
  );
}
