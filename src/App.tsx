/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Receipt,
  Wallet,
  WalletCards,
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
  LayoutGrid,
  ChevronLeft,
} from 'lucide-react';
import type {
  AppTab,
  BillLineItem,
  LedgerEntry,
  SuperAdminSection,
  SyncStatusInfo,
} from './types/shop';
import { getText, formatInr } from './data/i18n';
import {
  ApiError,
  apiRequest,
  getApiBase,
  isAndroidNativeApp,
  isNativeCapacitorApp,
  subscribeUpstashErrors,
  uiLog,
} from './utils/api';
import { useAuth } from './hooks/useAuth';
import { usePresetsCatalog } from './hooks/usePresetsCatalog';
import { useShopStore } from './hooks/useShopStore';
import { useDefaultScreen, readSavedDefaultScreen } from './hooks/useDefaultScreen';
import { useSimpleMode, readSavedSimpleMode } from './hooks/useSimpleMode';
import { usePersonalExpenses } from './hooks/usePersonalExpenses';
import { useAppUpdateCheck } from './hooks/useAppUpdateCheck';
import { subscribeQuickActions, type QuickAction } from './utils/quickActions';
import { BillingView } from './components/BillingView';
import { ExpenseView } from './components/ExpenseView';
import { SimpleEntryView } from './components/SimpleEntryView';
import { LedgerView } from './components/LedgerView';
import { PersonalExpenseView } from './components/PersonalExpenseView';
import { ShopAdminView, type AdminSection } from './components/ShopAdminView';
import { SuperAdminView } from './components/SuperAdminView';
import { StaffProfileView } from './components/StaffProfileView';
import { AuthScreen } from './components/AuthScreen';
import { DailyTodoSheet } from './components/DailyTodoSheet';
import { LocalBackupSheet } from './components/LocalBackupSheet';
import { DbHealthAlertBanner, type DbHealthStatus } from './components/DbHealthAlertBanner';
import { PinLockScreen } from './components/PinLockScreen';
import { ShopBrandIcon } from './components/ShopBrandIcon';
import { MoreHubSheet } from './components/MoreHubSheet';
import { AppUpdateModal } from './components/AppUpdateModal';
import {
  clearPinForUser,
  hasPinForUser,
  isPinOptionEnabled,
  isPinSkippedForUser,
} from './utils/pinLock';
import {
  applyDynamicAppIcon,
  readLastBranding,
  sanitizeBranding,
  saveLastBranding,
} from './utils/shopBranding';
import {
  getNativeMobileAppIcon,
  sanitizeMobileAppIcon,
  setNativeMobileAppIcon,
} from './utils/nativeAppIcon';
import { formatDateKeyShort, isTodayDateKey, toDateKey } from './utils/entryDate';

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

  const dailyTodo = store.dailyTodo;
  const importantContacts = store.importantContacts;
  const { defaultScreen, setDefaultScreen } = useDefaultScreen(
    auth.user?.id ?? null,
    auth.user?.role ?? null
  );
  const { simpleMode, setSimpleMode } = useSimpleMode(auth.user?.id ?? null);
  const personalExpenses = usePersonalExpenses(auth.user?.id ?? null);
  const appUpdate = useAppUpdateCheck();

  const t = getText(store.lang);
  const [activeTab, setActiveTab] = useState<AppTab>('billing');
  const [shopAdminSection, setShopAdminSection] = useState<AdminSection>('products');
  const [superAdminSection, setSuperAdminSection] = useState<SuperAdminSection>('shops');
  const [dailyTodoOpen, setDailyTodoOpen] = useState(false);
  const [localBackupOpen, setLocalBackupOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [externalRepeatItems, setExternalRepeatItems] = useState<BillLineItem[] | null>(null);
  const [pendingQuickAction, setPendingQuickAction] = useState<QuickAction | null>(null);
  const [expenseQuickTrigger, setExpenseQuickTrigger] = useState<{
    mode: 'expense' | 'income';
    seq: number;
  } | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [dbHealth, setDbHealth] = useState<{
    status: DbHealthStatus;
    detail: string | null;
  }>({ status: 'checking', detail: null });
  const [dbChecking, setDbChecking] = useState(false);
  const [dbAlertDismissed, setDbAlertDismissed] = useState(false);
  const [pinGate, setPinGate] = useState<'none' | 'setup' | 'unlock'>('none');
  const toastTimerRef = useRef<number | null>(null);
  const lastUserIdRef = useRef<string | null>(null);

  // Listen for native Android Home Screen Widget intents & PWA shortcut deep links
  useEffect(() => {
    return subscribeQuickActions((action) => {
      setPendingQuickAction(action);
    });
  }, []);

  // Set user's saved default landing screen + PIN setup/unlock gate on sign-in or restore
  useEffect(() => {
    const uid = auth.user?.id ?? null;
    if (uid === lastUserIdRef.current) return;
    lastUserIdRef.current = uid;
    setDailyTodoOpen(false);
    setLocalBackupOpen(false);
    setMoreOpen(false);
    if (!auth.user) {
      setPinGate('none');
      setActiveTab('billing');
      setSuperAdminSection('shops');
      return;
    }

    if (!isPinOptionEnabled()) {
      setPinGate('none');
    } else if (auth.authSource === 'password_login') {
      if (!hasPinForUser(auth.user.id) && !isPinSkippedForUser(auth.user.id)) {
        setPinGate('setup');
      } else {
        setPinGate('none');
      }
    } else if (auth.authSource === 'restored') {
      setPinGate(hasPinForUser(auth.user.id) ? 'unlock' : 'none');
    } else {
      setPinGate('none');
    }

    const saved = readSavedDefaultScreen(auth.user.id, auth.user.role);
    const savedSimple = readSavedSimpleMode(auth.user.id);
    if (auth.user.role === 'super_admin') {
      setActiveTab('super_admin');
      setSuperAdminSection(saved as SuperAdminSection);
    } else {
      const nextTab = savedSimple && saved === 'billing' ? 'expense' : (saved as AppTab);
      setActiveTab(nextTab);
    }
  }, [auth.user, auth.authSource]);

  // If Simple Mode is enabled while on Billing tab, redirect straight to Simple Entry
  useEffect(() => {
    if (simpleMode && !isSuperAdmin && activeTab === 'billing') {
      setActiveTab('expense');
    }
  }, [simpleMode, isSuperAdmin, activeTab]);

  // Apply pending widget quick action once a shop user session is active
  useEffect(() => {
    if (!pendingQuickAction || !auth.isLoggedIn || !auth.user || auth.user.role === 'super_admin') {
      return;
    }
    setMoreOpen(false);
    setDailyTodoOpen(false);
    setLocalBackupOpen(false);
    if (pendingQuickAction === 'bill') {
      if (simpleMode) {
        setActiveTab('expense');
        setExpenseQuickTrigger({ mode: 'income', seq: Date.now() });
      } else {
        setActiveTab('billing');
      }
    } else if (pendingQuickAction === 'income') {
      setActiveTab('expense');
      setExpenseQuickTrigger({ mode: 'income', seq: Date.now() });
    } else if (pendingQuickAction === 'expense') {
      setActiveTab('expense');
      setExpenseQuickTrigger({ mode: 'expense', seq: Date.now() });
    }
    setPendingQuickAction(null);
  }, [pendingQuickAction, auth.isLoggedIn, auth.user, simpleMode]);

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

  // Startup & on-demand Backend + Upstash health check
  const checkDbHealth = useCallback(async () => {
    setDbChecking(true);
    try {
      if (isAndroidNativeApp() && !getApiBase()) {
        uiLog('error', 'startup', 'Android native build is missing VITE_API_URL');
        setDbHealth({
          status: 'server_unreachable',
          detail: 'VITE_API_URL was empty when building this Android app. Set VITE_API_URL in .env and re-run npm run cap:sync.',
        });
        return;
      }

      const info = await apiRequest<SyncStatusInfo>('/api/sync/status');
      if (!info.configured) {
        uiLog('warn', 'startup', 'Upstash Vector is not configured');
        setDbHealth({ status: 'not_configured', detail: null });
      } else if (info.error) {
        setDbHealth({ status: 'down', detail: info.error });
      } else {
        setDbHealth({ status: 'ok', detail: null });
        setDbAlertDismissed(false);
      }
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkError) {
        setDbHealth({ status: 'server_unreachable', detail: err.message });
      } else {
        const msg =
          err instanceof Error ? err.message : 'Unable to reach Upstash database';
        setDbHealth({ status: 'down', detail: msg });
      }
    } finally {
      setDbChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkDbHealth();
  }, [checkDbHealth]);

  // Surface any cloud sync failure as a persistent alert banner + snackbar
  // (technical details are shown only to Super Admins)
  useEffect(() => {
    return subscribeUpstashErrors((evt) => {
      setDbHealth({ status: 'down', detail: evt.message });
      setDbAlertDismissed(false);
      // Avoid duplicate floating toast for health probe itself; banner already alerts the user
      if (evt.operation !== '/api/sync/status') {
        const msg = isSuperAdmin
          ? evt.message
          : store.lang === 'ta'
          ? 'மேக சேமிப்பில் சிக்கல். தரவு சாதனத்தில் பாதுகாப்பாக உள்ளது.'
          : 'Cloud sync issue. Your data is safe on this device.';
        showToast(msg, undefined, 'error');
      }
    });
  }, [showToast, isSuperAdmin, store.lang]);

  // Keep browser tab icon, theme-color, cached branding, and Android launcher icon synced to Settings
  useEffect(() => {
    const activeBranding = auth.isLoggedIn && !isSuperAdmin
      ? sanitizeBranding({
          mobileAppIcon: store.profile.mobileAppIcon,
          iconPreset: store.profile.iconPreset,
          iconColor: store.profile.iconColor,
        })
      : readLastBranding();

    const activeName =
      auth.isLoggedIn && !isSuperAdmin
        ? store.lang === 'ta'
          ? store.profile.shopNameTa
          : store.profile.shopNameEn
        : t.appName;

    applyDynamicAppIcon(activeBranding, activeName);
    if (auth.isLoggedIn && !isSuperAdmin) {
      saveLastBranding(activeBranding);
    }
  }, [
    auth.isLoggedIn,
    isSuperAdmin,
    store.profile.mobileAppIcon,
    store.profile.iconPreset,
    store.profile.iconColor,
    store.profile.shopNameTa,
    store.profile.shopNameEn,
    store.lang,
    t.appName,
  ]);

  // Auto-sync Android launcher icon when Settings / cloud sync updates mobileAppIcon
  useEffect(() => {
    if (!auth.isLoggedIn || isSuperAdmin || !isNativeCapacitorApp()) return;
    const desired = sanitizeMobileAppIcon(store.profile.mobileAppIcon);
    let cancelled = false;
    (async () => {
      const current = await getNativeMobileAppIcon();
      if (!cancelled && current && current !== desired) {
        await setNativeMobileAppIcon(desired);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [auth.isLoggedIn, isSuperAdmin, store.profile.mobileAppIcon]);

  const handleSaveBill = useCallback(
    (items: BillLineItem[], paymentMode: 'cash' | 'upi', timestamp?: number) => {
      const saved = store.saveBill(items, paymentMode, '', timestamp);
      const savedDateKey = toDateKey(saved.timestamp);
      const dateSuffix = !isTodayDateKey(savedDateKey)
        ? ` (${formatDateKeyShort(savedDateKey, store.lang)})`
        : '';
      showToast(`${t.billSavedToast}${dateSuffix} · ${formatInr(saved.amount)}`, saved.id);
    },
    [store, t.billSavedToast, showToast]
  );

  const handleAddLedgerEntry = useCallback(
    (params: Parameters<typeof store.addLedgerEntry>[0]) => {
      const saved = store.addLedgerEntry(params);
      const label = params.type === 'expense' ? t.expenseSavedToast : t.incomeSavedToast;
      const savedDateKey = toDateKey(saved.timestamp);
      const dateSuffix = !isTodayDateKey(savedDateKey)
        ? ` (${formatDateKeyShort(savedDateKey, store.lang)})`
        : '';
      showToast(`${label}${dateSuffix} · ${formatInr(saved.amount)}`, saved.id);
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

  const handleAddExpenseCategoryQuick = useCallback(
    (input: { nameTa: string; nameEn: string }) => {
      const created = store.addExpenseCategory(input);
      if (created) {
        showToast(
          store.lang === 'ta'
            ? `செலவு வகை "${created.nameTa}" சேர்க்கப்பட்டது`
            : `Expense category "${created.nameEn}" added`
        );
      }
      return created;
    },
    [store, showToast]
  );

  const shopNavItems = useMemo<
    Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }>
  >(() => {
    const entryLabel = simpleMode ? t.navSimpleEntry : t.navExpense;
    const base = simpleMode
      ? [
          { id: 'expense' as AppTab, label: entryLabel, icon: Wallet },
          { id: 'ledger' as AppTab, label: t.navLedger, icon: BookOpen },
          { id: 'personal' as AppTab, label: t.navPersonal, icon: WalletCards },
        ]
      : [
          { id: 'billing' as AppTab, label: t.navBill, icon: Receipt },
          { id: 'expense' as AppTab, label: entryLabel, icon: Wallet },
          { id: 'ledger' as AppTab, label: t.navLedger, icon: BookOpen },
          { id: 'personal' as AppTab, label: t.navPersonal, icon: WalletCards },
        ];
    if (role === 'shop_admin') {
      return [...base, { id: 'shop_admin', label: t.navShopAdmin, icon: ShieldCheck }];
    }
    return [...base, { id: 'profile', label: t.navProfile, icon: User }];
  }, [role, t, simpleMode]);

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

  useEffect(() => {
    document.documentElement.lang = store.lang;
    const subtitle =
      store.lang === 'ta' ? 'கடை பில் & கணக்கு' : 'Shop Billing & Ledger';
    if (auth.isLoggedIn && !isSuperAdmin && shopDisplayName && shopDisplayName !== t.appName) {
      document.title = `${shopDisplayName} — ${t.appName}`;
    } else {
      document.title = `${configuredAppName} — ${subtitle}`;
    }
  }, [store.lang, auth.isLoggedIn, isSuperAdmin, shopDisplayName, configuredAppName, t.appName]);

  const dbAlertBanner = !dbAlertDismissed ? (
    <DbHealthAlertBanner
      status={dbHealth.status}
      detail={dbHealth.detail}
      checking={dbChecking}
      lang={store.lang}
      showTechnicalDetails={isSuperAdmin}
      onRetry={() => {
        setDbAlertDismissed(false);
        void checkDbHealth();
      }}
      onDismiss={() => setDbAlertDismissed(true)}
    />
  ) : null;

  const mobilePrimaryTabs = useMemo<
    Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }>
  >(() => {
    const entryLabel = simpleMode ? t.navSimpleEntry : t.navExpense;
    if (simpleMode) {
      return [
        { id: 'expense', label: entryLabel, icon: Wallet },
        { id: 'ledger', label: t.navLedger, icon: BookOpen },
      ];
    }
    return [
      { id: 'billing', label: t.navBill, icon: Receipt },
      { id: 'expense', label: entryLabel, icon: Wallet },
      { id: 'ledger', label: t.navLedger, icon: BookOpen },
    ];
  }, [t, simpleMode]);

  const isSecondaryTab =
    !isSuperAdmin &&
    (activeTab === 'personal' || activeTab === 'shop_admin' || activeTab === 'profile');

  const mobileHeaderTitle = useMemo(() => {
    if (isSuperAdmin) return configuredAppName;
    if (activeTab === 'personal') return t.navPersonal;
    if (activeTab === 'profile') return t.navProfile;
    if (activeTab === 'shop_admin') {
      const ta = store.lang === 'ta';
      switch (shopAdminSection) {
        case 'products':
          return ta ? 'பொருட்கள் & விலை' : 'Products & Prices';
        case 'expense_categories':
          return ta ? 'செலவு வகைகள்' : 'Expense Categories';
        case 'checklist':
          return ta ? 'பட்டியல் திருத்தம்' : 'Edit Checklist';
        case 'staff':
          return t.staffOtpTab;
        case 'contacts':
          return t.contactsTitle;
        case 'presets':
          return ta ? 'கடை & அமைப்பு' : 'Shop & Preferences';
        case 'sync':
          return ta ? 'சின்க் & பேக்கப்' : 'Sync & Backup';
        default:
          return t.navShopAdmin;
      }
    }
    return shopDisplayName;
  }, [isSuperAdmin, configuredAppName, activeTab, shopAdminSection, store.lang, t, shopDisplayName]);

  if (auth.restoring) {
    return (
      <div className="min-h-screen bg-[#F2F4F7] flex flex-col">
        {dbAlertBanner}
        <div className="flex-1 flex items-center justify-center px-4">
          <div className="text-center space-y-3">
            <div className="w-9 h-9 border-[3px] border-[#0D6E52]/20 border-t-[#0D6E52] rounded-full animate-spin mx-auto" />
            <p className="text-sm font-bold tracking-tight text-slate-800">{configuredAppName}</p>
          </div>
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
          topBanner={dbAlertBanner}
        />

        <AppUpdateModal
          update={appUpdate.availableUpdate}
          lang={store.lang}
          onDismiss={appUpdate.dismissUpdate}
        />

        {toast && (
          <div className="fixed top-[calc(max(var(--safe-area-inset-top,0px),env(safe-area-inset-top,0px))+4rem)] left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md">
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

  // Post-password PIN Setup OR Persistent Android PIN Unlock screen (Android app only)
  if (isPinOptionEnabled() && pinGate !== 'none') {
    const activeUserId = auth.user.id;
    return (
      <PinLockScreen
        mode={pinGate}
        lang={store.lang}
        userId={activeUserId}
        userName={auth.user.name}
        shopName={shopDisplayName}
        mobileAppIcon={!isSuperAdmin ? store.profile.mobileAppIcon : undefined}
        iconPreset={!isSuperAdmin ? store.profile.iconPreset : undefined}
        iconColor={!isSuperAdmin ? store.profile.iconColor : undefined}
        onToggleLang={store.toggleLang}
        onSuccess={() => {
          const wasSetup = pinGate === 'setup';
          setPinGate('none');
          if (wasSetup) {
            showToast(
              store.lang === 'ta'
                ? '4 இலக்க விரைவு PIN சேமிக்கப்பட்டது'
                : '4-digit quick PIN saved'
            );
          }
        }}
        onSkipSetup={() => setPinGate('none')}
        onUsePassword={() => {
          clearPinForUser(activeUserId);
          setPinGate('none');
          void auth.logout();
        }}
        topBanner={dbAlertBanner}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F2F4F7] text-slate-900 flex flex-col">
      {/* TOP BAR (clean, safe-area aware sticky header) */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-lg border-b border-slate-900/[0.06] pt-safe">
        <div className="max-w-7xl mx-auto h-[58px] px-3.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          {/* Zone 1: Back (on mobile secondary views) OR Brand Icon + Concise Title */}
          <div className="min-w-0 flex-1 md:flex-initial flex items-center gap-2">
            {isSecondaryTab && (
              <button
                type="button"
                onClick={() => setActiveTab(simpleMode ? 'expense' : 'billing')}
                aria-label={store.lang === 'ta' ? 'பின்செல்' : 'Back'}
                className="md:hidden w-9 h-9 -ml-1 rounded-xl bg-slate-100 hover:bg-slate-200/70 text-slate-700 flex items-center justify-center shrink-0 active:scale-[0.96] transition-all cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isSuperAdmin) {
                  setSuperAdminSection(defaultScreen as SuperAdminSection);
                } else {
                  const target =
                    simpleMode && defaultScreen === 'billing'
                      ? 'expense'
                      : (defaultScreen as AppTab);
                  setActiveTab(target);
                }
              }}
              className="min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
            >
              <span className={isSecondaryTab ? 'hidden md:inline-flex' : 'inline-flex'}>
                <ShopBrandIcon
                  mobileAppIcon={!isSuperAdmin ? store.profile.mobileAppIcon : undefined}
                  iconPreset={!isSuperAdmin ? store.profile.iconPreset : undefined}
                  iconColor={!isSuperAdmin ? store.profile.iconColor : undefined}
                  alt={shopDisplayName}
                  size="sm"
                />
              </span>
              <span className="min-w-0 truncate whitespace-nowrap text-[17px] sm:text-lg font-bold tracking-tight text-slate-900 leading-snug">
                <span className="md:hidden">{mobileHeaderTitle}</span>
                <span className="hidden md:inline">{shopDisplayName}</span>
              </span>
            </button>
          </div>

          {/* Zone 2: Desktop Navigation Pills */}
          <nav className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-slate-100/90">
            {isSuperAdmin
              ? superAdminNavItems.map((item) => {
                  const active = superAdminSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSuperAdminSection(item.id)}
                      className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        active
                          ? 'bg-white text-[#0D6E52] shadow-[0_1px_3px_rgba(15,23,42,0.08)]'
                          : 'text-slate-600 hover:text-slate-900'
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
                      className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        active
                          ? 'bg-white text-[#0D6E52] shadow-[0_1px_3px_rgba(15,23,42,0.08)]'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
          </nav>

          {/* Zone 3: Mobile (single contextual checklist button) + Desktop actions */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Mobile: show compact Checklist trigger on primary shop screens only */}
            {!isSuperAdmin && !isSecondaryTab && (
              <button
                type="button"
                onClick={() => setDailyTodoOpen(true)}
                aria-label={t.dailyTodoTitle}
                title={t.dailyTodoTitle}
                className={`md:hidden min-h-[38px] px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.96] transition-all cursor-pointer ${
                  dailyTodo.allDone && dailyTodo.totalCount > 0
                    ? 'bg-[#E8F5F0] text-[#0D6E52]'
                    : 'bg-slate-100 hover:bg-slate-200/70 text-slate-700'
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

            {/* Mobile: Super Admin still gets quick language toggle */}
            {isSuperAdmin && (
              <button
                type="button"
                onClick={store.toggleLang}
                aria-label="Toggle Tamil / English"
                className="md:hidden min-h-[38px] px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.96] transition-all cursor-pointer"
              >
                <Languages className="w-3.5 h-3.5" />
                <span>{store.lang === 'ta' ? 'EN' : 'தமிழ்'}</span>
              </button>
            )}

            {/* Mobile: Super Admin Sign Out */}
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => void auth.logout()}
                aria-label={t.signOut}
                className="md:hidden min-h-[38px] min-w-[38px] rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-600 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}

            {/* Desktop actions */}
            <span className="hidden lg:inline px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600 whitespace-nowrap">
              {roleLabel}
            </span>

            {!isSuperAdmin && (
              <button
                type="button"
                onClick={() => setDailyTodoOpen(true)}
                aria-label={t.dailyTodoTitle}
                title={t.dailyTodoTitle}
                className={`hidden md:flex min-h-[38px] px-3 rounded-xl text-xs font-semibold items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.97] transition-all cursor-pointer ${
                  dailyTodo.allDone && dailyTodo.totalCount > 0
                    ? 'bg-[#E8F5F0] text-[#0D6E52]'
                    : 'bg-slate-100 hover:bg-slate-200/70 text-slate-700'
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
              className="hidden md:flex min-h-[38px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.97] transition-all cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{store.lang === 'ta' ? 'EN' : 'தமிழ்'}</span>
            </button>

            <button
              type="button"
              onClick={() => void auth.logout()}
              aria-label={t.signOut}
              title={`${auth.user.name} (${auth.user.email}) · ${t.signOut}`}
              className="hidden md:flex min-h-[38px] min-w-[38px] rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-600 items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {dbAlertBanner}

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-6 pt-4 pb-36 md:pb-12">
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
            {activeTab === 'billing' && !simpleMode && (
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
                todoDoneCount={dailyTodo.doneCount}
                todoTotalCount={dailyTodo.totalCount}
                todoAllDone={dailyTodo.allDone}
                onOpenDailyTodo={() => setDailyTodoOpen(true)}
              />
            )}

            {activeTab === 'expense' &&
              (simpleMode ? (
                <SimpleEntryView
                  lang={store.lang}
                  expenseCategories={store.expenseCategories}
                  entries={store.entries}
                  defaultPaymentMode={store.profile.defaultPaymentMode}
                  quickEntryTrigger={expenseQuickTrigger}
                  onAddExpenseCategory={handleAddExpenseCategoryQuick}
                  onAddEntry={handleAddLedgerEntry}
                  onDeleteEntry={(id) => {
                    store.deleteEntry(id);
                    showToast(store.lang === 'ta' ? 'பதிவு நீக்கப்பட்டது' : 'Entry deleted');
                  }}
                />
              ) : (
                <ExpenseView
                  lang={store.lang}
                  expenseCategories={store.expenseCategories}
                  entries={store.entries}
                  defaultPaymentMode={store.profile.defaultPaymentMode}
                  quickEntryTrigger={expenseQuickTrigger}
                  onAddExpenseCategory={handleAddExpenseCategoryQuick}
                  onAddEntry={handleAddLedgerEntry}
                  onDeleteEntry={(id) => {
                    store.deleteEntry(id);
                    showToast(store.lang === 'ta' ? 'பதிவு நீக்கப்பட்டது' : 'Entry deleted');
                  }}
                />
              ))}

            {activeTab === 'ledger' && (
              <LedgerView
                lang={store.lang}
                entries={store.entries}
                onRepeatBill={simpleMode ? undefined : handleRepeatFromLedger}
                onDeleteEntry={(id) => {
                  store.deleteEntry(id);
                  showToast(store.lang === 'ta' ? 'பதிவு நீக்கப்பட்டது' : 'Entry deleted');
                }}
              />
            )}

            {activeTab === 'personal' && (
              <PersonalExpenseView
                lang={store.lang}
                entries={personalExpenses.entries}
                categories={personalExpenses.categories}
                defaultPaymentMode={store.profile.defaultPaymentMode}
                onAddEntry={personalExpenses.addEntry}
                onUpdateEntry={personalExpenses.updateEntry}
                onDeleteEntry={personalExpenses.deleteEntry}
                onAddCategory={personalExpenses.addCategory}
                onDeleteCategory={personalExpenses.deleteCategory}
                onNotify={(msg) => showToast(msg)}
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
                expenseCategories={store.expenseCategories}
                entriesCount={store.entries.length}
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
                onAddProductCategory={store.addProductCategory}
                onUpdateProductCategory={store.updateProductCategory}
                onDeleteProductCategory={store.deleteProductCategory}
                onResetProductCategories={store.resetProductCategoriesToPreset}
                onAddExpenseCategory={store.addExpenseCategory}
                onUpdateExpenseCategory={store.updateExpenseCategory}
                onDeleteExpenseCategory={store.deleteExpenseCategory}
                onResetExpenseCategories={store.resetExpenseCategoriesToPreset}
                onUpdateProfile={store.updateProfile}
                onApplyPreset={store.applyShopPreset}
                onBackupToCloud={store.backupToCloud}
                onRestoreFromCloud={store.restoreFromCloud}
                onRefreshSyncStatus={store.refreshSyncStatus}
                onExportJson={store.exportBackupJson}
                onImportJson={store.importBackupJson}
                onChangePassword={auth.changePassword}
                contacts={importantContacts.contacts}
                onAddContact={importantContacts.addContact}
                onUpdateContact={importantContacts.updateContact}
                onToggleContactPin={importantContacts.togglePin}
                onDeleteContact={importantContacts.deleteContact}
                todos={dailyTodo.items}
                onAddTodo={dailyTodo.addItem}
                onUpdateTodo={dailyTodo.updateItem}
                onDeleteTodo={dailyTodo.deleteItem}
                onResetTodosToday={dailyTodo.resetToday}
                localTodosCount={dailyTodo.totalCount}
                onOpenLocalBackup={() => setLocalBackupOpen(true)}
                defaultScreen={defaultScreen}
                onChangeDefaultScreen={setDefaultScreen}
                simpleMode={simpleMode}
                onChangeSimpleMode={setSimpleMode}
                activeSection={shopAdminSection}
                onChangeSection={setShopAdminSection}
                onNotify={(msg) => showToast(msg)}
              />
            )}

            {activeTab === 'profile' && role === 'staff' && (
              <StaffProfileView
                lang={store.lang}
                user={auth.user}
                defaultScreen={defaultScreen}
                onChangeDefaultScreen={setDefaultScreen}
                simpleMode={simpleMode}
                onChangeSimpleMode={setSimpleMode}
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
        <div className="fixed top-[calc(max(var(--safe-area-inset-top,0px),env(safe-area-inset-top,0px))+4.25rem)] left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md animate-toast-in">
          <div
            role={toast.variant === 'error' ? 'alert' : 'status'}
            className={`rounded-2xl px-4 py-3 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.3)] flex items-center justify-between gap-3 ${
              toast.variant === 'error'
                ? 'bg-rose-700 text-white'
                : 'bg-slate-900/95 backdrop-blur-md text-white'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {toast.variant === 'error' && (
                <AlertTriangle className="w-4 h-4 text-rose-200 shrink-0 mt-0.5" />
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
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-xs font-bold text-emerald-300 hover:text-emerald-200 whitespace-nowrap cursor-pointer"
                >
                  {t.undo}
                </button>
              )}
              {toast.variant === 'error' && (
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  aria-label="Dismiss"
                  className="text-white/75 hover:text-white p-0.5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MOBILE FIXED BOTTOM TAB BAR (3-4 focused tabs + More Hub) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-lg border-t border-slate-900/[0.06] shadow-[0_-4px_20px_rgba(15,23,42,0.05)] pb-safe">
        {isSuperAdmin ? (
          <div className="grid grid-cols-4 h-[66px] px-2 items-center">
            {superAdminNavItems.map((item) => {
              const Icon = item.icon;
              const active = superAdminSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSuperAdminSection(item.id)}
                  className="h-full flex flex-col items-center justify-center gap-1 cursor-pointer"
                >
                  <span
                    className={`w-12 h-7 rounded-full flex items-center justify-center transition-colors ${
                      active ? 'bg-[#E8F5F0] text-[#0D6E52]' : 'text-slate-500'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${active ? 'stroke-[2.3]' : 'stroke-[1.9]'}`} />
                  </span>
                  <span
                    className={`text-[11px] leading-snug whitespace-nowrap truncate max-w-[84px] ${
                      active ? 'font-bold text-[#0D6E52]' : 'font-medium text-slate-500'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div
            className={`grid ${
              mobilePrimaryTabs.length === 2 ? 'grid-cols-3' : 'grid-cols-4'
            } h-[66px] px-2 items-center`}
          >
            {mobilePrimaryTabs.map((item) => {
              const Icon = item.icon;
              const active = !moreOpen && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    setActiveTab(item.id);
                  }}
                  className="h-full flex flex-col items-center justify-center gap-1 cursor-pointer"
                >
                  <span
                    className={`w-12 h-7 rounded-full flex items-center justify-center transition-colors ${
                      active ? 'bg-[#E8F5F0] text-[#0D6E52]' : 'text-slate-500'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${active ? 'stroke-[2.3]' : 'stroke-[1.9]'}`} />
                  </span>
                  <span
                    className={`text-[11px] leading-snug whitespace-nowrap truncate max-w-full px-0.5 ${
                      active ? 'font-bold text-[#0D6E52]' : 'font-medium text-slate-500'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}

            {/* More Hub Tab */}
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className="h-full flex flex-col items-center justify-center gap-1 cursor-pointer"
            >
              <span
                className={`relative w-12 h-7 rounded-full flex items-center justify-center transition-colors ${
                  moreOpen || isSecondaryTab ? 'bg-[#E8F5F0] text-[#0D6E52]' : 'text-slate-500'
                }`}
              >
                <LayoutGrid
                  className={`w-5 h-5 ${
                    moreOpen || isSecondaryTab ? 'stroke-[2.3]' : 'stroke-[1.9]'
                  }`}
                />
                {dailyTodo.totalCount > 0 && !dailyTodo.allDone && (
                  <span className="absolute top-1 right-2.5 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white" />
                )}
              </span>
              <span
                className={`text-[11px] leading-snug whitespace-nowrap ${
                  moreOpen || isSecondaryTab
                    ? 'font-bold text-[#0D6E52]'
                    : 'font-medium text-slate-500'
                }`}
              >
                {store.lang === 'ta' ? 'மேலும்' : 'More'}
              </span>
            </button>
          </div>
        )}
      </nav>

      {/* MOBILE MORE HUB SHEET */}
      {!isSuperAdmin && (
        <MoreHubSheet
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          lang={store.lang}
          user={auth.user}
          shopName={shopDisplayName}
          roleLabel={roleLabel}
          canManageShop={canManageShop}
          simpleMode={simpleMode}
          activeTab={activeTab}
          activeAdminSection={shopAdminSection}
          mobileAppIcon={store.profile.mobileAppIcon}
          iconPreset={store.profile.iconPreset}
          iconColor={store.profile.iconColor}
          productsCount={store.products.length}
          expenseCategoriesCount={store.expenseCategories.length}
          contactsCount={importantContacts.contacts.length}
          pendingSyncCount={store.pendingSyncCount}
          todoDoneCount={dailyTodo.doneCount}
          todoTotalCount={dailyTodo.totalCount}
          todoAllDone={dailyTodo.allDone}
          onNavigateTab={(tab) => setActiveTab(tab)}
          onNavigateAdminSection={(sec) => {
            setShopAdminSection(sec);
            setActiveTab('shop_admin');
          }}
          onOpenDailyTodo={() => setDailyTodoOpen(true)}
          onChangeSimpleMode={(enabled) => {
            setSimpleMode(enabled);
            showToast(enabled ? t.simpleModeEnabledToast : t.simpleModeDisabledToast);
          }}
          onToggleLang={store.toggleLang}
          onLogout={() => void auth.logout()}
        />
      )}
      {/* PER-SHOP DAILY CHECKLIST SHEET (TICK / UNTICK ONLY — EDIT IN SETTINGS) */}
      {!isSuperAdmin && (
        <DailyTodoSheet
          open={dailyTodoOpen}
          lang={store.lang}
          shopName={shopDisplayName}
          items={dailyTodo.items}
          doneCount={dailyTodo.doneCount}
          totalCount={dailyTodo.totalCount}
          onEnsureCurrentDay={dailyTodo.ensureCurrentDay}
          onToggle={dailyTodo.toggleItem}
          onClose={() => setDailyTodoOpen(false)}
        />
      )}

      {/* UNIFIED FULL SHOP BACKUP & RESTORE SHEET (HANDLES EVERYTHING) */}
      {canManageShop && (
        <LocalBackupSheet
          open={localBackupOpen}
          lang={store.lang}
          shopName={shopDisplayName}
          productsCount={store.products.length}
          entriesCount={store.entries.length}
          expenseCategoriesCount={store.expenseCategories.length}
          contactsCount={importantContacts.contacts.length}
          dailyChecksCount={dailyTodo.totalCount}
          onBuildBackupJson={store.exportBackupJson}
          onRestoreBackup={store.applyFullBackupPayload}
          onNotify={(msg) => showToast(msg)}
          onClose={() => setLocalBackupOpen(false)}
        />
      )}

      {/* AUTO ANDROID APK UPDATE POPUP (Native Android only) */}
      <AppUpdateModal
        update={appUpdate.availableUpdate}
        lang={store.lang}
        onDismiss={appUpdate.dismissUpdate}
      />
    </div>
  );
}
