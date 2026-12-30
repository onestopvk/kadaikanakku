import React, { useState } from 'react';
import { User, KeyRound, LogOut, Store } from 'lucide-react';
import type { Language, UserAccount } from '../types/shop';
import { getText } from '../data/i18n';
import { DefaultScreenCard } from './DefaultScreenCard';
import { SimpleModeCard } from './SimpleModeCard';
import { ApkDownloadCard } from './ApkDownloadCard';
import type { DefaultScreenId } from '../hooks/useDefaultScreen';

interface StaffProfileViewProps {
  lang: Language;
  user: UserAccount;
  defaultScreen: DefaultScreenId;
  onChangeDefaultScreen: (screen: DefaultScreenId) => void;
  simpleMode: boolean;
  onChangeSimpleMode: (enabled: boolean) => void;
  onChangePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onLogout: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export function StaffProfileView({
  lang,
  user,
  defaultScreen,
  onChangeDefaultScreen,
  simpleMode,
  onChangeSimpleMode,
  onChangePassword,
  onLogout,
  onNotify,
}: StaffProfileViewProps) {
  const t = getText(lang);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setIsError(false);

    if (newPassword.trim().length < 6) {
      setIsError(true);
      setMessage(lang === 'ta' ? 'குறைந்தது 6 எழுத்துகள் தேவை' : 'Password must be at least 6 characters');
      return;
    }

    setBusy(true);
    const res = await onChangePassword(currentPassword, newPassword);
    setBusy(false);

    if (res.ok) {
      setCurrentPassword('');
      setNewPassword('');
      const okMsg = lang === 'ta' ? 'கடவுச்சொல் மாற்றப்பட்டது' : 'Password updated successfully';
      setMessage(okMsg);
      onNotify(okMsg);
    } else {
      setIsError(true);
      setMessage(res.error || 'Failed to update password');
    }
  };

  return (
    <div className="max-w-lg mx-auto space-y-4">
      {/* Account Summary */}
      <div className="surface-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#0D6E52] flex items-center justify-center shrink-0">
            <User className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 truncate">{user.name}</h2>
            <p className="text-xs text-slate-500 truncate">
              {user.email} · {t.roleStaff}
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-600">
          <Store className="w-4 h-4 text-[#0D6E52] shrink-0" />
          <span className="font-medium text-slate-900">{user.shopName}</span>
        </div>

        {user.mustChangePassword && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-3 text-xs text-amber-950 leading-relaxed">
            {t.defaultPasswordWarning}
          </div>
        )}
      </div>

      {/* Elder-Friendly Simple Mode Toggle */}
      <SimpleModeCard
        lang={lang}
        enabled={simpleMode}
        onChange={onChangeSimpleMode}
        onNotify={onNotify}
      />

      {/* Default Screen on Load */}
      <DefaultScreenCard
        lang={lang}
        role={user.role}
        value={defaultScreen}
        simpleMode={simpleMode}
        onChange={onChangeDefaultScreen}
        onNotify={onNotify}
      />

      {/* Web-only Android APK Download */}
      <ApkDownloadCard lang={lang} />

      {/* Change Password Form */}
      <div className="surface-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#0D6E52]" />
          <h3 className="text-base font-semibold text-slate-900">{t.changePasswordTitle}</h3>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.currentPasswordLabel}
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              className="w-full min-h-[48px] px-4 rounded-2xl bg-slate-100/80 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.newPasswordLabel}
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              className="w-full min-h-[48px] px-4 rounded-2xl bg-slate-100/80 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30"
            />
          </div>

          {message && (
            <p
              className={`text-xs font-medium rounded-xl px-3.5 py-2.5 border ${
                isError
                  ? 'text-rose-700 bg-rose-50 border-rose-200'
                  : 'text-[#0D6E52] bg-emerald-50 border-[#0D6E52]/30'
              }`}
            >
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[48px] rounded-2xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-sm font-bold shadow-[0_4px_14px_-2px_rgba(13,110,82,0.35)] active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
          >
            {busy ? '...' : t.updatePasswordBtn}
          </button>
        </form>
      </div>

      {/* Sign Out */}
      <button
        type="button"
        onClick={() => void onLogout()}
        className="w-full min-h-[50px] rounded-2xl surface-card hover:bg-rose-50 text-rose-600 text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <LogOut className="w-4 h-4" />
        <span>{t.signOut}</span>
      </button>
    </div>
  );
}
