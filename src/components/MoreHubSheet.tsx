import React from 'react';
import {
  Cloud,
  Languages,
  ListChecks,
  LogOut,
  Package,
  Phone,
  Sliders,
  Sparkles,
  Tag,
  User,
  Users,
  WalletCards,
} from 'lucide-react';
import type {
  AppTab,
  Language,
  MobileAppIconKey,
  ShopIconPreset,
  UserAccount,
} from '../types/shop';
import type { AdminSection } from './ShopAdminView';
import { getText } from '../data/i18n';
import { ShopBrandIcon } from './ShopBrandIcon';
import { BottomSheet, ListRow, SectionHeader, SegmentedControl, SurfaceCard } from './ui';

interface MoreHubSheetProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  user: UserAccount;
  shopName: string;
  roleLabel: string;
  canManageShop: boolean;
  simpleMode: boolean;
  activeTab: AppTab;
  activeAdminSection: AdminSection;
  mobileAppIcon?: MobileAppIconKey;
  iconPreset?: ShopIconPreset;
  iconColor?: string;
  productsCount: number;
  expenseCategoriesCount: number;
  contactsCount: number;
  pendingSyncCount: number;
  todoDoneCount: number;
  todoTotalCount: number;
  todoAllDone: boolean;
  onNavigateTab: (tab: AppTab) => void;
  onNavigateAdminSection: (section: AdminSection) => void;
  onOpenDailyTodo: () => void;
  onChangeSimpleMode: (enabled: boolean) => void;
  onToggleLang: () => void;
  onLogout: () => void;
}

export function MoreHubSheet({
  open,
  onClose,
  lang,
  user,
  shopName,
  roleLabel,
  canManageShop,
  simpleMode,
  activeTab,
  activeAdminSection,
  mobileAppIcon,
  iconPreset,
  iconColor,
  productsCount,
  expenseCategoriesCount,
  contactsCount,
  pendingSyncCount,
  todoDoneCount,
  todoTotalCount,
  todoAllDone,
  onNavigateTab,
  onNavigateAdminSection,
  onOpenDailyTodo,
  onChangeSimpleMode,
  onToggleLang,
  onLogout,
}: MoreHubSheetProps) {
  const t = getText(lang);
  const ta = lang === 'ta';

  const handleNav = (tab: AppTab) => {
    onClose();
    onNavigateTab(tab);
  };

  const handleAdminNav = (sec: AdminSection) => {
    onClose();
    onNavigateAdminSection(sec);
  };

  const isActiveAdmin = (sec: AdminSection) =>
    activeTab === 'shop_admin' && activeAdminSection === sec;

  const badge = (value: string | number, highlight = false) => (
    <span
      className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold tabular-nums ${
        highlight ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'
      }`}
    >
      {value}
    </span>
  );

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={ta ? 'மேலும்' : 'More'}
      subtitle={shopName}
    >
      <div className="space-y-5">
        {/* Identity Card */}
        <SurfaceCard padded={false} muted className="p-4 flex items-center gap-3.5">
          <ShopBrandIcon
            mobileAppIcon={mobileAppIcon}
            iconPreset={iconPreset}
            iconColor={iconColor}
            alt={shopName}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold text-slate-900 truncate leading-snug">
              {user.name}
            </p>
            <p className="text-xs text-slate-500 truncate mt-0.5">{user.email}</p>
          </div>
          <span className="shrink-0 px-2.5 py-1 rounded-full bg-white text-[#0D6E52] text-[11px] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
            {roleLabel}
          </span>
        </SurfaceCard>

        {/* Quick Tools */}
        <div className="space-y-2">
          <SectionHeader title={ta ? 'விரைவு கருவிகள்' : 'Quick Access'} />
          <SurfaceCard padded={false} className="divide-y divide-slate-100">
            <ListRow
              icon={<WalletCards className="w-5 h-5" />}
              iconTone="brand"
              title={t.navPersonal}
              subtitle={ta ? 'தனிப்பட்ட செலவு பதிவுகள்' : 'Track personal spending privately'}
              trailing={
                activeTab === 'personal' ? (
                  <span className="w-2 h-2 rounded-full bg-[#0D6E52]" />
                ) : undefined
              }
              showChevron
              onClick={() => handleNav('personal')}
            />
            <ListRow
              icon={<ListChecks className="w-5 h-5" />}
              iconTone={todoAllDone && todoTotalCount > 0 ? 'brand' : 'amber'}
              title={t.dailyTodoTitle}
              subtitle={
                todoTotalCount > 0
                  ? ta
                    ? `${todoDoneCount} / ${todoTotalCount} முடிந்தது`
                    : `${todoDoneCount} of ${todoTotalCount} completed`
                  : ta
                  ? 'தினசரி கடை சோதனைப் பட்டியல்'
                  : 'Daily shop open/close checklist'
              }
              trailing={
                todoTotalCount > 0 ? (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold tabular-nums ${
                      todoAllDone
                        ? 'bg-[#E8F5F0] text-[#0D6E52]'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {todoDoneCount}/{todoTotalCount}
                  </span>
                ) : undefined
              }
              showChevron
              onClick={() => {
                onClose();
                onOpenDailyTodo();
              }}
            />
            {!canManageShop && (
              <ListRow
                icon={<User className="w-5 h-5" />}
                iconTone="neutral"
                title={t.navProfile}
                subtitle={
                  ta
                    ? 'கணக்கு, முதல் திரை & எளிய முறை'
                    : 'Account, start screen & Simple Mode'
                }
                trailing={
                  activeTab === 'profile' ? (
                    <span className="w-2 h-2 rounded-full bg-[#0D6E52]" />
                  ) : undefined
                }
                showChevron
                onClick={() => handleNav('profile')}
              />
            )}
          </SurfaceCard>
        </div>

        {/* Direct Shop Admin Menus (no nested hub inside ShopAdminView) */}
        {canManageShop && (
          <div className="space-y-2">
            <SectionHeader title={ta ? 'கடை நிர்வாகம்' : 'Shop Admin'} />
            <SurfaceCard padded={false} className="divide-y divide-slate-100">
              {!simpleMode && (
                <ListRow
                  icon={<Package className="w-5 h-5" />}
                  iconTone="brand"
                  title={ta ? 'பொருட்கள் & விலை' : 'Products & Prices'}
                  subtitle={ta ? 'பொருட்களைச் சேர்க்கவும் மாற்றவும்' : 'Add items and update prices'}
                  trailing={
                    <>
                      {badge(productsCount)}
                      {isActiveAdmin('products') && (
                        <span className="w-2 h-2 rounded-full bg-[#0D6E52]" />
                      )}
                    </>
                  }
                  showChevron
                  onClick={() => handleAdminNav('products')}
                />
              )}
              <ListRow
                icon={<Tag className="w-5 h-5" />}
                iconTone="amber"
                title={ta ? 'செலவு வகைகள்' : 'Expense Categories'}
                subtitle={ta ? 'செலவு பிரிவுகளை நிர்வகிக்கவும்' : 'Customize shop expense tags'}
                trailing={
                  <>
                    {badge(expenseCategoriesCount)}
                    {isActiveAdmin('expense_categories') && (
                      <span className="w-2 h-2 rounded-full bg-[#0D6E52]" />
                    )}
                  </>
                }
                showChevron
                onClick={() => handleAdminNav('expense_categories')}
              />
              <ListRow
                icon={<ListChecks className="w-5 h-5" />}
                iconTone="brand"
                title={ta ? 'பட்டியல் திருத்தம்' : 'Edit Checklist'}
                subtitle={ta ? 'பணிகளைச் சேர், மாற்று, நீக்கு' : 'Add, edit or delete daily tasks'}
                trailing={
                  <>
                    {badge(todoTotalCount)}
                    {isActiveAdmin('checklist') && (
                      <span className="w-2 h-2 rounded-full bg-[#0D6E52]" />
                    )}
                  </>
                }
                showChevron
                onClick={() => handleAdminNav('checklist')}
              />
              <ListRow
                icon={<Users className="w-5 h-5" />}
                iconTone="upi"
                title={t.staffOtpTab}
                subtitle={ta ? 'ஊழியர் கணக்குகள் & OTP' : 'Manage staff accounts & OTP'}
                trailing={
                  isActiveAdmin('staff') ? (
                    <span className="w-2 h-2 rounded-full bg-[#0D6E52]" />
                  ) : undefined
                }
                showChevron
                onClick={() => handleAdminNav('staff')}
              />
              <ListRow
                icon={<Phone className="w-5 h-5" />}
                iconTone="neutral"
                title={t.contactsTitle}
                subtitle={ta ? 'முக்கிய கடை தொடர்புகள்' : 'Suppliers & important numbers'}
                trailing={
                  <>
                    {contactsCount > 0 && badge(contactsCount)}
                    {isActiveAdmin('contacts') && (
                      <span className="w-2 h-2 rounded-full bg-[#0D6E52]" />
                    )}
                  </>
                }
                showChevron
                onClick={() => handleAdminNav('contacts')}
              />
              <ListRow
                icon={<Sliders className="w-5 h-5" />}
                iconTone="brand"
                title={ta ? 'கடை & அமைப்பு' : 'Shop & Preferences'}
                subtitle={ta ? 'பெயர், ஐகான், முதல் திரை, எளிய முறை' : 'Name, icon, start screen & mode'}
                trailing={
                  isActiveAdmin('presets') ? (
                    <span className="w-2 h-2 rounded-full bg-[#0D6E52]" />
                  ) : undefined
                }
                showChevron
                onClick={() => handleAdminNav('presets')}
              />
              <ListRow
                icon={<Cloud className="w-5 h-5" />}
                iconTone={pendingSyncCount > 0 ? 'amber' : 'upi'}
                title={ta ? 'சின்க் & பேக்கப்' : 'Sync & Backup'}
                subtitle={ta ? 'மேக சேமிப்பு & JSON பேக்கப்' : 'Cloud sync & full JSON backup'}
                trailing={
                  <>
                    {pendingSyncCount > 0 && badge(pendingSyncCount, true)}
                    {isActiveAdmin('sync') && (
                      <span className="w-2 h-2 rounded-full bg-[#0D6E52]" />
                    )}
                  </>
                }
                showChevron
                onClick={() => handleAdminNav('sync')}
              />
            </SurfaceCard>
          </div>
        )}

        {/* Preferences: Simple Mode & Language */}
        <div className="space-y-2">
          <SectionHeader title={ta ? 'விருப்பங்கள்' : 'Preferences'} />
          <SurfaceCard padded={false} className="divide-y divide-slate-100">
            <ListRow
              icon={<Sparkles className="w-5 h-5" />}
              iconTone={simpleMode ? 'brand' : 'neutral'}
              title={t.simpleModeTitle}
              subtitle={
                simpleMode
                  ? ta
                    ? 'இயக்கப்பட்டுள்ளது — வரவு / செலவு மட்டும்'
                    : 'ON — Simple Income & Expense view'
                  : ta
                  ? 'முடக்கப்பட்டுள்ளது — முழு பில்லிங் வசதி'
                  : 'OFF — Full Billing & Menu mode'
              }
              onClick={() => onChangeSimpleMode(!simpleMode)}
              trailing={
                <span
                  role="switch"
                  aria-checked={simpleMode}
                  aria-label={t.simpleModeTitle}
                  className={`relative inline-flex h-7 w-12 items-center rounded-full shrink-0 transition-colors ${
                    simpleMode ? 'bg-[#0D6E52]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                      simpleMode ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
              }
            />
            <div className="p-3 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                <Languages className="w-4 h-4" />
              </div>
              <SegmentedControl<Language>
                size="sm"
                value={lang}
                onChange={(next) => {
                  if (next !== lang) onToggleLang();
                }}
                options={[
                  { value: 'ta', label: 'தமிழ்' },
                  { value: 'en', label: 'English' },
                ]}
              />
            </div>
          </SurfaceCard>
        </div>

        {/* Sign Out */}
        <SurfaceCard padded={false}>
          <ListRow
            icon={<LogOut className="w-5 h-5" />}
            danger
            title={t.signOut}
            onClick={() => {
              onClose();
              onLogout();
            }}
          />
        </SurfaceCard>
      </div>
    </BottomSheet>
  );
}
