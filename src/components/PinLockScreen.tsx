import React, { useState, useEffect } from 'react';
import { Delete, KeyRound, Languages, Lock, LogOut, ShieldCheck } from 'lucide-react';
import type { Language, MobileAppIconKey, ShopIconPreset } from '../types/shop';
import { getText } from '../data/i18n';
import { savePinForUser, setPinSkippedForUser, verifyPinForUser } from '../utils/pinLock';
import { ShopBrandIcon } from './ShopBrandIcon';

interface PinLockScreenProps {
  mode: 'setup' | 'unlock';
  lang: Language;
  userId: string;
  userName: string;
  shopName: string;
  mobileAppIcon?: MobileAppIconKey;
  iconPreset?: ShopIconPreset;
  iconColor?: string;
  onToggleLang: () => void;
  onSuccess: () => void;
  onSkipSetup?: () => void;
  onUsePassword: () => void;
  topBanner?: React.ReactNode;
}

const MAX_PIN_ATTEMPTS = 5;

export function PinLockScreen({
  mode,
  lang,
  userId,
  userName,
  shopName,
  mobileAppIcon,
  iconPreset,
  iconColor,
  onToggleLang,
  onSuccess,
  onSkipSetup,
  onUsePassword,
  topBanner,
}: PinLockScreenProps) {
  const t = getText(lang);
  const [step, setStep] = useState<'enter' | 'confirm'>('enter');
  const [firstPin, setFirstPin] = useState('');
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failedCount, setFailedCount] = useState(0);

  useEffect(() => {
    setStep('enter');
    setFirstPin('');
    setDigits('');
    setError(null);
    setFailedCount(0);
  }, [mode, userId]);

  const lockedOut = mode === 'unlock' && failedCount >= MAX_PIN_ATTEMPTS;

  const handleDigit = async (digit: string) => {
    if (busy || lockedOut) return;
    if (digits.length >= 4) return;
    setError(null);
    const next = digits + digit;
    setDigits(next);

    if (next.length < 4) return;

    if (mode === 'setup') {
      if (step === 'enter') {
        setFirstPin(next);
        setDigits('');
        setStep('confirm');
        return;
      }

      if (next !== firstPin) {
        setError(
          lang === 'ta'
            ? 'PIN பொருந்தவில்லை. மீண்டும் 4 இலக்க PIN அமைக்கவும்.'
            : 'PINs do not match. Please enter a 4-digit PIN again.'
        );
        setFirstPin('');
        setDigits('');
        setStep('enter');
        return;
      }

      setBusy(true);
      try {
        await savePinForUser(userId, next);
        onSuccess();
      } catch {
        setError(
          lang === 'ta'
            ? 'PIN சேமிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
            : 'Unable to save PIN. Please try again.'
        );
        setDigits('');
      } finally {
        setBusy(false);
      }
      return;
    }

    // Unlock mode
    setBusy(true);
    try {
      const ok = await verifyPinForUser(userId, next);
      if (ok) {
        setFailedCount(0);
        onSuccess();
      } else {
        const nextFails = failedCount + 1;
        setFailedCount(nextFails);
        setDigits('');
        if (nextFails >= MAX_PIN_ATTEMPTS) {
          setError(
            lang === 'ta'
              ? 'பல தவறான முயற்சிகள். கடவுச்சொல் மூலம் மீண்டும் உள்நுழையவும்.'
              : 'Too many wrong attempts. Please sign in with your password.'
          );
        } else {
          setError(
            lang === 'ta'
              ? `தவறான PIN (${MAX_PIN_ATTEMPTS - nextFails} முயற்சிகள் மீதம்)`
              : `Incorrect PIN (${MAX_PIN_ATTEMPTS - nextFails} attempts left)`
          );
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleBackspace = () => {
    if (busy || lockedOut) return;
    setError(null);
    setDigits((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    if (busy || lockedOut) return;
    setError(null);
    setDigits('');
  };

  const handleSkip = () => {
    setPinSkippedForUser(userId, true);
    onSkipSetup?.();
  };

  const heading =
    mode === 'setup'
      ? step === 'enter'
        ? lang === 'ta'
          ? '4 இலக்க விரைவு PIN அமைக்கவும்'
          : 'Set 4-Digit Quick PIN'
        : lang === 'ta'
        ? 'PIN ஐ மீண்டும் உள்ளிடவும்'
        : 'Confirm Your 4-Digit PIN'
      : lang === 'ta'
      ? '4 இலக்க PIN உள்ளிடவும்'
      : 'Enter 4-Digit PIN';

  const subtitle =
    mode === 'setup'
      ? step === 'enter'
        ? lang === 'ta'
          ? 'அடுத்த முறை கடவுச்சொல் இல்லாமல் வேகமாகத் திறக்க 4 இலக்க PIN அமைக்கவும்.'
          : 'Create a 4-digit PIN for fast daily unlock without typing your password.'
        : lang === 'ta'
        ? 'உறுதிப்படுத்த அதே 4 இலக்க PIN ஐ மீண்டும் தட்டவும்.'
        : 'Re-enter the same 4-digit PIN to confirm.'
      : lang === 'ta'
      ? `${shopName} · ${userName}`
      : `${shopName} · ${userName}`;

  const keypadRows = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
  ];

  return (
    <div className="min-h-screen bg-[#F2F4F7] text-slate-900 flex flex-col">
      {/* Edge-to-edge safe Header */}
      <header className="bg-white/90 backdrop-blur-lg border-b border-slate-900/[0.06] pt-safe">
        <div className="max-w-5xl mx-auto h-[58px] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 flex items-center gap-2.5">
            <ShopBrandIcon
              mobileAppIcon={mobileAppIcon}
              iconPreset={iconPreset}
              iconColor={iconColor}
              alt={shopName || t.appName}
              size="sm"
            />
            <span className="min-w-0 truncate text-[17px] sm:text-lg font-bold tracking-tight text-slate-900 leading-snug">
              {shopName || t.appName}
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

      <main className="flex-1 flex items-center justify-center px-4 py-6 pb-safe">
        <div className="w-full max-w-sm surface-card rounded-3xl p-6 space-y-6">
          {/* Icon + Title */}
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-[#E8F5F0] text-[#0D6E52] mx-auto flex items-center justify-center">
              {mode === 'setup' ? (
                <ShieldCheck className="w-7 h-7" />
              ) : (
                <Lock className="w-7 h-7" />
              )}
            </div>
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900">{heading}</h1>
            <p className="text-xs text-slate-500 leading-relaxed">{subtitle}</p>
          </div>

          {/* 4-dot PIN indicator */}
          <div className="flex items-center justify-center gap-5 py-1" aria-label="PIN digits">
            {[0, 1, 2, 3].map((idx) => {
              const filled = idx < digits.length;
              return (
                <div
                  key={idx}
                  className={`w-4 h-4 rounded-full transition-all duration-150 ${
                    filled
                      ? 'bg-[#0D6E52] scale-115 shadow-[0_0_0_4px_rgba(13,110,82,0.16)]'
                      : 'bg-slate-200'
                  }`}
                />
              );
            })}
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-700 bg-rose-50 rounded-2xl px-3.5 py-2.5 text-center"
            >
              {error}
            </p>
          )}

          {/* Tactile 3x4 Numeric Keypad */}
          <div className="grid grid-cols-3 gap-3 pt-1">
            {keypadRows.flat().map((d) => (
              <button
                key={d}
                type="button"
                disabled={busy || lockedOut}
                onClick={() => void handleDigit(d)}
                className="h-16 rounded-2xl bg-slate-100/90 hover:bg-slate-200/80 active:bg-[#E8F5F0] active:text-[#0D6E52] text-2xl font-bold font-mono text-slate-900 active:scale-[0.95] transition-all disabled:opacity-40 cursor-pointer"
              >
                {d}
              </button>
            ))}

            <button
              type="button"
              disabled={busy || lockedOut || digits.length === 0}
              onClick={handleClear}
              className="h-16 rounded-2xl bg-transparent hover:bg-slate-100 text-xs font-bold text-slate-500 active:scale-[0.95] transition-all disabled:opacity-35 cursor-pointer"
            >
              {lang === 'ta' ? 'அழி' : 'Clear'}
            </button>

            <button
              type="button"
              disabled={busy || lockedOut}
              onClick={() => void handleDigit('0')}
              className="h-16 rounded-2xl bg-slate-100/90 hover:bg-slate-200/80 active:bg-[#E8F5F0] active:text-[#0D6E52] text-2xl font-bold font-mono text-slate-900 active:scale-[0.95] transition-all disabled:opacity-40 cursor-pointer"
            >
              0
            </button>

            <button
              type="button"
              disabled={busy || lockedOut || digits.length === 0}
              onClick={handleBackspace}
              aria-label="Backspace"
              className="h-16 rounded-2xl bg-transparent hover:bg-slate-100 text-slate-700 flex items-center justify-center active:scale-[0.95] transition-all disabled:opacity-35 cursor-pointer"
            >
              <Delete className="w-5 h-5" />
            </button>
          </div>

          {/* Footer Secondary Action */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-3">
            {mode === 'setup' ? (
              <button
                type="button"
                onClick={handleSkip}
                className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                {lang === 'ta' ? 'இப்போது தவிர்க்கவும்' : 'Skip for now'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onUsePassword}
                className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-[#0D6E52] hover:bg-[#E8F5F0] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {lockedOut ? <KeyRound className="w-3.5 h-3.5" /> : <LogOut className="w-3.5 h-3.5" />}
                <span>
                  {lang === 'ta'
                    ? 'கடவுச்சொல் மூலம் உள்நுழைக'
                    : 'Sign in with password'}
                </span>
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
