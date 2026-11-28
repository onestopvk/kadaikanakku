import React from 'react';
import {
  BookOpen,
  CakeSlice,
  Coffee,
  ShoppingBag,
  Soup,
  Sprout,
  Store,
  UtensilsCrossed,
} from 'lucide-react';
import type { MobileAppIconKey, ShopIconPreset } from '../types/shop';
import {
  DEFAULT_ICON_COLOR,
  DEFAULT_ICON_PRESET,
  sanitizeIconColor,
  sanitizeIconPreset,
} from '../utils/shopBranding';
import { sanitizeMobileAppIcon } from '../utils/nativeAppIcon';

interface ShopBrandIconProps {
  mobileAppIcon?: MobileAppIconKey;
  iconPreset?: ShopIconPreset;
  iconColor?: string;
  alt?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function renderShopPresetGlyph(preset: ShopIconPreset, className: string) {
  switch (preset) {
    case 'utensils':
      return <UtensilsCrossed className={className} />;
    case 'coffee':
      return <Coffee className={className} />;
    case 'soup':
      return <Soup className={className} />;
    case 'shopping_bag':
      return <ShoppingBag className={className} />;
    case 'sprout':
      return <Sprout className={className} />;
    case 'cake':
      return <CakeSlice className={className} />;
    case 'book':
      return <BookOpen className={className} />;
    case 'store':
    default:
      return <Store className={className} />;
  }
}

export function ShopBrandIcon({
  mobileAppIcon = 'default',
  iconPreset = DEFAULT_ICON_PRESET,
  iconColor = DEFAULT_ICON_COLOR,
  alt = 'App logo',
  size = 'sm',
}: ShopBrandIconProps) {
  const safeMobileIcon = sanitizeMobileAppIcon(mobileAppIcon);
  const safePreset = sanitizeIconPreset(iconPreset);
  const safeColor = sanitizeIconColor(iconColor);

  const boxClass =
    size === 'lg'
      ? 'w-14 h-14 rounded-2xl'
      : size === 'md'
      ? 'w-10 h-10 rounded-xl'
      : 'w-8 h-8 rounded-lg';

  const glyphClass =
    size === 'lg' ? 'w-7 h-7' : size === 'md' ? 'w-5 h-5' : 'w-4 h-4';

  // Use developer-bundled /logo.svg whenever the Default Logo option is active
  if (safeMobileIcon === 'default') {
    return (
      <div
        className={`${boxClass} overflow-hidden shrink-0 border border-slate-200/80 bg-white shadow-2xs`}
      >
        <img
          src="/logo.svg"
          alt={alt}
          className="w-full h-full object-cover block"
          draggable={false}
        />
      </div>
    );
  }

  return (
    <div
      className={`${boxClass} shrink-0 text-white flex items-center justify-center shadow-2xs`}
      style={{ backgroundColor: safeColor }}
      aria-hidden="true"
    >
      {renderShopPresetGlyph(safePreset, glyphClass)}
    </div>
  );
}
