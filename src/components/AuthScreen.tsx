import React, { useState } from 'react';
import {
  Languages,
  Eye,
  EyeOff,
  Mail,
  UserPlus,
  KeyRound,
  LogIn,
  Store,
  ChevronDown,
  Layers,
  ArrowLeft,
} from 'lucide-react';
import type { Language, ShopPresetTemplate, ShopType, UserAccount } from '../types/shop';
import type { LoginResult } from '../hooks/useAuth';
import { getText } from '../data/i18n';
import { readLastBranding } from '../utils/shopBranding';
import { ShopBrandIcon } from './ShopBrandIcon';
import { ApkDownloadCard } from './ApkDownloadCard';

type AuthMode = 'login' | 'signup' | 'verify_otp' | 'forgot_password';

interface AuthScreenProps {
  lang: Language;
  presetsList: ShopPresetTemplate[];
  onRefreshPresets?: () => void;
  onToggleLang: () => void;
  authError: string | null;
  onClearError: () => void;
  onLogin: (email: string, password: string) => Promise<LoginResult>;
  onSignupShopAdmin: (params: {
    name: string;
    shopName: string;
    shopType: ShopType;
    email: string;
    password: string;
  }) => Promise<{ ok: boolean; user?: UserAccount; error?: string }>;
  onVerifyOtp: (
    email: string,
    otp: string
  ) => Promise<{ ok: boolean; user?: UserAccount; error?: string }>;
  onRequestPasswordReset: (
    email: string
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onResetPasswordWithOtp: (
    email: string,
    otp: string,
    newPassword: string
  ) => Promise<{ ok: boolean; user?: UserAccount; error?: string }>;
  onNotify: (msg: string) => void;
  topBanner?: React.ReactNode;
}

export function AuthScreen({
  lang,
  presetsList,
  onRefreshPresets,
  onToggleLang,
  authError,
  onClearError,
  onLogin,
  onSignupShopAdmin,
  onVerifyOtp,
  onRequestPasswordReset,
  onResetPasswordWithOtp,
  onNotify,
  topBanner,
}: AuthScreenProps) {
  const t = getText(lang);
  const [mode, setMode] = useState<AuthMode>('login');
  const [forgotStep, setForgotStep] = useState<'request' | 'reset'>('request');
  const [name, setName] = useState('');
  const [shopName, setShopName] = useState('');
  const [shopType, setShopType] = useState<ShopType>('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const selectedPreset = presetsList.find((p) => p.type === shopType) || null;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    if (next === 'forgot_password') {
      setForgotStep('request');
      setNewPassword('');
      setConfirmNewPassword('');
      setOtp('');
    }
    setInfoNotice(null);
    setLocalError(null);
    onClearError();
    if (next === 'signup' && onRefreshPresets) {
      onRefreshPresets();
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoNotice(null);
    setBusy(true);
    const res = await onLogin(email.trim(), password);
    setBusy(false);

    if (res.ok) {
      onNotify(lang === 'ta' ? 'வரவேற்கிறோம்!' : 'Signed in successfully');
      return;
    }

    if (res.needsOtp) {
      if (res.email) setEmail(res.email);
      setMode('verify_otp');
      setInfoNotice(res.error || t.signupWaitingNotice);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoNotice(null);
    setLocalError(null);
    if (!shopType || !presetsList.some((p) => p.type === shopType)) {
      setLocalError(t.shopCategoryRequired);
      return;
    }
    setBusy(true);
    const res = await onSignupShopAdmin({
      name: name.trim(),
      shopName: shopName.trim(),
      shopType,
      email: email.trim(),
      password,
    });
    setBusy(false);

    if (res.ok) {
      setPassword('');
      setMode('verify_otp');
      setInfoNotice(t.signupWaitingNotice);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await onVerifyOtp(email.trim(), otp.trim());
    setBusy(false);

    if (res.ok) {
      onNotify(
        lang === 'ta'
          ? 'OTP சரிபார்க்கப்பட்டது — வரவேற்கிறோம்!'
          : 'Account verified — welcome!'
      );
    }
  };

  const handleRequestResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoNotice(null);
    setBusy(true);
    const res = await onRequestPasswordReset(email.trim());
    setBusy(false);

    if (res.ok) {
      setForgotStep('reset');
      setInfoNotice(t.resetRequestSentNotice);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();
    if (newPassword.length < 6) {
      setLocalError(lang === 'ta' ? 'குறைந்தது 6 எழுத்துகள் தேவை' : 'Password must be at least 6 characters');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setLocalError(t.passwordMismatchErr);
      return;
    }
    setBusy(true);
    const res = await onResetPasswordWithOtp(email.trim(), otp.trim(), newPassword);
    setBusy(false);

    if (res.ok) {
      setNewPassword('');
      setConfirmNewPassword('');
      setOtp('');
      onNotify(t.passwordResetSuccessToast);
    }
  };

  const savedBranding = readLastBranding();

  return (
    <div className="min-h-screen bg-[#F2F4F7] text-slate-900 flex flex-col">
      {/* Compact Header (safe-area aware on Android/iOS) */}
      <header className="bg-white/90 backdrop-blur-lg border-b border-slate-900/[0.06] pt-safe">
        <div className="max-w-5xl mx-auto h-[58px] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 flex items-center gap-2.5">
            <ShopBrandIcon
              mobileAppIcon={savedBranding.mobileAppIcon}
              iconPreset={savedBranding.iconPreset}
              iconColor={savedBranding.iconColor}
              alt={t.appName}
              size="sm"
            />
            <span className="min-w-0 truncate text-[17px] sm:text-lg font-bold tracking-tight text-slate-900 leading-snug">
              {t.appName}
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleLang}
            aria-label="Toggle Tamil / English"
            className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.97] transition-all cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5" />
            <span>{lang === 'ta' ? 'EN' : 'தமிழ்'}</span>
          </button>
        </div>
      </header>

      {topBanner}

      {/* Main Centered Auth Container */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md space-y-5">
          <div className="text-center space-y-1.5">
            <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-slate-900 leading-snug">
              {t.appName}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              {lang === 'ta'
                ? 'எளிய கடை பில், வரவு & செலவு கணக்கு'
                : 'Simple shop billing, income & expense ledger'}
            </p>
          </div>

          <div className="surface-card rounded-3xl p-5 sm:p-6 space-y-5">
            {/* Mode Switcher */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/70 rounded-2xl">
              {(
                [
                  { id: 'login', label: t.signIn },
                  { id: 'signup', label: t.signUp },
                  { id: 'verify_otp', label: t.verifyOtp },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchMode(tab.id)}
                  className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    mode === tab.id
                      ? 'bg-white text-slate-900 shadow-[0_1px_3px_rgba(15,23,42,0.1)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {infoNotice && (
              <div className="rounded-2xl bg-[#E8F5F0] px-4 py-3 text-xs text-emerald-950 leading-relaxed">
                {infoNotice}
              </div>
            )}

            {/* UNIFIED LOGIN FORM (Super Admin + Shop Admin + Staff) */}
            {mode === 'login' && (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <p className="text-xs text-slate-500 leading-relaxed">{t.unifiedLoginHint}</p>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t.emailLabel}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      autoComplete="email"
                      className="w-full min-h-[48px] pl-10 pr-4 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      {t.passwordLabel}
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot_password')}
                      className="text-xs font-semibold text-[#0D6E52] hover:text-[#09543E] hover:underline whitespace-nowrap"
                    >
                      {t.forgotPasswordLink}
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••"
                      autoComplete="current-password"
                      className="w-full min-h-[48px] pl-4 pr-12 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label="Toggle password"
                      className="absolute right-1.5 top-1 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {authError && (
                  <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[50px] rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99] transition-all"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{busy ? '...' : t.signInBtn}</span>
                </button>
              </form>
            )}

            {/* SHOP ADMIN SIGN UP FORM */}
            {mode === 'signup' && (
              <form onSubmit={handleSignupSubmit} className="space-y-3.5">
                <p className="text-xs text-slate-500 leading-relaxed">{t.shopSignupHint}</p>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t.fullName}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={lang === 'ta' ? 'எ.கா: கார்த்திக்' : 'e.g. Karthik'}
                    autoComplete="name"
                    className="w-full min-h-[46px] px-4 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t.shopNameLabel}
                  </label>
                  <div className="relative">
                    <Store className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder={
                        lang === 'ta'
                          ? 'எ.கா: ஸ்ரீ முருகன் சிக்கன் பக்கோடா கடை'
                          : 'e.g. Sri Murugan Chicken Pakoda Shop'
                      }
                      className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signup-shop-category"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    {t.shopTypeLabel} *
                  </label>
                  <div className="relative">
                    <Layers className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="signup-shop-category"
                      required
                      value={shopType}
                      onChange={(e) => {
                        setShopType(e.target.value);
                        setLocalError(null);
                      }}
                      className={`w-full min-h-[46px] pl-10 pr-10 rounded-xl border border-slate-200 bg-white text-sm appearance-none focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52] ${
                        shopType ? 'text-slate-900 font-medium' : 'text-slate-400'
                      }`}
                    >
                      <option value="" disabled>
                        {t.selectShopCategoryPlaceholder}
                      </option>
                      {presetsList.map((preset) => (
                        <option key={preset.type} value={preset.type} className="text-slate-900">
                          {lang === 'ta' ? preset.labelTa : preset.labelEn}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  {selectedPreset && (
                    <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                      {lang === 'ta' ? selectedPreset.subtitleTa : selectedPreset.subtitleEn}
                      {selectedPreset.products.length > 0 && (
                        <>
                          {' · '}
                          <span className="font-mono tabular-nums font-medium text-[#0D6E52]">
                            {selectedPreset.products.length} {t.presetItemsIncluded}
                          </span>
                        </>
                      )}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t.emailLabel}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@example.com"
                      autoComplete="email"
                      className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t.passwordLabel}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={lang === 'ta' ? 'குறைந்தது 6 எழுத்துகள்' : 'At least 6 characters'}
                      autoComplete="new-password"
                      className="w-full min-h-[46px] pl-4 pr-12 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label="Toggle password"
                      className="absolute right-1.5 top-1 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {(localError || authError) && (
                  <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                    {localError || authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[50px] rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99] transition-all"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{busy ? '...' : t.signUpBtn}</span>
                </button>
              </form>
            )}

            {/* VERIFY MANUAL OTP FORM (Works for both Shop Admins & Staff) */}
            {mode === 'verify_otp' && (
              <form onSubmit={handleVerifyOtpSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t.emailLabel}
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t.otpLabel}
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      minLength={4}
                      maxLength={12}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
                      placeholder={t.enterOtpPlaceholder}
                      className="w-full min-h-[50px] pl-10 pr-4 rounded-xl border border-slate-200 font-mono tabular-nums text-lg font-bold tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                    />
                  </div>
                </div>

                {authError && (
                  <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[50px] rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99] transition-all"
                >
                  <span>{busy ? '...' : t.verifyOtpBtn}</span>
                </button>
              </form>
            )}

            {/* FORGOT PASSWORD WITH EXISTING MANUAL OTP FLOW */}
            {mode === 'forgot_password' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900">{t.forgotPasswordTitle}</h2>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1 whitespace-nowrap"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{t.backToSignIn}</span>
                  </button>
                </div>

                {forgotStep === 'request' ? (
                  <form onSubmit={handleRequestResetSubmit} className="space-y-4">
                    <p className="text-xs text-slate-500 leading-relaxed">{t.forgotPasswordHint}</p>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {t.emailLabel}
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@example.com"
                          autoComplete="email"
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                        />
                      </div>
                    </div>

                    {(localError || authError) && (
                      <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                        {localError || authError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full min-h-[50px] rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99] transition-all"
                    >
                      <KeyRound className="w-4 h-4" />
                      <span>{busy ? '...' : t.requestResetOtpBtn}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setForgotStep('reset');
                        setLocalError(null);
                        onClearError();
                      }}
                      className="w-full min-h-[40px] rounded-xl text-xs font-semibold text-[#0D6E52] hover:bg-emerald-50 transition-colors"
                    >
                      {t.alreadyHaveResetOtp}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleResetPasswordSubmit} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {t.emailLabel}
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        autoComplete="email"
                        className="w-full min-h-[46px] px-4 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {t.resetOtpLabel}
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          minLength={4}
                          maxLength={12}
                          value={otp}
                          onChange={(e) => setOtp(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
                          placeholder={t.enterOtpPlaceholder}
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl border border-slate-200 font-mono tabular-nums text-lg font-bold tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {t.newPasswordLabel}
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          maxLength={72}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder={lang === 'ta' ? 'குறைந்தது 6 எழுத்துகள்' : 'At least 6 characters'}
                          autoComplete="new-password"
                          className="w-full min-h-[46px] pl-4 pr-12 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label="Toggle password"
                          className="absolute right-1.5 top-1 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {t.confirmNewPasswordLabel}
                      </label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        maxLength={72}
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="••••••"
                        autoComplete="new-password"
                        className="w-full min-h-[46px] px-4 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                      />
                    </div>

                    {(localError || authError) && (
                      <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                        {localError || authError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full min-h-[50px] rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99] transition-all"
                    >
                      <span>{busy ? '...' : t.resetPasswordSubmitBtn}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setForgotStep('request');
                        setInfoNotice(null);
                        setLocalError(null);
                        onClearError();
                      }}
                      className="w-full min-h-[38px] rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                    >
                      {t.needToRequestOtp}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>

          <ApkDownloadCard lang={lang} compact />
        </div>
      </main>
    </div>
  );
}
