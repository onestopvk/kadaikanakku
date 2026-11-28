import React, { useState } from 'react';
import { Check, Smartphone } from 'lucide-react';
import type { Language, MobileAppIconKey, ShopProfile } from '../types/shop';
import {
  MOBILE_APP_ICON_OPTIONS,
  sanitizeMobileAppIcon,
  setNativeMobileAppIcon,
} from '../utils/nativeAppIcon';
import { ShopBrandIcon, renderShopPresetGlyph } from './ShopBrandIcon';

interface AppBrandingCardProps {
  lang: Language;
  profile: ShopProfile;
  onUpdateProfile: (
    patch: Partial<Pick<ShopProfile, 'iconPreset' | 'iconColor' | 'mobileAppIcon'>>
  ) => void;
  onNotify: (msg: string) => void;
}

export function AppBrandingCard({
  lang,
  profile,
  onUpdateProfile,
  onNotify,
}: AppBrandingCardProps) {
  const [switchingIcon, setSwitchingIcon] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeMobileIcon: MobileAppIconKey = sanitizeMobileAppIcon(profile.mobileAppIcon);
  const shopDisplayName = lang === 'ta' ? profile.shopNameTa : profile.shopNameEn;

  const handleSelectMobileIcon = async (option: (typeof MOBILE_APP_ICON_OPTIONS)[number]) => {
    if (switchingIcon) return;
    setError(null);
    setSwitchingIcon(true);
    try {
      const nativeRes = await setNativeMobileAppIcon(option.id);
      if (nativeRes.error) {
        setError(nativeRes.error);
      }
      onUpdateProfile({
        mobileAppIcon: option.id,
        iconPreset: option.preset,
        iconColor: option.color,
      });
      onNotify(
        nativeRes.appliedNative
          ? lang === 'ta'
            ? `மொபைல் ஆப் ஐகான் "${option.labelTa}" ஆக மாற்றப்பட்டது`
            : `Mobile app icon changed to "${option.labelEn}"`
          : lang === 'ta'
          ? `ஆப் ஐகான் "${option.labelTa}" ஆக சேமிக்கப்பட்டது`
          : `App icon set to "${option.labelEn}"`
      );
    } finally {
      setSwitchingIcon(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <ShopBrandIcon
            mobileAppIcon={activeMobileIcon}
            iconPreset={profile.iconPreset}
            iconColor={profile.iconColor}
            alt={shopDisplayName}
            size="md"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-[#0D6E52] shrink-0" />
              <h3 className="text-base font-semibold text-slate-900 truncate">
                {lang === 'ta' ? 'மொபைல் ஆப் ஐகான்' : 'Mobile App Icon'}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 leading-snug">
              {lang === 'ta'
                ? 'மொபைல் முகப்புத் திரை & ஆப் டிராயர் ஐகானைத் தேர்வு செய்யவும்.'
                : 'Choose the icon shown on your phone home screen and app drawer.'}
            </p>
          </div>
        </div>
        {switchingIcon && (
          <span className="text-xs font-medium text-[#0D6E52] shrink-0">
            {lang === 'ta' ? 'மாற்றப்படுகிறது...' : 'Updating...'}
          </span>
        )}
      </div>

      {error && (
        <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
          {error}
        </p>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {MOBILE_APP_ICON_OPTIONS.map((option) => {
          const selected = activeMobileIcon === option.id;
          return (
            <button
              key={option.id}
              type="button"
              disabled={switchingIcon}
              onClick={() => void handleSelectMobileIcon(option)}
              className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all active:scale-[0.98] disabled:opacity-60 ${
                selected
                  ? 'bg-emerald-50/70 border-[#0D6E52] ring-1 ring-[#0D6E52]/30'
                  : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              {option.id === 'default' ? (
                <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 border border-slate-200 bg-white">
                  <img
                    src="/logo.svg"
                    alt={option.labelEn}
                    className="w-full h-full object-cover block"
                    draggable={false}
                  />
                </div>
              ) : (
                <div
                  className="w-9 h-9 rounded-lg shrink-0 text-white flex items-center justify-center"
                  style={{ backgroundColor: option.color }}
                >
                  {renderShopPresetGlyph(option.preset, 'w-4 h-4')}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {lang === 'ta' ? option.labelTa : option.labelEn}
                </p>
              </div>

              {selected && <Check className="w-3.5 h-3.5 text-[#0D6E52] shrink-0" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
