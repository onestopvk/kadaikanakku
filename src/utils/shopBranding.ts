import type { MobileAppIconKey, ShopIconPreset } from '../types/shop';
import { sanitizeMobileAppIcon } from './nativeAppIcon';

export const DEFAULT_ICON_PRESET: ShopIconPreset = 'store';
export const DEFAULT_ICON_COLOR = '#0D6E52';

const LAST_BRANDING_STORAGE_KEY = 'kadai_kanakku_last_branding_v1';
const MAX_LOGO_DATA_URL_LEN = 32_000;

export const VALID_ICON_PRESETS: ReadonlySet<ShopIconPreset> = new Set([
  'store',
  'utensils',
  'coffee',
  'soup',
  'shopping_bag',
  'sprout',
  'cake',
  'book',
]);

export const SHOP_ICON_OPTIONS: ReadonlyArray<{
  id: ShopIconPreset;
  labelTa: string;
  labelEn: string;
  glyph: string;
}> = [
  { id: 'store', labelTa: 'கடை', labelEn: 'Store', glyph: 'S' },
  { id: 'soup', labelTa: 'சூப் / பக்கோடா', labelEn: 'Soup / Snacks', glyph: 'U' },
  { id: 'coffee', labelTa: 'டீ / காபி', labelEn: 'Tea / Coffee', glyph: 'C' },
  { id: 'utensils', labelTa: 'உணவகம்', labelEn: 'Food / Hotel', glyph: 'F' },
  { id: 'shopping_bag', labelTa: 'மளிகை / பை', labelEn: 'Grocery', glyph: 'G' },
  { id: 'sprout', labelTa: 'காய்கறி', labelEn: 'Fresh / Veg', glyph: 'V' },
  { id: 'cake', labelTa: 'பேக்கரி', labelEn: 'Bakery', glyph: 'B' },
  { id: 'book', labelTa: 'கணக்கு', labelEn: 'Ledger', glyph: 'K' },
];

export interface ShopBranding {
  mobileAppIcon: MobileAppIconKey;
  iconPreset: ShopIconPreset;
  iconColor: string;
}

export function isValidLogoDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value.length === 0 || value.length > MAX_LOGO_DATA_URL_LEN) return false;
  return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
}

export function sanitizeIconPreset(value: unknown): ShopIconPreset {
  if (typeof value === 'string' && VALID_ICON_PRESETS.has(value as ShopIconPreset)) {
    return value as ShopIconPreset;
  }
  return DEFAULT_ICON_PRESET;
}

export function sanitizeIconColor(value: unknown): string {
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim())) {
    return value.trim();
  }
  return DEFAULT_ICON_COLOR;
}

export function sanitizeBranding(input: {
  mobileAppIcon?: unknown;
  iconPreset?: unknown;
  iconColor?: unknown;
}): ShopBranding {
  return {
    mobileAppIcon: sanitizeMobileAppIcon(input.mobileAppIcon),
    iconPreset: sanitizeIconPreset(input.iconPreset),
    iconColor: sanitizeIconColor(input.iconColor),
  };
}

export function saveLastBranding(branding: ShopBranding): void {
  try {
    localStorage.setItem(LAST_BRANDING_STORAGE_KEY, JSON.stringify(branding));
  } catch {
    // ignore storage quota errors
  }
}

export function readLastBranding(): ShopBranding {
  try {
    const raw = localStorage.getItem(LAST_BRANDING_STORAGE_KEY);
    if (!raw) {
      return {
        mobileAppIcon: 'default',
        iconPreset: DEFAULT_ICON_PRESET,
        iconColor: DEFAULT_ICON_COLOR,
      };
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return sanitizeBranding(parsed);
  } catch {
    return {
      mobileAppIcon: 'default',
      iconPreset: DEFAULT_ICON_PRESET,
      iconColor: DEFAULT_ICON_COLOR,
    };
  }
}

function renderPresetFaviconDataUrl(preset: ShopIconPreset, color: string, shopName?: string): string | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const r = 16;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(64 - r, 0);
  ctx.quadraticCurveTo(64, 0, 64, r);
  ctx.lineTo(64, 64 - r);
  ctx.quadraticCurveTo(64, 64, 64 - r, 64);
  ctx.lineTo(r, 64);
  ctx.quadraticCurveTo(0, 64, 0, 64 - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const cleanName = (shopName || '').trim();
  const presetInfo = SHOP_ICON_OPTIONS.find((o) => o.id === preset);
  const symbol = cleanName ? Array.from(cleanName)[0].toUpperCase() : presetInfo?.glyph || 'K';

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 32px "Plus Jakarta Sans", "Noto Sans Tamil", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 32, 34);

  return canvas.toDataURL('image/png');
}

function upsertHeadLink(rel: string, href: string): void {
  let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement('link');
    link.rel = rel;
    document.head.appendChild(link);
  }
  link.href = href;
}

/**
 * Dynamically updates the browser tab favicon, apple-touch-icon, and theme-color
 * using the developer logo (/logo.svg) for default or the selected icon preset.
 */
export function applyDynamicAppIcon(
  branding: ShopBranding,
  shopName?: string
): void {
  if (typeof document === 'undefined') return;
  const href =
    branding.mobileAppIcon === 'default'
      ? '/logo.svg'
      : renderPresetFaviconDataUrl(branding.iconPreset, branding.iconColor, shopName);
  if (href) {
    upsertHeadLink('icon', href);
    upsertHeadLink('apple-touch-icon', href);
  }
  const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.content = branding.iconColor;
  }
}
