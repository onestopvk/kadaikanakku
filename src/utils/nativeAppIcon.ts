import { registerPlugin } from '@capacitor/core';
import { isNativeCapacitorApp } from './api';
import type { MobileAppIconKey } from '../types/shop';

interface NativeAppIconPlugin {
  getIcon(): Promise<{ icon: string }>;
  setIcon(options: { icon: MobileAppIconKey }): Promise<{ ok: boolean; icon: string }>;
}

const NativeAppIcon = registerPlugin<NativeAppIconPlugin>('AppIcon');

export const MOBILE_APP_ICON_OPTIONS: ReadonlyArray<{
  id: MobileAppIconKey;
  labelTa: string;
  labelEn: string;
  color: string;
  preset: 'store' | 'book' | 'coffee' | 'shopping_bag' | 'utensils' | 'soup';
}> = [
  {
    id: 'default',
    labelTa: 'முதன்மை லோகோ',
    labelEn: 'Default Logo',
    color: '#0D6E52',
    preset: 'store',
  },
  {
    id: 'emerald',
    labelTa: 'பச்சை கணக்கு',
    labelEn: 'Emerald Ledger',
    color: '#0D6E52',
    preset: 'book',
  },
  {
    id: 'amber',
    labelTa: 'டீ / சிற்றுண்டி',
    labelEn: 'Tea / Snacks',
    color: '#B45309',
    preset: 'coffee',
  },
  {
    id: 'indigo',
    labelTa: 'நீல கடை',
    labelEn: 'Indigo Shop',
    color: '#4338CA',
    preset: 'shopping_bag',
  },
  {
    id: 'rose',
    labelTa: 'உணவகம்',
    labelEn: 'Food / Hotel',
    color: '#BE123C',
    preset: 'utensils',
  },
  {
    id: 'slate',
    labelTa: 'கருப்பு லெட்ஜர்',
    labelEn: 'Dark Ledger',
    color: '#0F172A',
    preset: 'book',
  },
];

export const VALID_MOBILE_APP_ICONS: ReadonlySet<MobileAppIconKey> = new Set([
  'default',
  'emerald',
  'amber',
  'indigo',
  'rose',
  'slate',
]);

export function sanitizeMobileAppIcon(value: unknown): MobileAppIconKey {
  if (typeof value === 'string' && VALID_MOBILE_APP_ICONS.has(value as MobileAppIconKey)) {
    return value as MobileAppIconKey;
  }
  return 'default';
}

export async function getNativeMobileAppIcon(): Promise<MobileAppIconKey | null> {
  if (!isNativeCapacitorApp()) return null;
  try {
    const res = await NativeAppIcon.getIcon();
    return sanitizeMobileAppIcon(res?.icon);
  } catch {
    return null;
  }
}

export async function setNativeMobileAppIcon(
  icon: MobileAppIconKey
): Promise<{ appliedNative: boolean; error?: string }> {
  if (!isNativeCapacitorApp()) {
    return { appliedNative: false };
  }
  try {
    await NativeAppIcon.setIcon({ icon });
    return { appliedNative: true };
  } catch (err) {
    return {
      appliedNative: false,
      error: err instanceof Error ? err.message : 'Unable to switch mobile launcher icon',
    };
  }
}
