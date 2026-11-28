import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ShieldCheck,
  Store,
  Users,
  Layers,
  RefreshCw,
  KeyRound,
  Sparkles,
  Check,
  Copy,
  Mail,
  Trash2,
  Search,
  Pencil,
  X,
} from 'lucide-react';
import type {
  Language,
  ShopPresetTemplate,
  SuperAdminSection,
  UserAccount,
} from '../types/shop';
import { apiRequest } from '../utils/api';
import { getText } from '../data/i18n';
import { SuperAdminPresetsPanel } from './SuperAdminPresetsPanel';
import { DefaultScreenCard } from './DefaultScreenCard';
import type { DefaultScreenId } from '../hooks/useDefaultScreen';

interface SuperAdminViewProps {
  lang: Language;
  token: string | null;
  currentUser: UserAccount;
  activeSection: SuperAdminSection;
  onChangeSection: (section: SuperAdminSection) => void;
  defaultScreen: DefaultScreenId;
  onChangeDefaultScreen: (screen: DefaultScreenId) => void;
  presetsList: ShopPresetTemplate[];
  onSavePreset: (
    token: string | null,
    preset: ShopPresetTemplate
  ) => Promise<{ ok: boolean; preset?: ShopPresetTemplate; error?: string }>;
  onDeletePreset: (
    token: string | null,
    type: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onResetPresetDefaults: (token: string | null) => Promise<{ ok: boolean; error?: string }>;
  onNotify: (msg: string) => void;
}

function generateRandomSixDigitOtp(): string {
  const bytes = new Uint32Array(1);
  window.crypto.getRandomValues(bytes);
  return String(100000 + (bytes[0] % 900000));
}

export function SuperAdminView({
  lang,
  token,
  currentUser,
  activeSection,
  onChangeSection,
  defaultScreen,
  onChangeDefaultScreen,
  presetsList,
  onSavePreset,
  onDeletePreset,
  onResetPresetDefaults,
  onNotify,
}: SuperAdminViewProps) {
  const t = getText(lang);
  const [shopAdmins, setShopAdmins] = useState<UserAccount[]>([]);
  const [staff, setStaff] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [otpDrafts, setOtpDrafts] = useState<Record<string, string>>({});
  const [savedOtps, setSavedOtps] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedResetIds, setExpandedResetIds] = useState<Record<string, boolean>>({});

  // Support inline edit for a shop / shop admin / staff
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [editName, setEditName] = useState('');
  const [editShopName, setEditShopName] = useState('');
  const [editShopType, setEditShopType] = useState('');
  const [editBusy, setEditBusy] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        shopAdmins: UserAccount[];
        staff: UserAccount[];
      }>('/api/superadmin/overview', {
        adminToken: token,
      });
      setShopAdmins(res.shopAdmins || []);
      setStaff(res.staff || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load shops & staff');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const presetLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of presetsList) {
      map.set(p.type, lang === 'ta' ? p.labelTa : p.labelEn);
    }
    return map;
  }, [presetsList, lang]);

  const staffCountByShop = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of staff) {
      map.set(s.shopId, (map.get(s.shopId) || 0) + 1);
    }
    return map;
  }, [staff]);

  const pendingCount = useMemo(
    () =>
      [...shopAdmins, ...staff].filter(
        (u) => u.status !== 'verified' || Boolean(u.passwordResetRequestedAt)
      ).length,
    [shopAdmins, staff]
  );

  const visibleList = useMemo(() => {
    const base = activeSection === 'shops' ? shopAdmins : staff;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.shopName.toLowerCase().includes(q) ||
        u.shopType.toLowerCase().includes(q)
    );
  }, [activeSection, shopAdmins, staff, search]);

  const handleSetOtp = async (target: UserAccount) => {
    if (!token) return;
    const otp = (otpDrafts[target.id] || '').trim();
    if (otp.length < 4 || otp.length > 12) {
      onNotify(
        lang === 'ta'
          ? 'OTP குறைந்தது 4 இலக்கங்கள் இருக்க வேண்டும்'
          : 'OTP must be 4 to 12 digits/letters'
      );
      return;
    }

    setSavingId(target.id);
    const isResetFlow =
      target.status === 'verified' || Boolean(target.passwordResetRequestedAt);
    try {
      const res = await apiRequest<{ ok: boolean; user: UserAccount }>(
        `/api/superadmin/users/${encodeURIComponent(target.id)}/otp`,
        {
          method: 'POST',
          body: { otp, purpose: isResetFlow ? 'reset' : 'verify' },
          adminToken: token,
        }
      );

      if (target.role === 'shop_admin') {
        setShopAdmins((prev) => prev.map((u) => (u.id === target.id ? res.user : u)));
      } else {
        setStaff((prev) => prev.map((u) => (u.id === target.id ? res.user : u)));
      }
      setSavedOtps((prev) => ({ ...prev, [target.id]: otp }));
      onNotify(
        isResetFlow
          ? lang === 'ta'
            ? `${target.email} கடவுச்சொல் மீட்டமைப்பு OTP அமைக்கப்பட்டது`
            : `Password Reset OTP set for ${target.email}`
          : lang === 'ta'
          ? `${target.email} கணக்கிற்கு OTP அமைக்கப்பட்டது`
          : `OTP set for ${target.email}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to set OTP');
    } finally {
      setSavingId(null);
    }
  };

  const openEditUser = (target: UserAccount) => {
    setEditingUser(target);
    setEditName(target.name);
    setEditShopName(target.shopName);
    setEditShopType(target.shopType);
  };

  const handleSaveUserSupportEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !editingUser) return;
    setEditBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; user: UserAccount }>(
        `/api/superadmin/users/${encodeURIComponent(editingUser.id)}`,
        {
          method: 'PATCH',
          body:
            editingUser.role === 'shop_admin'
              ? {
                  name: editName.trim(),
                  shopName: editShopName.trim(),
                  shopType: editShopType,
                }
              : { name: editName.trim() },
          adminToken: token,
        }
      );

      if (editingUser.role === 'shop_admin') {
        setShopAdmins((prev) => prev.map((u) => (u.id === editingUser.id ? res.user : u)));
        setStaff((prev) =>
          prev.map((s) =>
            s.shopId === res.user.shopId
              ? { ...s, shopName: res.user.shopName, shopType: res.user.shopType }
              : s
          )
        );
      } else {
        setStaff((prev) => prev.map((u) => (u.id === editingUser.id ? res.user : u)));
      }
      setEditingUser(null);
      onNotify(lang === 'ta' ? 'விவரங்கள் புதுப்பிக்கப்பட்டன' : 'Account details updated');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setEditBusy(false);
    }
  };

  const handleDeleteUser = async (target: UserAccount) => {
    if (!token) return;
    try {
      await apiRequest(`/api/superadmin/users/${encodeURIComponent(target.id)}`, {
        method: 'DELETE',
        adminToken: token,
      });
      if (target.role === 'shop_admin') {
        setShopAdmins((prev) => prev.filter((u) => u.id !== target.id));
        setStaff((prev) => prev.filter((s) => s.shopId !== target.shopId));
      } else {
        setStaff((prev) => prev.filter((u) => u.id !== target.id));
      }
      setConfirmDeleteId(null);
      onNotify(lang === 'ta' ? `${target.name} நீக்கப்பட்டது` : `Removed ${target.name}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete user');
    }
  };

  const buildOtpMessage = (target: UserAccount, otpCode: string) => {
    const isReset =
      target.otpPurpose === 'reset' ||
      target.status === 'verified' ||
      Boolean(target.passwordResetRequestedAt);
    if (isReset) {
      if (lang === 'ta') {
        return `வணக்கம் ${target.name},\n\n${target.shopName} (கடை கணக்கு) கடவுச்சொல் மீட்டமைப்பு OTP: ${otpCode}\n\nஉள்நுழைவு திரையில் "கடவுச்சொல் மறந்துவிட்டதா?" என்பதைத் தட்டி, உங்கள் மின்னஞ்சல் (${target.email}), இந்த OTP மற்றும் புதிய கடவுச்சொல்லை உள்ளிடவும்.`;
      }
      return `Hi ${target.name},\n\nYour Password Reset OTP for ${target.shopName} (Kadai Kanakku) is: ${otpCode}\n\nOpen the app, tap "Forgot password?", enter your email (${target.email}), this Reset OTP, and choose your new password.`;
    }
    if (lang === 'ta') {
      return `வணக்கம் ${target.name},\n\n${target.shopName} (கடை கணக்கு) உங்கள் OTP குறியீடு: ${otpCode}\n\n"OTP சரிபார்" பகுதியில் உங்கள் மின்னஞ்சல் (${target.email}) மற்றும் இந்த OTP-ஐ உள்ளிட்டு கணக்கை செயல்படுத்தவும்.`;
    }
    return `Hi ${target.name},\n\nYour OTP for ${target.shopName} (Kadai Kanakku) is: ${otpCode}\n\nOpen the app, go to "Verify OTP", enter your email (${target.email}) and this OTP code to activate your account.`;
  };

  const handleCopyOtp = async (target: UserAccount, otpCode: string) => {
    const msg = buildOtpMessage(target, otpCode);
    try {
      await navigator.clipboard.writeText(msg);
      onNotify(lang === 'ta' ? 'OTP செய்தி நகலெடுக்கப்பட்டது' : 'OTP message copied');
    } catch {
      onNotify(msg);
    }
  };

  const statusMeta = (u: UserAccount) => {
    if (u.passwordResetRequestedAt) {
      if (u.otpPurpose === 'reset' && u.otpSetAt && u.otpSetAt >= u.passwordResetRequestedAt) {
        return { label: t.resetOtpReadyStatus, cls: 'text-amber-700' };
      }
      return { label: t.resetRequestedStatus, cls: 'text-rose-700' };
    }
    if (u.status === 'verified') {
      if (u.otpPurpose === 'reset' && u.otpExpiresAt && u.otpExpiresAt > Date.now()) {
        return { label: t.resetOtpReadyStatus, cls: 'text-amber-700' };
      }
      return { label: t.verifiedStatus, cls: 'text-[#0D6E52]' };
    }
    if (u.status === 'otp_sent') return { label: t.otpSentStatus, cls: 'text-amber-700' };
    return { label: t.pendingOtpStatus, cls: 'text-rose-700' };
  };

  return (
    <div className="space-y-5">
      {/* Platform Overview Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {t.superAdminTitle}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {t.superAdminSubtitle} · {currentUser.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            aria-label="Refresh overview"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Platform KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
          <button
            type="button"
            onClick={() => onChangeSection('shops')}
            className="rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-100 p-3 text-center transition-colors"
          >
            <p className="text-[11px] text-slate-500">{t.allShopsTab}</p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {shopAdmins.length}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onChangeSection('staff')}
            className="rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-100 p-3 text-center transition-colors"
          >
            <p className="text-[11px] text-slate-500">{t.allStaffTab}</p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {staff.length}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onChangeSection('presets')}
            className="rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-100 p-3 text-center transition-colors"
          >
            <p className="text-[11px] text-slate-500">{t.presetsTab}</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#0D6E52] mt-0.5">
              {presetsList.length}
            </p>
          </button>
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="text-[11px] text-slate-500">{t.pendingOtpStatus}</p>
            <p
              className={`text-xl font-bold font-mono tabular-nums mt-0.5 ${
                pendingCount > 0 ? 'text-amber-700' : 'text-[#0D6E52]'
              }`}
            >
              {pendingCount}
            </p>
          </div>
        </div>

        <DefaultScreenCard
          lang={lang}
          role={currentUser.role}
          value={defaultScreen}
          onChange={onChangeDefaultScreen}
          onNotify={onNotify}
          compact
        />
      </div>

      {/* Section Switcher Strip (mirrors desktop/mobile tabs nicely for quick switching) */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/70 rounded-xl">
        {(
          [
            { id: 'shops', label: t.allShopsTab, icon: Store, count: shopAdmins.length },
            { id: 'staff', label: t.allStaffTab, icon: Users, count: staff.length },
            { id: 'presets', label: t.presetsTab, icon: Layers, count: presetsList.length },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeSection(item.id)}
              className={`min-h-[42px] px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                active
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
              <span className="hidden sm:inline font-mono text-[11px] text-slate-400">
                ({item.count})
              </span>
            </button>
          );
        })}
      </div>

      {/* SECTION: SHOP CATEGORIES & PRESETS */}
      {activeSection === 'presets' && (
        <SuperAdminPresetsPanel
          lang={lang}
          token={token}
          presetsList={presetsList}
          onSavePreset={onSavePreset}
          onDeletePreset={onDeletePreset}
          onResetDefaults={onResetPresetDefaults}
          onNotify={onNotify}
        />
      )}

      {/* SECTIONS: SHOPS & SHOP ADMINS / ALL STAFF */}
      {(activeSection === 'shops' || activeSection === 'staff') && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                lang === 'ta'
                  ? 'கடை, பெயர் அல்லது மின்னஞ்சல் தேடு...'
                  : 'Search shop, name, category, or email...'
              }
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
              {error}
            </p>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
            {visibleList.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-1">
                <p className="text-sm font-medium text-slate-600">
                  {activeSection === 'shops' ? t.noShopsYet : t.noStaffYet}
                </p>
                <p className="text-xs text-slate-500">
                  {activeSection === 'shops'
                    ? lang === 'ta'
                      ? 'புதிய கடை உரிமையாளர்கள் பதிவு செய்ததும் இங்கே தோன்றுவார்கள். அவர்களுக்கு OTP அமைத்து அனுப்பலாம்.'
                      : 'Newly signed-up Shop Admins will appear here so you can set and send their OTP.'
                    : lang === 'ta'
                    ? 'கடை நிர்வாகிகள் சேர்க்கும் பணியாளர்கள் அனைவரும் இங்கே தோன்றுவார்கள்.'
                    : 'Staff added by any Shop Admin will appear here.'}
                </p>
              </div>
            ) : (
              visibleList.map((u) => {
                const st = statusMeta(u);
                const draftOtp = otpDrafts[u.id] ?? '';
                const activeSavedOtp = savedOtps[u.id];
                const isDeleting = confirmDeleteId === u.id;
                const shopStaffCount = staffCountByShop.get(u.shopId) || 0;
                const shopCatLabel = presetLabelMap.get(u.shopType) || u.shopType;
                const isResetMode =
                  u.status === 'verified' ||
                  Boolean(u.passwordResetRequestedAt) ||
                  u.otpPurpose === 'reset';
                const showOtpControls =
                  u.status !== 'verified' ||
                  Boolean(u.passwordResetRequestedAt) ||
                  Boolean(expandedResetIds[u.id]) ||
                  Boolean(activeSavedOtp);
                const emailSubject = encodeURIComponent(
                  isResetMode
                    ? `${u.shopName} - Password Reset OTP`
                    : `${u.shopName} - Kadai Kanakku OTP`
                );
                const emailBody = encodeURIComponent(
                  activeSavedOtp ? buildOtpMessage(u, activeSavedOtp) : ''
                );

                return (
                  <div key={u.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {activeSection === 'shops' ? u.shopName : u.name}
                        </p>
                        <p className="text-xs text-slate-600 truncate mt-0.5">
                          {activeSection === 'shops'
                            ? `${u.name} · ${u.email}`
                            : `${u.email} · ${u.shopName}`}
                        </p>
                        <p className="text-xs mt-1">
                          <span className={`font-semibold ${st.cls}`}>{st.label}</span>
                          {activeSection === 'shops' && (
                            <>
                              <span className="text-slate-400"> · </span>
                              <span className="text-slate-600">{shopCatLabel}</span>
                              <span className="text-slate-400"> · </span>
                              <span className="text-slate-500">
                                {shopStaffCount} {lang === 'ta' ? 'பணியாளர்கள்' : 'staff'}
                              </span>
                            </>
                          )}
                          <span className="text-slate-400"> · </span>
                          <span className="text-slate-400">
                            {new Date(u.createdAt).toLocaleDateString(
                              lang === 'ta' ? 'ta-IN' : 'en-IN',
                              { day: 'numeric', month: 'short' }
                            )}
                          </span>
                        </p>
                      </div>

                      {isDeleting ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
                          >
                            {t.cancel}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteUser(u)}
                            className="min-h-[36px] px-3 rounded-lg bg-rose-700 text-white text-xs font-semibold"
                          >
                            {t.delete}
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 shrink-0">
                          {u.status === 'verified' && !u.passwordResetRequestedAt && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedResetIds((prev) => ({
                                  ...prev,
                                  [u.id]: !prev[u.id],
                                }))
                              }
                              className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                            >
                              <KeyRound className="w-3.5 h-3.5 text-[#0D6E52]" />
                              <span className="hidden sm:inline">{t.issueResetOtpBtn}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditUser(u)}
                            aria-label={t.editShopSupport}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(u.id)}
                            aria-label={t.delete}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* OTP Entry & Manual Send Controls (Onboarding OR Password Reset OTP) */}
                    {showOtpControls && (
                      <div className="space-y-2.5 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative flex-1 min-w-[160px]">
                            <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={12}
                              value={draftOtp}
                              onChange={(e) =>
                                setOtpDrafts((prev) => ({
                                  ...prev,
                                  [u.id]: e.target.value.replace(/[^a-zA-Z0-9]/g, ''),
                                }))
                              }
                              placeholder={t.enterOtpPlaceholder}
                              className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 font-mono tabular-nums text-sm font-bold tracking-wider text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setOtpDrafts((prev) => ({
                                ...prev,
                                [u.id]: generateRandomSixDigitOtp(),
                              }))
                            }
                            className="min-h-[42px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-[#0D6E52]" />
                            <span>{t.generateOtp}</span>
                          </button>

                          <button
                            type="button"
                            disabled={savingId === u.id || draftOtp.trim().length < 4}
                            onClick={() => void handleSetOtp(u)}
                            className="min-h-[42px] px-4 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap shrink-0"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{savingId === u.id ? '...' : t.saveOtp}</span>
                          </button>
                        </div>

                        {activeSavedOtp && (
                          <div className="rounded-xl bg-emerald-50/70 border border-[#0D6E52]/30 p-3 flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs text-emerald-950">
                              <span>{isResetMode ? `${t.resetOtpLabel}: ` : 'OTP: '}</span>
                              <span className="font-mono tabular-nums font-bold text-sm tracking-widest">
                                {activeSavedOtp}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleCopyOtp(u, activeSavedOtp)}
                                className="min-h-[36px] px-3 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>{isResetMode ? t.copyResetOtpMsg : t.copyOtpMsg}</span>
                              </button>
                              <a
                                href={`mailto:${encodeURIComponent(u.email)}?subject=${emailSubject}&body=${emailBody}`}
                                className="min-h-[36px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                              >
                                <Mail className="w-3.5 h-3.5" />
                                <span>{t.emailOtp}</span>
                              </a>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SUPPORT EDIT MODAL (EDIT SHOP NAME / SHOP CATEGORY / USER NAME) */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[2px]"
          onClick={() => setEditingUser(null)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-5 pb-safe shadow-xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">{t.editShopSupport}</h3>
                <p className="text-xs text-slate-500">{editingUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                aria-label={t.cancel}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUserSupportEdit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.fullName}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900"
                />
              </div>

              {editingUser.role === 'shop_admin' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t.shopNameLabel}
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={editShopName}
                      onChange={(e) => setEditShopName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t.shopTypeLabel}
                    </label>
                    <select
                      value={editShopType}
                      onChange={(e) => setEditShopType(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                    >
                      {presetsList.map((p) => (
                        <option key={p.type} value={p.type}>
                          {lang === 'ta' ? p.labelTa : p.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 text-sm font-medium text-slate-700"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={editBusy}
                  className="flex-[2] min-h-[44px] rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-sm font-semibold disabled:opacity-50"
                >
                  {editBusy ? '...' : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
