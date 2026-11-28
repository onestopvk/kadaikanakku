/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Receipt,
  Wallet,
  BookOpen,
  ShieldCheck,
  Store,
  Users,
  Layers,
  User,
  Languages,
  LogOut,
  ListChecks,
  AlertTriangle,
  X,
  Database,
} from 'lucide-react';
import type {
  AppTab,
  BillLineItem,
  LedgerEntry,
  NonCloudBackupPayload,
  SuperAdminSection,
} from './types/shop';
import { getText, formatInr } from './data/i18n';
import { subscribeUpstashErrors } from './utils/api';
import { useAuth } from './hooks/useAuth';
import { usePresetsCatalog } from './hooks/usePresetsCatalog';
import { useShopStore } from './hooks/useShopStore';
import { useDailyTodo } from './hooks/useDailyTodo';
import { useImportantContacts } from './hooks/useImportantContacts';
import { useDefaultScreen, readSavedDefaultScreen } from './hooks/useDefaultScreen';
import { buildNonCloudBackupJson, parseNonCloudBackupJson } from './utils/localBackup';
import { subscribeQuickActions, type QuickAction } from './utils/quickActions';
import { BillingView } from './components/BillingView';
import { ExpenseView } from './components/ExpenseView';
import { LedgerView } from './components/LedgerView';
import { ShopAdminView } from './components/ShopAdminView';
import { SuperAdminView } from './components/SuperAdminView';
import { StaffProfileView } from './components/StaffProfileView';
import { AuthScreen } from './components/AuthScreen';
import { DailyTodoSheet } from './components/DailyTodoSheet';
import { LocalBackupSheet } from './components/LocalBackupSheet';

interface ToastState {
  message: string;
  variant?: 'default' | 'error';
  undoEntryId?: string;
}

export default function App() {
  const auth = useAuth();
  const presetsCatalog = usePresetsCatalog();
  const role = auth.role;
  const isSuperAdmin = role === 'super_admin';
  const canManageShop = role === 'shop_admin';

  const store = useShopStore({
    token: auth.token,
    shopId: auth.user?.shopId || 'guest',
    shopName: auth.user?.shopName,
    shopType: auth.user?.shopType,
    canManageCatalog: canManageShop,
    presetsMap: presetsCatalog.presetsMap,
  });

  const shopId = auth.user?.shopId || 'guest';
  const dailyTodo = useDailyTodo(shopId, store.lang);
  const importantContacts = useImportantContacts(shopId);
  const { defaultScreen, setDefaultScreen } = useDefaultScreen(
    auth.user?.id ?? null,
    auth.user?.role ?? null
  );

  const t = getText(store.lang);
  const [activeTab, setActiveTab] = useState<AppTab>('billing');
  const [superAdminSection, setSuperAdminSection] = useState<SuperAdminSection>('shops');
  const [dailyTodoOpen, setDailyTodoOpen] = useState(false);
  const [localBackupOpen, setLocalBackupOpen] = useState(false);
  const [externalRepeatItems, setExternalRepeatItems] = useState<BillLineItem[] | null>(null);
  const [pendingQuickAction, setPendingQuickAction] = useState<QuickAction | null>(null);
  const [expenseQuickTrigger, setExpenseQuickTrigger] = useState<{
    mode: 'expense' | 'income';
    seq: number;
  } | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastUserIdRef = useRef<string | null>(null);

  // Listen for native Android Home Screen Widget intents & PWA shortcut deep links
  useEffect(() => {
    return subscribeQuickActions((action) => {
      setPendingQuickAction(action);
    });
  }, []);

  // Set user's saved default landing screen (role-validated) when signing in
  useEffect(() => {
    const uid = auth.user?.id ?? null;
    if (uid === lastUserIdRef.current) return;
    lastUserIdRef.current = uid;
    setDailyTodoOpen(false);
    setLocalBackupOpen(false);
    if (!auth.user) {
      setActiveTab('billing');
      setSuperAdminSection('shops');
      return;
    }
    const saved = readSavedDefaultScreen(auth.user.id, auth.user.role);
    if (auth.user.role === 'super_admin') {
      setActiveTab('super_admin');
      setSuperAdminSection(saved as SuperAdminSection);
    } else {
      setActiveTab(saved as AppTab);
    }
  }, [auth.user]);

  // Apply pending widget quick action once a shop user session is active
  useEffect(() => {
    if (!pendingQuickAction || !auth.isLoggedIn || !auth.user || auth.user.role === 'super_admin') {
      return;
    }
    if (pendingQuickAction === 'bill') {
      setActiveTab('billing');
    } else if (pendingQuickAction === 'income') {
      setActiveTab('expense');
      setExpenseQuickTrigger({ mode: 'income', seq: Date.now() });
    } else if (pendingQuickAction === 'expense') {
      setActiveTab('expense');
      setExpenseQuickTrigger({ mode: 'expense', seq: Date.now() });
    }
    setPendingQuickAction(null);
  }, [pendingQuickAction, auth.isLoggedIn, auth.user]);

  const showToast = useCallback(
    (message: string, undoEntryId?: string, variant: 'default' | 'error' = 'default') => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ message, undoEntryId, variant });
      toastTimerRef.current = window.setTimeout(
        () => {
          setToast(null);
        },
        variant === 'error' ? 6500 : 3600
      );
    },
    []
  );

  // Surface any Upstash Vector cloud failure as a high-contrast snackbar error
  useEffect(() => {
    return subscribeUpstashErrors((evt) => {
      showToast(evt.message, undefined, 'error');
    });
  }, [showToast]);

  const handleSaveBill = useCallback(
    (items: BillLineItem[], paymentMode: 'cash' | 'upi') => {
      const saved = store.saveBill(items, paymentMode);
      showToast(`${t.billSavedToast} · ${formatInr(saved.amount)}`, saved.id);
    },
    [store, t.billSavedToast, showToast]
  );

  const handleAddLedgerEntry = useCallback(
    (params: Parameters<typeof store.addLedgerEntry>[0]) => {
      const saved = store.addLedgerEntry(params);
      const label = params.type === 'expense' ? t.expenseSavedToast : t.incomeSavedToast;
      showToast(`${label} · ${formatInr(saved.amount)}`, saved.id);
    },
    [store, t.expenseSavedToast, t.incomeSavedToast, showToast]
  );

  const handleRepeatFromLedger = useCallback(
    (entry: LedgerEntry) => {
      if (!entry.items || entry.items.length === 0) return;
      setExternalRepeatItems(entry.items);
      setActiveTab('billing');
      showToast(t.repeatedToast);
    },
    [showToast, t.repeatedToast]
  );

  const handleRestoreNonCloudBackup = useCallback(
    (payload: NonCloudBackupPayload, mode: 'merge' | 'replace') => {
      importantContacts.importContacts(payload.contacts, mode);
      dailyTodo.importItems(payload.dailyTodo, mode);
    },
    [importantContacts, dailyTodo]
  );

  // Full offline JSON backup includes cloud-syncable shop data + non-cloud contacts & daily todo list
  const handleExportFullJson = useCallback((): string => {
    const base = JSON.parse(store.exportBackupJson()) as Record<string, unknown>;
    return JSON.stringify(
      {
        ...base,
        contacts: importantContacts.rawContacts,
        dailyTodo: {
          dateKey: dailyTodo.dateKey,
          items: dailyTodo.items,
        },
      },
      null,
      2
    );
  }, [store, importantContacts.rawContacts, dailyTodo.dateKey, dailyTodo.items]);

  const handleImportFullJson = useCallback(
    (rawText: string): { ok: boolean; error?: string } => {
      const res = store.importBackupJson(rawText);
      if (!res.ok) return res;
      const localParsed = parseNonCloudBackupJson(rawText);
      if (localParsed.ok) {
        if (localParsed.payload.contacts.length > 0) {
          importantContacts.importContacts(localParsed.payload.contacts, 'replace');
        }
        if (localParsed.payload.dailyTodo.items.length > 0) {
          dailyTodo.importItems(localParsed.payload.dailyTodo, 'replace');
        }
      }
      return { ok: true };
    },
    [store, importantContacts, dailyTodo]
  );

  const shopNavItems = useMemo<
    Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }>
  >(() => {
    if (role === 'shop_admin') {
      return [
        { id: 'billing', label: t.navBill, icon: Receipt },
        { id: 'expense', label: t.navExpense, icon: Wallet },
        { id: 'ledger', label: t.navLedger, icon: BookOpen },
        { id: 'shop_admin', label: t.navShopAdmin, icon: ShieldCheck },
      ];
    }
    return [
      { id: 'billing', label: t.navBill, icon: Receipt },
      { id: 'expense', label: t.navExpense, icon: Wallet },
      { id: 'ledger', label: t.navLedger, icon: BookOpen },
      { id: 'profile', label: t.navProfile, icon: User },
    ];
  }, [role, t]);

  const superAdminNavItems = useMemo<
    Array<{
      id: SuperAdminSection;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
    }>
  >(
    () => [
      { id: 'shops', label: t.allShopsTab, icon: Store },
      { id: 'staff', label: t.allStaffTab, icon: Users },
      { id: 'presets', label: t.presetsTab, icon: Layers },
      { id: 'upstash', label: t.upstashTab, icon: Database },
    ],
    [t]
  );

  const roleLabel =
    role === 'super_admin'
      ? t.roleSuperAdmin
      : role === 'shop_admin'
      ? t.roleShopAdmin
      : t.roleStaff;

  const configuredAppName = import.meta.env.VITE_APP_NAME?.trim() || t.appName;
  const shopDisplayName = isSuperAdmin
    ? configuredAppName
    : (store.lang === 'ta' ? store.profile.shopNameTa : store.profile.shopNameEn) ||
      auth.user?.shopName ||
      configuredAppName;

  if (auth.restoring) {
    return (
      <div className="min-h-screen bg-[#F7F8F9] flex items-center justify-center px-4">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#0D6E52] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-700">{configuredAppName}</p>
        </div>
      </div>
    );
  }

  // Gate app behind unified Sign In / Shop Sign Up / Manual OTP screen
  if (!auth.isLoggedIn || !auth.user) {
    return (
      <>
        <AuthScreen
          lang={store.lang}
          presetsList={presetsCatalog.presetsList}
          onRefreshPresets={() => void presetsCatalog.refreshPresets()}
          onToggleLang={store.toggleLang}
          authError={auth.error}
          onClearError={auth.clearError}
          onLogin={auth.login}
          onSignupShopAdmin={auth.signupShopAdmin}
          onVerifyOtp={auth.verifyOtp}
          onRequestPasswordReset={auth.requestPasswordReset}
          onResetPasswordWithOtp={auth.resetPasswordWithOtp}
          onNotify={(msg) => showToast(msg)}
        />

        {toast && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md">
            <div
              role={toast.variant === 'error' ? 'alert' : 'status'}
              className={`rounded-xl px-4 py-3 shadow-lg flex items-start justify-between gap-3 text-xs sm:text-sm font-medium ${
                toast.variant === 'error'
                  ? 'bg-rose-900 border border-rose-700 text-white'
                  : 'bg-slate-900 text-white'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                {toast.variant === 'error' && (
                  <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                )}
                <span className="break-words leading-snug">{toast.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss"
                className="text-white/70 hover:text-white shrink-0 p-0.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F8F9] text-slate-900 flex flex-col">
      {/* TOP BAR (54px sticky header, clean 3-zone layout) */}
      <header className="sticky top-0 z-30 h-[54px] bg-white/95 backdrop-blur-md border-b border-slate-200 pt-safe">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Zone 1: Brand / Shop Wordmark */}
          <button
            type="button"
            onClick={() => {
              if (isSuperAdmin) {
                setSuperAdminSection(defaultScreen as SuperAdminSection);
              } else {
                setActiveTab(defaultScreen as AppTab);
              }
            }}
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate whitespace-nowrap text-left"
          >
            {shopDisplayName}
          </button>

          {/* Zone 2: Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-6">
            {isSuperAdmin
              ? superAdminNavItems.map((item) => {
                  const active = superAdminSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSuperAdminSection(item.id)}
                      className={`py-1.5 text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                        active
                          ? 'text-[#0D6E52] border-[#0D6E52]'
                          : 'text-slate-600 border-transparent hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })
              : shopNavItems.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`py-1.5 text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                        active
                          ? 'text-[#0D6E52] border-[#0D6E52]'
                          : 'text-slate-600 border-transparent hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
          </nav>

          {/* Zone 3: Role Label + Daily Check (Shop) + Language Toggle + Sign Out */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline text-xs font-semibold text-slate-500 whitespace-nowrap">
              {roleLabel}
            </span>

            {!isSuperAdmin && (
              <button
                type="button"
                onClick={() => setDailyTodoOpen(true)}
                aria-label={t.dailyTodoTitle}
                title={t.dailyTodoTitle}
                className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.97] transition-all ${
                  dailyTodo.allDone
                    ? 'bg-emerald-50 border-[#0D6E52]/40 text-[#0D6E52]'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <ListChecks className="w-4 h-4" />
                {dailyTodo.totalCount > 0 && (
                  <span className="font-mono tabular-nums">
                    {dailyTodo.doneCount}/{dailyTodo.totalCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={store.toggleLang}
              aria-label="Toggle Tamil / English"
              className="min-h-[36px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.97] transition-all"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{store.lang === 'ta' ? 'EN' : 'தமிழ்'}</span>
            </button>

            <button
              type="button"
              onClick={() => void auth.logout()}
              aria-label={t.signOut}
              title={`${auth.user.name} (${auth.user.email}) · ${t.signOut}`}
              className="min-h-[36px] min-w-[36px] px-2 rounded-lg border border-slate-200 hover:bg-rose-50 hover:text-rose-700 text-slate-600 flex items-center justify-center shrink-0 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 pt-4 pb-40 md:pb-10">
        {isSuperAdmin ? (
          <SuperAdminView
            lang={store.lang}
            token={auth.token}
            currentUser={auth.user}
            activeSection={superAdminSection}
            onChangeSection={setSuperAdminSection}
            presetsList={presetsCatalog.presetsList}
            onSavePreset={presetsCatalog.savePreset}
            onDeletePreset={presetsCatalog.deletePreset}
            onResetPresetDefaults={presetsCatalog.resetBuiltInPresets}
            onNotify={(msg) => showToast(msg)}
          />
        ) : (
          <>
            {activeTab === 'billing' && (
              <BillingView
                lang={store.lang}
                shopName={shopDisplayName}
                products={store.products}
                categories={store.productCategories}
                recentBills={store.recentBills}
                defaultPaymentMode={store.profile.defaultPaymentMode}
                canEditProducts={canManageShop}
                externalRepeatItems={externalRepeatItems}
                onConsumeExternalRepeat={() => setExternalRepeatItems(null)}
                onSaveBill={handleSaveBill}
                onAddProduct={(data) => {
                  store.addProduct(data);
                  showToast(store.lang === 'ta' ? 'புதிய பொருள் சேர்க்கப்பட்டது' : 'Product added');
                }}
                onUpdateProduct={(id, patch) => {
                  store.updateProduct(id, patch);
                  showToast(
                    store.lang === 'ta' ? 'விலை / பொருள் சேமிக்கப்பட்டது' : 'Product updated'
                  );
                }}
                onDeleteProduct={(id) => {
                  store.deleteProduct(id);
                  showToast(store.lang === 'ta' ? 'பொருள் நீக்கப்பட்டது' : 'Product deleted');
                }}
              />
            )}

            {activeTab === 'expense' && (
              <ExpenseView
                lang={store.lang}
                expenseCategories={store.expenseCategories}
                entries={store.entries}
                defaultPaymentMode={store.profile.defaultPaymentMode}
                quickEntryTrigger={expenseQuickTrigger}
                onAddEntry={handleAddLedgerEntry}
                onDeleteEntry={(id) => {
                  store.deleteEntry(id);
                  showToast(store.lang === 'ta' ? 'பதிவு நீக்கப்பட்டது' : 'Entry deleted');
                }}
              />
            )}

            {activeTab === 'ledger' && (
              <LedgerView
                lang={store.lang}
                entries={store.entries}
                onRepeatBill={handleRepeatFromLedger}
                onDeleteEntry={(id) => {
                  store.deleteEntry(id);
                  showToast(store.lang === 'ta' ? 'பதிவு நீக்கப்பட்டது' : 'Entry deleted');
                }}
              />
            )}

            {activeTab === 'shop_admin' && canManageShop && (
              <ShopAdminView
                lang={store.lang}
                user={auth.user}
                token={auth.token}
                profile={store.profile}
                products={store.products}
                categories={store.productCategories}
                presetsList={presetsCatalog.presetsList}
                presetsMap={presetsCatalog.presetsMap}
                syncInfo={store.syncInfo}
                syncBusy={store.syncBusy}
                syncMessage={store.syncMessage}
                lastSyncedAt={store.lastSyncedAt}
                pendingSyncCount={store.pendingSyncCount}
                onAddProduct={store.addProduct}
                onUpdateProduct={store.updateProduct}
                onDeleteProduct={store.deleteProduct}
                onUpdateProfile={store.updateProfile}
                onApplyPreset={store.applyShopPreset}
                onBackupToCloud={store.backupToCloud}
                onRestoreFromCloud={store.restoreFromCloud}
                onRefreshSyncStatus={store.refreshSyncStatus}
                onExportJson={handleExportFullJson}
                onImportJson={handleImportFullJson}
                onChangePassword={auth.changePassword}
                contacts={importantContacts.contacts}
                onAddContact={importantContacts.addContact}
                onUpdateContact={importantContacts.updateContact}
                onToggleContactPin={importantContacts.togglePin}
                onDeleteContact={importantContacts.deleteContact}
                localTodosCount={dailyTodo.totalCount}
                onOpenLocalBackup={() => setLocalBackupOpen(true)}
                defaultScreen={defaultScreen}
                onChangeDefaultScreen={setDefaultScreen}
                onNotify={(msg) => showToast(msg)}
              />
            )}

            {activeTab === 'profile' && role === 'staff' && (
              <StaffProfileView
                lang={store.lang}
                user={auth.user}
                defaultScreen={defaultScreen}
                onChangeDefaultScreen={setDefaultScreen}
                onChangePassword={auth.changePassword}
                onLogout={auth.logout}
                onNotify={(msg) => showToast(msg)}
              />
            )}
          </>
        )}
      </main>

      {/* NON-BLOCKING SNACKBAR / TOAST (ERRORS + UNDO) */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md">
          <div
            role={toast.variant === 'error' ? 'alert' : 'status'}
            className={`rounded-xl px-4 py-3 shadow-lg flex items-start justify-between gap-3 ${
              toast.variant === 'error'
                ? 'bg-rose-900 border border-rose-700 text-white'
                : 'bg-slate-900 text-white'
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              {toast.variant === 'error' && (
                <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              )}
              <span className="text-xs sm:text-sm font-medium break-words leading-snug">
                {toast.message}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {toast.undoEntryId && (
                <button
                  type="button"
                  onClick={() => {
                    if (toast.undoEntryId) {
                      store.deleteEntry(toast.undoEntryId);
                    }
                    setToast(null);
                  }}
                  className="text-xs font-bold text-emerald-300 hover:text-emerald-200 whitespace-nowrap"
                >
                  {t.undo}
                </button>
              )}
              {toast.variant === 'error' && (
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  aria-label="Dismiss"
                  className="text-white/70 hover:text-white p-0.5"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MOBILE FIXED BOTTOM TAB BAR */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe">
        {isSuperAdmin ? (
          <div className="grid grid-cols-4 h-[62px] items-center">
            {superAdminNavItems.map((item) => {
              const Icon = item.icon;
              const active = superAdminSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSuperAdminSection(item.id)}
                  className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    active ? 'text-[#0D6E52]' : 'text-slate-500'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                  <span
                    className={`text-[10px] leading-tight whitespace-nowrap truncate max-w-[110px] ${
                      active ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-4 h-[62px] items-center">
            {shopNavItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`h-full px-1 flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    active ? 'text-[#0D6E52]' : 'text-slate-500'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                  <span
                    className={`text-[10px] leading-tight whitespace-nowrap truncate max-w-full ${
                      active ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </nav>
      {/* PER-SHOP LOCAL DAILY CHECKLIST SHEET (NO CLOUD SYNC) */}
      {!isSuperAdmin && (
        <DailyTodoSheet
          open={dailyTodoOpen}
          lang={store.lang}
          shopName={shopDisplayName}
          items={dailyTodo.items}
          doneCount={dailyTodo.doneCount}
          totalCount={dailyTodo.totalCount}
          onEnsureCurrentDay={dailyTodo.ensureCurrentDay}
          onAdd={dailyTodo.addItem}
          onToggle={dailyTodo.toggleItem}
          onDelete={dailyTodo.deleteItem}
          onResetToday={dailyTodo.resetToday}
          onClose={() => setDailyTodoOpen(false)}
        />
      )}

      {/* PER-SHOP NON-CLOUD LOCAL DATA BACKUP & RESTORE SHEET (ADMIN) */}
      {canManageShop && (
        <LocalBackupSheet
          open={localBackupOpen}
          lang={store.lang}
          shopName={shopDisplayName}
          contactsCount={importantContacts.contacts.length}
          dailyChecksCount={dailyTodo.totalCount}
          onBuildBackupJson={() =>
            buildNonCloudBackupJson({
              shopName: shopDisplayName,
              contacts: importantContacts.rawContacts,
              dailyTodo: {
                dateKey: dailyTodo.dateKey,
                items: dailyTodo.items,
              },
            })
          }
          onRestoreBackup={handleRestoreNonCloudBackup}
          onNotify={(msg) => showToast(msg)}
          onClose={() => setLocalBackupOpen(false)}
        />
      )}
    </div>
  );
}
