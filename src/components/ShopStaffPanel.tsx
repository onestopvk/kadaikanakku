import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  RefreshCw,
  KeyRound,
  Copy,
  Mail,
  Trash2,
  Sparkles,
  Check,
  UserPlus,
} from 'lucide-react';
import type { Language, UserAccount } from '../types/shop';
import { apiRequest } from '../utils/api';
import { getText } from '../data/i18n';

interface ShopStaffPanelProps {
  lang: Language;
  shopName: string;
  token: string | null;
  onNotify: (msg: string) => void;
}

function generateRandomSixDigitOtp(): string {
  const bytes = new Uint32Array(1);
  window.crypto.getRandomValues(bytes);
  return String(100000 + (bytes[0] % 900000));
}

export function ShopStaffPanel({ lang, shopName, token, onNotify }: ShopStaffPanelProps) {
  const t = getText(lang);
  const [staff, setStaff] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add new staff form
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newOtp, setNewOtp] = useState(() => generateRandomSixDigitOtp());
  const [creating, setCreating] = useState(false);

  // Per-staff OTP drafts & in-memory share state (default password + latest OTP for copying/emailing)
  const [otpDrafts, setOtpDrafts] = useState<Record<string, string>>({});
  const [savedOtps, setSavedOtps] = useState<Record<string, string>>({});
  const [createdPasswords, setCreatedPasswords] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedResetIds, setExpandedResetIds] = useState<Record<string, boolean>>({});

  const loadStaff = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ ok: boolean; staff: UserAccount[] }>('/api/shop/staff', {
        adminToken: token,
      });
      setStaff(res.staff || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load staff list');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setCreating(true);
    setError(null);
    try {
      const cleanOtp = newOtp.trim();
      const res = await apiRequest<{
        ok: boolean;
        staff: UserAccount;
        defaultPassword: string;
      }>('/api/shop/staff', {
        method: 'POST',
        body: {
          name: newName.trim(),
          email: newEmail.trim(),
          otp: cleanOtp || undefined,
        },
        adminToken: token,
      });

      setStaff((prev) => [res.staff, ...prev]);
      setCreatedPasswords((prev) => ({ ...prev, [res.staff.id]: res.defaultPassword }));
      if (cleanOtp) {
        setSavedOtps((prev) => ({ ...prev, [res.staff.id]: cleanOtp }));
      }
      setNewName('');
      setNewEmail('');
      setNewOtp(generateRandomSixDigitOtp());
      onNotify(
        lang === 'ta'
          ? `${res.staff.name} சேர்க்கப்பட்டார் · இயல்புநிலை கடவுச்சொல்: ${res.defaultPassword}`
          : `Added ${res.staff.name} · Default password: ${res.defaultPassword}`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to add staff';
      setError(msg);
      onNotify(msg);
    } finally {
      setCreating(false);
    }
  };

  const handleSetOtp = async (member: UserAccount) => {
    if (!token) return;
    const otp = (otpDrafts[member.id] || '').trim();
    if (otp.length < 4 || otp.length > 12) {
      onNotify(
        lang === 'ta'
          ? 'OTP குறைந்தது 4 இலக்கங்கள் இருக்க வேண்டும்'
          : 'OTP must be 4 to 12 digits/letters'
      );
      return;
    }

    setSavingId(member.id);
    const isResetFlow =
      member.status === 'verified' || Boolean(member.passwordResetRequestedAt);
    try {
      const res = await apiRequest<{ ok: boolean; staff: UserAccount }>(
        `/api/shop/staff/${encodeURIComponent(member.id)}/otp`,
        {
          method: 'POST',
          body: { otp, purpose: isResetFlow ? 'reset' : 'verify' },
          adminToken: token,
        }
      );
      setStaff((prev) => prev.map((s) => (s.id === member.id ? res.staff : s)));
      setSavedOtps((prev) => ({ ...prev, [member.id]: otp }));
      onNotify(
        isResetFlow
          ? lang === 'ta'
            ? `${member.email} கடவுச்சொல் மீட்டமைப்பு OTP சேமிக்கப்பட்டது`
            : `Password Reset OTP saved for ${member.email}`
          : lang === 'ta'
          ? `${member.email} கணக்கிற்கு OTP சேமிக்கப்பட்டது`
          : `OTP saved for ${member.email}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save OTP');
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteStaff = async (member: UserAccount) => {
    if (!token) return;
    try {
      await apiRequest(`/api/shop/staff/${encodeURIComponent(member.id)}`, {
        method: 'DELETE',
        adminToken: token,
      });
      setStaff((prev) => prev.filter((s) => s.id !== member.id));
      setConfirmDeleteId(null);
      onNotify(
        lang === 'ta'
          ? `${member.name} நீக்கப்பட்டார்`
          : `Removed ${member.name}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to remove staff');
    }
  };

  const buildShareMessage = (member: UserAccount, otpCode: string, defaultPw?: string) => {
    const isReset =
      member.otpPurpose === 'reset' ||
      member.status === 'verified' ||
      Boolean(member.passwordResetRequestedAt);
    if (isReset) {
      if (lang === 'ta') {
        return `வணக்கம் ${member.name},\n\n${shopName} (கடை கணக்கு) கடவுச்சொல் மீட்டமைப்பு OTP: ${otpCode}\n\nஉள்நுழைவு திரையில் "கடவுச்சொல் மறந்துவிட்டதா?" என்பதைத் தட்டி, உங்கள் மின்னஞ்சல் (${member.email}), இந்த OTP மற்றும் புதிய கடவுச்சொல்லை உள்ளிடவும்.`;
      }
      return `Hi ${member.name},\n\nYour ${shopName} (Kadai Kanakku) Password Reset OTP is: ${otpCode}\n\nOpen the app, tap "Forgot password?", enter your email (${member.email}), this Reset OTP, and choose your new password.`;
    }
    const emailPrefix = member.email.split('@')[0] || 'staff';
    const pwText = defaultPw || `${emailPrefix}@${new Date().getFullYear()}`;
    if (lang === 'ta') {
      return `வணக்கம் ${member.name},\n\n${shopName} (கடை கணக்கு) பணியாளர் கணக்கு விவரங்கள்:\nமின்னஞ்சல்: ${member.email}\nஇயல்புநிலை கடவுச்சொல்: ${pwText}\nOTP குறியீடு: ${otpCode}\n\nமுதலில் "OTP சரிபார்" பகுதியில் உங்கள் மின்னஞ்சல் & OTP உள்ளிட்டு கணக்கை செயல்படுத்தவும்.`;
    }
    return `Hi ${member.name},\n\nYour ${shopName} (Kadai Kanakku) Staff login details:\nEmail: ${member.email}\nDefault Password: ${pwText}\nOTP Code: ${otpCode}\n\nOpen the app, go to "Verify OTP" with your email & OTP code first, then sign in with your email and password.`;
  };

  const handleCopyShare = async (member: UserAccount, otpCode: string) => {
    const msg = buildShareMessage(member, otpCode, createdPasswords[member.id]);
    try {
      await navigator.clipboard.writeText(msg);
      onNotify(
        lang === 'ta' ? 'பணியாளர் விவரம் & OTP நகலெடுக்கப்பட்டது' : 'Staff login & OTP message copied'
      );
    } catch {
      onNotify(msg);
    }
  };

  const statusText = (member: UserAccount) => {
    if (member.passwordResetRequestedAt) {
      if (member.otpPurpose === 'reset' && member.otpSetAt && member.otpSetAt >= member.passwordResetRequestedAt) {
        return { label: t.resetOtpReadyStatus, cls: 'text-amber-700' };
      }
      return { label: t.resetRequestedStatus, cls: 'text-rose-700' };
    }
    if (member.status === 'verified') {
      if (member.otpPurpose === 'reset' && member.otpExpiresAt && member.otpExpiresAt > Date.now()) {
        return { label: t.resetOtpReadyStatus, cls: 'text-amber-700' };
      }
      return { label: t.verifiedStatus, cls: 'text-[#0D6E52]' };
    }
    if (member.status === 'otp_sent') return { label: t.otpSentStatus, cls: 'text-amber-700' };
    return { label: t.pendingOtpStatus, cls: 'text-rose-700' };
  };

  // Preview the auto-generated default password as admin types staff email
  const previewEmail = newEmail.trim().toLowerCase();
  const previewDefaultPassword = previewEmail.includes('@')
    ? `${previewEmail.split('@')[0]}@${new Date().getFullYear()}`
    : '';

  return (
    <div className="space-y-4">
      {/* Add New Staff Form */}
      <form
        onSubmit={handleAddStaff}
        className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-[#0D6E52]" />
          <h3 className="text-base font-semibold text-slate-900">{t.addStaffTitle}</h3>
        </div>
        <p className="text-xs text-slate-500 leading-relaxed">{t.staffDefaultPassHint}</p>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.staffNameLabel} *
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={lang === 'ta' ? 'எ.கா: ரவி' : 'e.g. Ravi'}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.staffEmailLabel} *
            </label>
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="ravi@gmail.com"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.otpLabel}
            </label>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={12}
                  value={newOtp}
                  onChange={(e) => setNewOtp(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
                  placeholder={t.enterOtpPlaceholder}
                  className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-slate-200 font-mono tabular-nums text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                />
              </div>
              <button
                type="button"
                onClick={() => setNewOtp(generateRandomSixDigitOtp())}
                className="min-h-[44px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#0D6E52]" />
                <span>{t.generateOtp}</span>
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full min-h-[44px] px-4 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99]"
          >
            <UserPlus className="w-4 h-4" />
            <span>{creating ? '...' : t.addStaffBtn}</span>
          </button>
        </div>

        {previewDefaultPassword && (
          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2">
            {t.defaultPasswordLabel}:{' '}
            <span className="font-mono font-bold text-slate-900">{previewDefaultPassword}</span>
          </p>
        )}
      </form>

      {/* Staff List Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Users className="w-5 h-5 text-[#0D6E52] shrink-0" />
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-900">{t.staffOtpTab}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {staff.length} {lang === 'ta' ? 'பணியாளர்கள்' : 'staff members'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadStaff()}
          disabled={loading}
          aria-label="Refresh staff list"
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && (
        <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
          {error}
        </p>
      )}

      {/* Staff Rows */}
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
        {staff.length === 0 ? (
          <div className="py-10 px-4 text-center">
            <p className="text-sm font-medium text-slate-600">{t.noStaffYet}</p>
          </div>
        ) : (
          staff.map((member) => {
            const st = statusText(member);
            const draftOtp = otpDrafts[member.id] ?? '';
            const activeSavedOtp = savedOtps[member.id];
            const defaultPw =
              createdPasswords[member.id] ||
              `${member.email.split('@')[0] || 'staff'}@${new Date(member.createdAt).getFullYear()}`;
            const isDeleting = confirmDeleteId === member.id;
            const isResetMode =
              member.status === 'verified' ||
              Boolean(member.passwordResetRequestedAt) ||
              member.otpPurpose === 'reset';
            const showOtpControls =
              member.status !== 'verified' ||
              Boolean(member.passwordResetRequestedAt) ||
              Boolean(expandedResetIds[member.id]) ||
              Boolean(activeSavedOtp);
            const emailSubject = encodeURIComponent(
              isResetMode
                ? `${shopName} - Password Reset OTP`
                : `${shopName} - Staff Login & OTP`
            );
            const emailBody = encodeURIComponent(
              activeSavedOtp ? buildShareMessage(member, activeSavedOtp, defaultPw) : ''
            );

            return (
              <div key={member.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{member.name}</p>
                    <p className="text-xs text-slate-600 truncate mt-0.5">{member.email}</p>
                    <p className="text-xs mt-1">
                      <span className={`font-semibold ${st.cls}`}>{st.label}</span>
                      <span className="text-slate-400"> · </span>
                      <span className="text-slate-500">
                        {t.defaultPasswordLabel}:{' '}
                        <span className="font-mono font-semibold text-slate-700">{defaultPw}</span>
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
                        onClick={() => void handleDeleteStaff(member)}
                        className="min-h-[36px] px-3 rounded-lg bg-rose-700 text-white text-xs font-semibold"
                      >
                        {t.delete}
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {member.status === 'verified' && !member.passwordResetRequestedAt && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedResetIds((prev) => ({
                              ...prev,
                              [member.id]: !prev[member.id],
                            }))
                          }
                          className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-[#0D6E52]" />
                          <span>{t.issueResetOtpBtn}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(member.id)}
                        aria-label={t.delete}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-rose-700 hover:bg-rose-50 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* OTP Entry & Manual Send Controls (Unverified onboarding OR Password Reset OTP) */}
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
                              [member.id]: e.target.value.replace(/[^a-zA-Z0-9]/g, ''),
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
                            [member.id]: generateRandomSixDigitOtp(),
                          }))
                        }
                        className="min-h-[42px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#0D6E52]" />
                        <span>{t.generateOtp}</span>
                      </button>

                      <button
                        type="button"
                        disabled={savingId === member.id || draftOtp.trim().length < 4}
                        onClick={() => void handleSetOtp(member)}
                        className="min-h-[42px] px-4 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{savingId === member.id ? '...' : t.saveOtp}</span>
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
                            onClick={() => void handleCopyShare(member, activeSavedOtp)}
                            className="min-h-[36px] px-3 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>{isResetMode ? t.copyResetOtpMsg : t.copyCredentialsMsg}</span>
                          </button>
                          <a
                            href={`mailto:${encodeURIComponent(member.email)}?subject=${emailSubject}&body=${emailBody}`}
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
  );
}
