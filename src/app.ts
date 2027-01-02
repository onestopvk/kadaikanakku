import { Hono, type Context } from 'hono';
import { env } from 'hono/adapter';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { Index } from '@upstash/vector';
import { BUILTIN_PRESET_IDS, SHOP_PRESETS } from './data/presets';
import type { ShopGenericKind, ShopPresetTemplate, UpstashTableName } from './types/shop';

export type AppBindings = {
  UPSTASH_VECTOR_REST_URL?: string;
  UPSTASH_VECTOR_REST_TOKEN?: string;
  UPSTASH_VECTOR_REST_NAMESPACE?: string;
  UPSTASH_VECTOR_NAMESPACE?: string;
  SUPER_ADMIN_EMAIL?: string;
  SUPER_ADMIN_PASSWORD?: string;
  ADMIN_SESSION_SECRET?: string;
  ALLOWED_ORIGINS?: string;
  ASSETS?: { fetch: (req: Request) => Promise<Response> };
};

type AppContext = Context<{ Bindings: AppBindings }>;

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const SESSION_COOKIE_NAME = 'kk_session';
const PBKDF2_ITERATIONS = 100_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const strictDecoder = new TextDecoder('utf-8', { fatal: true });

const KNOWN_ENV_KEYS: ReadonlyArray<keyof AppBindings> = [
  'UPSTASH_VECTOR_REST_URL',
  'UPSTASH_VECTOR_REST_TOKEN',
  'UPSTASH_VECTOR_REST_NAMESPACE',
  'UPSTASH_VECTOR_NAMESPACE',
  'SUPER_ADMIN_EMAIL',
  'SUPER_ADMIN_PASSWORD',
  'ADMIN_SESSION_SECRET',
  'ALLOWED_ORIGINS',
];

function logEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta: Record<string, unknown> = {}
): void {
  const payload = JSON.stringify({
    tag: 'kadai-kanakku',
    level,
    event,
    ts: new Date().toISOString(),
    ...meta,
  });
  if (level === 'error') {
    console.error(payload);
  } else if (level === 'warn') {
    console.warn(payload);
  } else {
    console.log(payload);
  }
}

type UserRole = 'super_admin' | 'shop_admin' | 'staff';
type UserStatus = 'pending_otp' | 'otp_sent' | 'verified';

interface StoredHash {
  salt: string;
  hash: string;
  updatedAt: number;
}

interface StoredUserAccount {
  id: string;
  role: 'shop_admin' | 'staff';
  shopId: string;
  shopName: string;
  shopType: string;
  name: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  status: UserStatus;
  mustChangePassword?: boolean;
  otpSalt?: string;
  otpHash?: string;
  otpSetAt?: number;
  otpExpiresAt?: number;
  otpPurpose?: 'verify' | 'reset';
  otpFailedAttempts?: number;
  passwordResetRequestedAt?: number;
  createdBy?: string;
  createdAt: number;
  verifiedAt?: number;
  updatedAt: number;
}

interface TokenClaims {
  role: UserRole;
  userId: string;
  shopId: string;
  shopName: string;
  email: string;
  name: string;
  exp: number;
  persistent?: boolean;
}

interface CachedIndexCaps {
  dimension: number;
  embeddingModel: string | null;
  similarityFunction: string | null;
  vectorCount: number;
  fetchedAt: number;
}

// ===========================================================================
// RUNTIME-AGNOSTIC ENV & WEB CRYPTO HELPERS (Cloudflare Workers + Node/Vercel)
// ===========================================================================

let fallbackSessionSecret: string | null = null;
let loadedCloudAuth = false;
let cachedCaps: CachedIndexCaps | null = null;

const usersById = new Map<string, StoredUserAccount>();
const presetsByType = new Map<string, ShopPresetTemplate>();
const BUILTIN_SET = new Set<string>(BUILTIN_PRESET_IDS);
const revokedTokens = new Set<string>();
const failedAttempts = new Map<string, { count: number; resetAt: number }>();

function getEnv(c: AppContext, key: keyof AppBindings): string | undefined {
  const fromBinding = c.env?.[key];
  if (typeof fromBinding === 'string' && fromBinding.length > 0) {
    return fromBinding;
  }
  const fromAdapter = env<AppBindings>(c)?.[key];
  return typeof fromAdapter === 'string' && fromAdapter.length > 0 ? fromAdapter : undefined;
}

function getBoundEnvKeys(c: AppContext): string[] {
  return KNOWN_ENV_KEYS.filter((k) => Boolean(getEnv(c, k)));
}

function getVectorNamespace(c: AppContext): string {
  return (
    (getEnv(c, 'UPSTASH_VECTOR_REST_NAMESPACE') || getEnv(c, 'UPSTASH_VECTOR_NAMESPACE') || 'kadai-kanakku').trim() ||
    'kadai-kanakku'
  );
}

function getUpstashConfig(c: AppContext): { url: string; token: string } | null {
  const url = getEnv(c, 'UPSTASH_VECTOR_REST_URL')?.trim();
  const token = getEnv(c, 'UPSTASH_VECTOR_REST_TOKEN')?.trim();
  if (!url || !token) return null;
  return { url, token };
}

function getUpstashHost(c: AppContext): string | null {
  const cfg = getUpstashConfig(c);
  if (!cfg) return null;
  try {
    return new URL(cfg.url).host;
  } catch {
    return 'invalid-url';
  }
}

function formatUpstashError(err: unknown): string {
  if (err instanceof Error) {
    const withStatus = err as Error & { status?: number; cause?: unknown };
    const statusPrefix = typeof withStatus.status === 'number' ? `[HTTP ${withStatus.status}] ` : '';
    const causeMsg =
      withStatus.cause instanceof Error && withStatus.cause.message !== err.message
        ? ` (${withStatus.cause.message})`
        : '';
    return `${statusPrefix}${err.message}${causeMsg}`.trim() || 'Upstash request failed';
  }
  return typeof err === 'string' && err.trim() ? err.trim() : 'Upstash request failed';
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n\t]+/g, ' ').replace(/[^\x20-\x7E]/g, '').slice(0, 220);
}

function recordUpstashFailure(c: AppContext, op: string, err: unknown, extra: Record<string, unknown> = {}): string {
  const message = formatUpstashError(err);
  logEvent('error', `upstash.${op}_failed`, {
    op,
    namespace: getVectorNamespace(c),
    host: getUpstashHost(c),
    error: message,
    ...extra,
  });
  c.header('X-Upstash-Error', sanitizeHeaderValue(`${op}: ${message}`));
  return message;
}

function getVectorIndex(c: AppContext): Index<Record<string, unknown>> | null {
  const cfg = getUpstashConfig(c);
  if (!cfg) return null;
  return new Index<Record<string, unknown>>({ url: cfg.url, token: cfg.token });
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array | null {
  try {
    let b64 = input.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function constantTimeBytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function constantTimeStringEqual(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ]);
  return constantTimeBytesEqual(new Uint8Array(hashA), new Uint8Array(hashB));
}

function decodeBase64Password(encoded: string): string | null {
  const cleaned = encoded.replace(/\s+/g, '');
  if (cleaned.length < 4 || !/^[A-Za-z0-9+/_-]+={0,2}$/.test(cleaned)) {
    return null;
  }
  const bytes = base64UrlToBytes(cleaned);
  if (!bytes || bytes.length === 0) return null;
  try {
    const decoded = strictDecoder.decode(bytes).replace(/[\r\n]+$/, '');
    if (decoded.length === 0) return null;
    // Reject binary garbage (control characters) so plain alphanumeric passwords aren't misdecoded as Base64
    if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(decoded)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function resolveSuperAdminPassword(raw: string): {
  password: string;
  format: 'base64' | 'plaintext';
} {
  const decoded = decodeBase64Password(raw);
  if (decoded !== null) {
    return { password: decoded, format: 'base64' };
  }
  return { password: raw, format: 'plaintext' };
}

function inspectSuperAdminEnv(c: AppContext): {
  hasEmail: boolean;
  hasPassword: boolean;
  passwordFormat: 'base64' | 'plaintext' | 'missing';
  emailHasQuotes: boolean;
  passwordHasQuotes: boolean;
} {
  const rawEmail = getEnv(c, 'SUPER_ADMIN_EMAIL')?.trim() || '';
  const rawPassword = getEnv(c, 'SUPER_ADMIN_PASSWORD')?.trim() || '';
  const hasEmail = rawEmail.length > 0;
  const hasPassword = rawPassword.length > 0;
  const passwordFormat = hasPassword ? resolveSuperAdminPassword(rawPassword).format : 'missing';
  return {
    hasEmail,
    hasPassword,
    passwordFormat,
    emailHasQuotes: /^["']|["']$/.test(rawEmail),
    passwordHasQuotes: /^["']|["']$/.test(rawPassword),
  };
}

function getEnvSuperAdmin(
  c: AppContext
): { email: string; password: string; format: 'base64' | 'plaintext' } | null {
  const email = getEnv(c, 'SUPER_ADMIN_EMAIL')?.trim().toLowerCase();
  const rawPassword = getEnv(c, 'SUPER_ADMIN_PASSWORD')?.trim();
  if (!email || !rawPassword) return null;
  const { password, format } = resolveSuperAdminPassword(rawPassword);
  if (!password) return null;
  return { email, password, format };
}

async function getSessionSecret(c: AppContext): Promise<string> {
  const configured = getEnv(c, 'ADMIN_SESSION_SECRET')?.trim();
  if (configured) return configured;

  // Derive a deterministic, cross-isolate 256-bit signing key from configured server-only secrets
  // so Cloudflare Worker cold starts and Vite dev reloads do not invalidate active sessions.
  const seedParts = [
    getEnv(c, 'SUPER_ADMIN_PASSWORD')?.trim() || '',
    getEnv(c, 'UPSTASH_VECTOR_REST_TOKEN')?.trim() || '',
    getEnv(c, 'SUPER_ADMIN_EMAIL')?.trim().toLowerCase() || '',
  ].filter(Boolean);

  if (seedParts.length > 0) {
    const digest = await crypto.subtle.digest(
      'SHA-256',
      encoder.encode(`kadai-kanakku:session-key:v1|${seedParts.join('|')}`)
    );
    return bytesToHex(new Uint8Array(digest));
  }

  if (!fallbackSessionSecret) {
    fallbackSessionSecret = randomHex(32);
  }
  return fallbackSessionSecret;
}

async function derivePbkdf2Hex(secret: string, salt: string, iterations: number): Promise<string> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: encoder.encode(salt),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

async function hashSecret(secret: string, salt?: string): Promise<StoredHash> {
  const usedSalt = salt || randomHex(16);
  const derivedHex = await derivePbkdf2Hex(secret, usedSalt, PBKDF2_ITERATIONS);
  return {
    salt: usedSalt,
    hash: `pbkdf2$${PBKDF2_ITERATIONS}$${derivedHex}`,
    updatedAt: Date.now(),
  };
}

async function verifySecretHash(
  secret: string,
  salt: string,
  storedHash: string
): Promise<boolean> {
  if (!storedHash.startsWith('pbkdf2$')) {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const iterations = Number(parts[1]);
  const expectedBytes = hexToBytes(parts[2]);
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 500_000 || !expectedBytes) {
    return false;
  }
  const actualHex = await derivePbkdf2Hex(secret, salt, iterations);
  const actualBytes = hexToBytes(actualHex);
  if (!actualBytes) return false;
  return constantTimeBytesEqual(actualBytes, expectedBytes);
}

async function hmacSignBase64Url(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return bytesToBase64Url(new Uint8Array(sig));
}

function isHttpsRequest(c: AppContext): boolean {
  const proto = c.req.header('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (proto === 'https') return true;
  if (proto === 'http') return false;
  return c.req.url.startsWith('https://');
}

const PERSISTENT_COOKIE_MAX_AGE_SEC = 365 * 24 * 60 * 60; // 1 year for persistent mobile cookie

function setSessionCookie(c: AppContext, token: string, persistent = false): void {
  const secure = isHttpsRequest(c);
  setCookie(c, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure,
    sameSite: secure ? 'None' : 'Lax',
    path: '/',
    maxAge: persistent ? PERSISTENT_COOKIE_MAX_AGE_SEC : Math.floor(SESSION_TTL_MS / 1000),
  });
}

function clearSessionCookie(c: AppContext): void {
  const secure = isHttpsRequest(c);
  deleteCookie(c, SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure,
    sameSite: secure ? 'None' : 'Lax',
    path: '/',
  });
}

async function issueSessionToken(
  c: AppContext,
  claims: Omit<TokenClaims, 'exp' | 'persistent'>,
  persistent = false
): Promise<string> {
  const payloadJson = JSON.stringify({
    ...claims,
    iat: Date.now(),
    exp: persistent ? 0 : Date.now() + SESSION_TTL_MS,
    persistent: persistent || undefined,
    jti: randomHex(12),
  });
  const payload = bytesToBase64Url(encoder.encode(payloadJson));
  const sig = await hmacSignBase64Url(await getSessionSecret(c), payload);
  const token = `${payload}.${sig}`;
  setSessionCookie(c, token, persistent);
  return token;
}

async function verifySessionToken(
  c: AppContext,
  token: string | undefined
): Promise<TokenClaims | null> {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = await hmacSignBase64Url(await getSessionSecret(c), payload);
  const sigBytes = encoder.encode(sig);
  const expectedBytes = encoder.encode(expectedSig);
  if (!constantTimeBytesEqual(sigBytes, expectedBytes)) {
    logEvent('warn', 'auth.token_invalid_signature', {
      path: c.req.path,
      usingExplicitSessionSecret: Boolean(getEnv(c, 'ADMIN_SESSION_SECRET')?.trim()),
    });
    return null;
  }
  const payloadBytes = base64UrlToBytes(payload);
  if (!payloadBytes) return null;
  try {
    const parsed = JSON.parse(decoder.decode(payloadBytes)) as Partial<TokenClaims>;
    const isPersistent = parsed.persistent === true;
    if (
      (parsed.role !== 'super_admin' && parsed.role !== 'shop_admin' && parsed.role !== 'staff') ||
      typeof parsed.userId !== 'string' ||
      typeof parsed.email !== 'string' ||
      (!isPersistent && (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()))
    ) {
      return null;
    }
    return {
      role: parsed.role,
      userId: parsed.userId,
      shopId: typeof parsed.shopId === 'string' ? parsed.shopId : 'super_admin_shop',
      shopName: typeof parsed.shopName === 'string' ? parsed.shopName : '',
      email: parsed.email,
      name: typeof parsed.name === 'string' ? parsed.name : '',
      exp: typeof parsed.exp === 'number' ? parsed.exp : 0,
      persistent: isPersistent || undefined,
    };
  } catch {
    return null;
  }
}

// ===========================================================================
// PRESET CATALOG SEEDING & SANITIZATION
// ===========================================================================

function seedBuiltInPresets(): void {
  for (const preset of Object.values(SHOP_PRESETS)) {
    presetsByType.set(preset.type, {
      ...preset,
      categories: preset.categories.map((cat) => ({ ...cat })),
      products: preset.products.map((prod) => ({ ...prod })),
      expenseCategories: preset.expenseCategories.map((exp) => ({ ...exp })),
      isBuiltIn: true,
    });
  }
}

seedBuiltInPresets();

function getOrderedPresets(): ShopPresetTemplate[] {
  const all = Array.from(presetsByType.values());
  const builtInOrder = new Map<string, number>(BUILTIN_PRESET_IDS.map((id, i) => [id, i]));
  return all.sort((a, b) => {
    const ai = builtInOrder.has(a.type) ? (builtInOrder.get(a.type) as number) : 999;
    const bi = builtInOrder.has(b.type) ? (builtInOrder.get(b.type) as number) : 999;
    if (ai !== bi) return ai - bi;
    return a.labelEn.localeCompare(b.labelEn);
  });
}

function sanitizePresetPayload(
  rawType: string,
  body: Record<string, unknown>
): { ok: true; preset: ShopPresetTemplate } | { ok: false; error: string } {
  const type = rawType.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (type.length < 2 || type.length > 40) {
    return { ok: false, error: 'Category ID must be 2 to 40 lowercase letters, numbers, or underscores.' };
  }

  const labelTa = typeof body.labelTa === 'string' ? body.labelTa.trim().slice(0, 80) : '';
  const labelEn = typeof body.labelEn === 'string' ? body.labelEn.trim().slice(0, 80) : '';
  if (!labelTa && !labelEn) {
    return { ok: false, error: 'Please provide at least a Tamil or English category name.' };
  }

  const subtitleTa = typeof body.subtitleTa === 'string' ? body.subtitleTa.trim().slice(0, 140) : '';
  const subtitleEn = typeof body.subtitleEn === 'string' ? body.subtitleEn.trim().slice(0, 140) : '';
  const defaultShopNameTa =
    typeof body.defaultShopNameTa === 'string' && body.defaultShopNameTa.trim()
      ? body.defaultShopNameTa.trim().slice(0, 80)
      : labelTa || labelEn;
  const defaultShopNameEn =
    typeof body.defaultShopNameEn === 'string' && body.defaultShopNameEn.trim()
      ? body.defaultShopNameEn.trim().slice(0, 80)
      : labelEn || labelTa;

  const rawCategories = Array.isArray(body.categories) ? body.categories.slice(0, 25) : [];
  const categories = rawCategories
    .map((c, idx) => {
      if (!c || typeof c !== 'object') return null;
      const obj = c as Record<string, unknown>;
      const nameTa = typeof obj.nameTa === 'string' ? obj.nameTa.trim().slice(0, 60) : '';
      const nameEn = typeof obj.nameEn === 'string' ? obj.nameEn.trim().slice(0, 60) : '';
      if (!nameTa && !nameEn) return null;
      const rawId = typeof obj.id === 'string' ? obj.id.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_') : '';
      const id = rawId && rawId.length <= 40 ? rawId : `cat_${idx + 1}`;
      return { id, nameTa: nameTa || nameEn, nameEn: nameEn || nameTa };
    })
    .filter((c): c is { id: string; nameTa: string; nameEn: string } => Boolean(c));

  if (categories.length === 0) {
    categories.push({ id: 'main', nameTa: 'முக்கிய பொருட்கள்', nameEn: 'Main Items' });
  }
  const catIds = new Set(categories.map((c) => c.id));
  const fallbackCatId = categories[0].id;

  const rawProducts = Array.isArray(body.products) ? body.products.slice(0, 120) : [];
  const products = rawProducts
    .map((p, idx) => {
      if (!p || typeof p !== 'object') return null;
      const obj = p as Record<string, unknown>;
      const nameTa = typeof obj.nameTa === 'string' ? obj.nameTa.trim().slice(0, 80) : '';
      const nameEn = typeof obj.nameEn === 'string' ? obj.nameEn.trim().slice(0, 80) : '';
      if (!nameTa && !nameEn) return null;
      const numPrice = Number(obj.price);
      if (!Number.isFinite(numPrice) || numPrice < 0 || numPrice > 1_000_000) return null;
      const rawId = typeof obj.id === 'string' ? obj.id.trim().replace(/[^a-zA-Z0-9_-]/g, '_') : '';
      const id = rawId && rawId.length <= 50 ? rawId : `${type}_item_${idx + 1}`;
      const rawCat = typeof obj.category === 'string' ? obj.category.trim() : '';
      const category = catIds.has(rawCat) ? rawCat : fallbackCatId;
      return {
        id,
        nameTa: nameTa || nameEn,
        nameEn: nameEn || nameTa,
        price: Math.round(numPrice),
        category,
      };
    })
    .filter(
      (p): p is { id: string; nameTa: string; nameEn: string; price: number; category: string } =>
        Boolean(p)
    );

  const rawExpenses = Array.isArray(body.expenseCategories) ? body.expenseCategories.slice(0, 40) : [];
  const expenseCategories = rawExpenses
    .map((e, idx) => {
      if (!e || typeof e !== 'object') return null;
      const obj = e as Record<string, unknown>;
      const nameTa = typeof obj.nameTa === 'string' ? obj.nameTa.trim().slice(0, 60) : '';
      const nameEn = typeof obj.nameEn === 'string' ? obj.nameEn.trim().slice(0, 60) : '';
      if (!nameTa && !nameEn) return null;
      const rawId = typeof obj.id === 'string' ? obj.id.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_') : '';
      const id = rawId && rawId.length <= 40 ? rawId : `exp_${idx + 1}`;
      return { id, nameTa: nameTa || nameEn, nameEn: nameEn || nameTa };
    })
    .filter((e): e is { id: string; nameTa: string; nameEn: string } => Boolean(e));

  if (expenseCategories.length === 0) {
    expenseCategories.push(
      { id: 'exp_stock', nameTa: 'சரக்கு கொள்முதல்', nameEn: 'Stock Purchase' },
      { id: 'exp_other', nameTa: 'இதர செலவு', nameEn: 'Other Expense' }
    );
  }

  return {
    ok: true,
    preset: {
      type,
      labelTa: labelTa || labelEn,
      labelEn: labelEn || labelTa,
      subtitleTa: subtitleTa || subtitleEn,
      subtitleEn: subtitleEn || subtitleTa,
      defaultShopNameTa,
      defaultShopNameEn,
      categories,
      products,
      expenseCategories,
      isBuiltIn: BUILTIN_SET.has(type),
      updatedAt: Date.now(),
    },
  };
}

// ===========================================================================
// REQUEST & VALIDATION HELPERS
// ===========================================================================

function extractBearerToken(c: AppContext): string | undefined {
  const auth = c.req.header('authorization');
  if (auth && auth.startsWith('Bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookieToken = getCookie(c, SESSION_COOKIE_NAME)?.trim();
  return cookieToken || undefined;
}

function getClientIp(c: AppContext): string {
  const cfIp = c.req.header('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  const forwarded = c.req.header('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return c.req.header('x-real-ip')?.trim() || 'unknown';
}

async function readJsonBody(c: AppContext): Promise<Record<string, unknown>> {
  try {
    const parsed = await c.req.json();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = failedAttempts.get(key);
  if (!entry || entry.resetAt <= now) return true;
  return entry.count < 12;
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const entry = failedAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    failedAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

function clearFailedAttempts(key: string): void {
  failedAttempts.delete(key);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 120;
}

function isValidString(val: unknown, maxLen = 160): val is string {
  return typeof val === 'string' && val.length <= maxLen;
}

function isFiniteNonNegNumber(val: unknown, max = 10_000_000): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0 && val <= max;
}

function toPublicUser(u: StoredUserAccount) {
  return {
    id: u.id,
    role: u.role,
    shopId: u.shopId,
    shopName: u.shopName,
    shopType: u.shopType,
    name: u.name,
    email: u.email,
    status: u.status,
    mustChangePassword: Boolean(u.mustChangePassword),
    createdAt: u.createdAt,
    otpSetAt: u.otpSetAt ?? null,
    otpExpiresAt: u.otpExpiresAt ?? null,
    otpPurpose: u.otpPurpose ?? null,
    passwordResetRequestedAt: u.passwordResetRequestedAt ?? null,
    verifiedAt: u.verifiedAt ?? null,
  };
}

function findUserByEmail(email: string): StoredUserAccount | undefined {
  const norm = email.trim().toLowerCase();
  for (const u of usersById.values()) {
    if (u.email === norm) return u;
  }
  return undefined;
}

function buildStaffDefaultPassword(email: string): string {
  const localPart = email.trim().toLowerCase().split('@')[0] || 'staff';
  const year = new Date().getFullYear();
  return `${localPart}@${year}`;
}

async function buildDeterministicVector(seed: string, dimension: number): Promise<number[]> {
  const dim = Math.max(1, Math.min(dimension, 4096));
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(seed));
  const hash = new Uint8Array(digest);
  const vec = new Array<number>(dim);
  let normSq = 0;
  for (let i = 0; i < dim; i++) {
    const byte = hash[i % hash.length];
    const angle = (byte + i * 31) * 0.0174533;
    const val = Math.sin(angle) + 0.5 * Math.cos(angle * 0.5);
    vec[i] = val;
    normSq += val * val;
  }
  const norm = Math.sqrt(normSq) || 1;
  for (let i = 0; i < dim; i++) {
    vec[i] = Number((vec[i] / norm).toFixed(6));
  }
  return vec;
}

// ===========================================================================
// UPSTASH VECTOR CLOUD STORAGE HELPERS
// ===========================================================================

async function getIndexCaps(
  index: Index<Record<string, unknown>>,
  namespace: string,
  forceRefresh = false
): Promise<CachedIndexCaps> {
  if (!forceRefresh && cachedCaps && Date.now() - cachedCaps.fetchedAt < 60_000) {
    return cachedCaps;
  }
  const info = await index.info();
  const rawInfo = info as unknown as {
    dimension?: number;
    vectorCount?: number;
    similarityFunction?: string;
    denseIndex?: { dimension?: number; embeddingModel?: string; similarityFunction?: string };
    namespaces?: Record<string, { vectorCount?: number }>;
  };
  const dimension = rawInfo.dimension || rawInfo.denseIndex?.dimension || 0;
  const embeddingModel = rawInfo.denseIndex?.embeddingModel || null;
  const similarityFunction = rawInfo.similarityFunction || rawInfo.denseIndex?.similarityFunction || null;
  const nsCount = rawInfo.namespaces?.[namespace]?.vectorCount;
  const vectorCount = typeof nsCount === 'number' ? nsCount : rawInfo.vectorCount || 0;

  cachedCaps = {
    dimension,
    embeddingModel,
    similarityFunction,
    vectorCount,
    fetchedAt: Date.now(),
  };
  logEvent('info', 'upstash.index_info', {
    namespace,
    dimension,
    embeddingModel,
    vectorCount,
  });
  return cachedCaps;
}

async function upsertRecordsSmart(
  index: Index<Record<string, unknown>>,
  namespace: string,
  records: Array<{ id: string; text: string; metadata: Record<string, unknown> }>
): Promise<void> {
  if (records.length === 0) return;
  const caps = await getIndexCaps(index, namespace);
  const preferAutoEmbed = Boolean(caps.embeddingModel) || caps.dimension === 0;

  const CHUNK_SIZE = 40;
  for (let i = 0; i < records.length; i += CHUNK_SIZE) {
    const chunk = records.slice(i, i + CHUNK_SIZE);
    if (preferAutoEmbed) {
      try {
        await index.upsert(
          chunk.map((r) => ({ id: r.id, data: r.text, metadata: r.metadata })),
          { namespace }
        );
        continue;
      } catch (err) {
        logEvent('warn', 'upstash.auto_embed_fallback', {
          namespace,
          chunkSize: chunk.length,
          dimension: caps.dimension,
          error: formatUpstashError(err),
        });
        if (caps.dimension <= 0) throw err;
      }
    }
    const dim = caps.dimension > 0 ? caps.dimension : 384;
    const vectorized = await Promise.all(
      chunk.map(async (r) => ({
        id: r.id,
        vector: await buildDeterministicVector(`${r.id}:${r.text}`, dim),
        metadata: r.metadata,
      }))
    );
    await index.upsert(vectorized, { namespace });
  }
  cachedCaps = null;
}

async function ensureCloudAuthLoaded(c: AppContext): Promise<void> {
  if (loadedCloudAuth) return;
  loadedCloudAuth = true;
  const index = getVectorIndex(c);
  if (!index) return;
  const namespace = getVectorNamespace(c);

  try {
    let cursor = '0';
    let pages = 0;
    while (pages < 10) {
      const page = await index.range(
        { cursor, limit: 100, prefix: 'meta:user:', includeMetadata: true, includeVectors: false },
        { namespace }
      );
      for (const vec of page.vectors || []) {
        const m = (vec.metadata || {}) as Record<string, unknown>;
        if (
          typeof m.id === 'string' &&
          typeof m.email === 'string' &&
          typeof m.passwordHash === 'string' &&
          typeof m.passwordSalt === 'string'
        ) {
          usersById.set(m.id, {
            id: m.id,
            role: m.role === 'staff' ? 'staff' : 'shop_admin',
            shopId: typeof m.shopId === 'string' && m.shopId ? m.shopId : `shop_${m.id}`,
            shopName: typeof m.shopName === 'string' ? m.shopName : '',
            shopType: typeof m.shopType === 'string' ? m.shopType : 'pakoda_soup',
            name: typeof m.name === 'string' ? m.name : '',
            email: m.email.toLowerCase(),
            passwordSalt: m.passwordSalt,
            passwordHash: m.passwordHash,
            status: m.status === 'verified' || m.status === 'otp_sent' ? m.status : 'pending_otp',
            mustChangePassword: Boolean(m.mustChangePassword),
            otpSalt: typeof m.otpSalt === 'string' && m.otpSalt ? m.otpSalt : undefined,
            otpHash: typeof m.otpHash === 'string' && m.otpHash ? m.otpHash : undefined,
            otpSetAt: typeof m.otpSetAt === 'number' && m.otpSetAt > 0 ? m.otpSetAt : undefined,
            otpExpiresAt: typeof m.otpExpiresAt === 'number' && m.otpExpiresAt > 0 ? m.otpExpiresAt : undefined,
            otpPurpose: m.otpPurpose === 'reset' || m.otpPurpose === 'verify' ? m.otpPurpose : undefined,
            otpFailedAttempts:
              typeof m.otpFailedAttempts === 'number' && m.otpFailedAttempts > 0
                ? m.otpFailedAttempts
                : 0,
            passwordResetRequestedAt:
              typeof m.passwordResetRequestedAt === 'number' && m.passwordResetRequestedAt > 0
                ? m.passwordResetRequestedAt
                : undefined,
            createdBy: typeof m.createdBy === 'string' && m.createdBy ? m.createdBy : undefined,
            createdAt: typeof m.createdAt === 'number' ? m.createdAt : Date.now(),
            verifiedAt: typeof m.verifiedAt === 'number' && m.verifiedAt > 0 ? m.verifiedAt : undefined,
            updatedAt: typeof m.updatedAt === 'number' ? m.updatedAt : Date.now(),
          });
        }
      }
      pages += 1;
      if (!page.nextCursor || page.nextCursor === '' || page.nextCursor === '0') break;
      cursor = String(page.nextCursor);
    }

    let pCursor = '0';
    let pPages = 0;
    while (pPages < 5) {
      const pPage = await index.range(
        { cursor: pCursor, limit: 100, prefix: 'meta:preset:', includeMetadata: true, includeVectors: false },
        { namespace }
      );
      for (const vec of pPage.vectors || []) {
        const m = (vec.metadata || {}) as Record<string, unknown>;
        if (typeof m.type === 'string' && typeof m.presetJson === 'string') {
          try {
            const parsed = JSON.parse(m.presetJson) as ShopPresetTemplate;
            if (parsed && typeof parsed.type === 'string') {
              presetsByType.set(parsed.type, {
                ...parsed,
                isBuiltIn: BUILTIN_SET.has(parsed.type),
              });
            }
          } catch {
            // Ignore malformed preset record
          }
        }
      }
      pPages += 1;
      if (!pPage.nextCursor || pPage.nextCursor === '' || pPage.nextCursor === '0') break;
      pCursor = String(pPage.nextCursor);
    }
    logEvent('info', 'cloud_auth.loaded', {
      namespace,
      host: getUpstashHost(c),
      usersLoaded: usersById.size,
      presetsLoaded: presetsByType.size,
    });
  } catch (err) {
    // Allow subsequent requests to retry cloud auth load after transient Upstash errors
    loadedCloudAuth = false;
    recordUpstashFailure(c, 'load_auth', err);
  }
}

async function persistUserToCloud(c: AppContext, u: StoredUserAccount): Promise<void> {
  const index = getVectorIndex(c);
  if (!index) {
    logEvent('warn', 'upstash.persist_user_skipped', { reason: 'not_configured', userId: u.id });
    return;
  }
  const namespace = getVectorNamespace(c);
  try {
    await upsertRecordsSmart(index, namespace, [
      {
        id: `meta:user:${u.id}`,
        text: `user ${u.role} ${u.email} ${u.shopName}`,
        metadata: {
          recordType: 'user_account',
          id: u.id,
          role: u.role,
          shopId: u.shopId,
          shopName: u.shopName,
          shopType: u.shopType,
          name: u.name,
          email: u.email,
          passwordSalt: u.passwordSalt,
          passwordHash: u.passwordHash,
          status: u.status,
          mustChangePassword: Boolean(u.mustChangePassword),
          otpSalt: u.otpSalt || '',
          otpHash: u.otpHash || '',
          otpSetAt: u.otpSetAt || 0,
          otpExpiresAt: u.otpExpiresAt || 0,
          otpPurpose: u.otpPurpose || '',
          otpFailedAttempts: u.otpFailedAttempts || 0,
          passwordResetRequestedAt: u.passwordResetRequestedAt || 0,
          createdBy: u.createdBy || '',
          createdAt: u.createdAt,
          verifiedAt: u.verifiedAt || 0,
          updatedAt: u.updatedAt,
        },
      },
    ]);
    logEvent('info', 'upstash.persist_user_ok', { namespace, userId: u.id, role: u.role });
  } catch (err) {
    recordUpstashFailure(c, 'persist_user', err, { userId: u.id, role: u.role });
  }
}

async function deleteUserFromCloud(c: AppContext, userId: string): Promise<void> {
  const index = getVectorIndex(c);
  if (!index) return;
  const namespace = getVectorNamespace(c);
  try {
    await index.delete([`meta:user:${userId}`], { namespace });
    cachedCaps = null;
    logEvent('info', 'upstash.delete_user_ok', { namespace, userId });
  } catch (err) {
    recordUpstashFailure(c, 'delete_user', err, { userId });
  }
}

async function persistPresetToCloud(c: AppContext, preset: ShopPresetTemplate): Promise<void> {
  const index = getVectorIndex(c);
  if (!index) return;
  const namespace = getVectorNamespace(c);
  try {
    await upsertRecordsSmart(index, namespace, [
      {
        id: `meta:preset:${preset.type}`,
        text: `shop preset ${preset.type} ${preset.labelEn} ${preset.labelTa}`,
        metadata: {
          recordType: 'shop_preset',
          type: preset.type,
          presetJson: JSON.stringify(preset),
          updatedAt: preset.updatedAt || Date.now(),
        },
      },
    ]);
    logEvent('info', 'upstash.persist_preset_ok', { namespace, presetType: preset.type });
  } catch (err) {
    recordUpstashFailure(c, 'persist_preset', err, { presetType: preset.type });
  }
}

async function deletePresetFromCloud(c: AppContext, type: string): Promise<void> {
  const index = getVectorIndex(c);
  if (!index) return;
  const namespace = getVectorNamespace(c);
  try {
    await index.delete([`meta:preset:${type}`], { namespace });
    cachedCaps = null;
    logEvent('info', 'upstash.delete_preset_ok', { namespace, presetType: type });
  } catch (err) {
    recordUpstashFailure(c, 'delete_preset', err, { presetType: type });
  }
}

// ===========================================================================
// SHARED HONO APP (Cloudflare Workers + Vercel + Render / Local Node)
// ===========================================================================

export const app = new Hono<{ Bindings: AppBindings }>();

// Structured API request tracing (never logs request bodies, headers, tokens, or passwords)
app.use('/api/*', async (c, next) => {
  const start = Date.now();
  await next();
  logEvent('info', 'api.request', {
    method: c.req.method,
    path: c.req.path,
    status: c.res.status,
    durationMs: Date.now() - start,
  });
});

// Strict allowlist CORS for split deployments (Vercel / Cloudflare Pages / Capacitor Android & iOS -> API)
const DEFAULT_CAPACITOR_ORIGINS = [
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
];

app.use('/api/*', async (c, next) => {
  const rawAllowed = getEnv(c, 'ALLOWED_ORIGINS') || '';
  const allowedOrigins = new Set([
    ...DEFAULT_CAPACITOR_ORIGINS,
    ...rawAllowed
      .split(',')
      .map((origin) => origin.trim().replace(/\/$/, ''))
      .filter(Boolean),
  ]);
  const origin = (c.req.header('origin') || '').replace(/\/$/, '');
  if (origin && allowedOrigins.has(origin)) {
    c.header('Access-Control-Allow-Origin', origin);
    c.header('Access-Control-Allow-Credentials', 'true');
    c.header('Access-Control-Expose-Headers', 'X-Upstash-Error');
    c.header('Vary', 'Origin');
    c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    c.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (c.req.method === 'OPTIONS') {
      return c.body(null, 204);
    }
  }
  await next();
});

app.use(
  '/api/*',
  bodyLimit({
    maxSize: 1024 * 1024, // 1 MB
    onError: (c) => c.json({ error: 'Request payload exceeds 1MB limit.' }, 413),
  })
);

// ===========================================================================
// UNIFIED ROLE-BASED AUTH ROUTES (super_admin | shop_admin | staff)
// ===========================================================================

app.get('/api/health', (c) => {
  const saDiag = inspectSuperAdminEnv(c);
  const health = {
    ok: true,
    hasUpstash: Boolean(getUpstashConfig(c)),
    upstashHost: getUpstashHost(c),
    upstashNamespace: getVectorNamespace(c),
    hasSuperAdmin: Boolean(getEnvSuperAdmin(c)),
    hasSuperAdminEmail: saDiag.hasEmail,
    hasSuperAdminPassword: saDiag.hasPassword,
    superAdminPasswordFormat: saDiag.passwordFormat,
    superAdminEmailHasQuotes: saDiag.emailHasQuotes,
    superAdminPasswordHasQuotes: saDiag.passwordHasQuotes,
    hasSessionSecret: Boolean(getEnv(c, 'ADMIN_SESSION_SECRET')?.trim()),
    boundEnvKeys: getBoundEnvKeys(c),
  };
  logEvent('info', 'health.check', health);
  return c.json(health);
});

app.get('/api/auth/status', async (c) => {
  await ensureCloudAuthLoaded(c);
  return c.json({
    superAdminConfigured: Boolean(getEnvSuperAdmin(c)),
  });
});

app.get('/api/auth/me', async (c) => {
  const token = extractBearerToken(c);
  if (!token) {
    return c.json({ authenticated: false, user: null });
  }
  const claims = await verifySessionToken(c, token);
  if (!claims) {
    clearSessionCookie(c);
    return c.json({ authenticated: false, user: null });
  }

  if (claims.role === 'super_admin') {
    const envSa = getEnvSuperAdmin(c);
    if (!envSa || envSa.email !== claims.email) {
      clearSessionCookie(c);
      return c.json({ authenticated: false, user: null });
    }
    return c.json({
      authenticated: true,
      token,
      user: {
        id: 'super_admin',
        role: 'super_admin' as const,
        shopId: 'super_admin_shop',
        shopName: 'Super Admin',
        shopType: 'pakoda_soup',
        name: 'Super Admin',
        email: envSa.email,
        status: 'verified' as const,
        mustChangePassword: false,
        createdAt: Date.now(),
        otpSetAt: null,
        otpExpiresAt: null,
        verifiedAt: Date.now(),
      },
    });
  }

  await ensureCloudAuthLoaded(c);
  const user = usersById.get(claims.userId);
  if (!user || user.status !== 'verified') {
    clearSessionCookie(c);
    return c.json({ authenticated: false, user: null });
  }

  return c.json({
    authenticated: true,
    token,
    user: toPublicUser(user),
  });
});

app.post('/api/auth/signup', async (c) => {
  await ensureCloudAuthLoaded(c);
  const ip = getClientIp(c);
  if (!checkRateLimit(`signup:${ip}`)) {
    return c.json({ error: 'Too many signup attempts. Please wait a few minutes.' }, 429);
  }

  const body = await readJsonBody(c);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const shopName = typeof body.shopName === 'string' ? body.shopName.trim() : '';
  const shopType = typeof body.shopType === 'string' ? body.shopType.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (name.length < 2 || name.length > 80) {
    return c.json({ error: 'Please enter your name (2–80 characters).' }, 400);
  }
  if (shopName.length < 2 || shopName.length > 80) {
    return c.json({ error: 'Please enter your shop name (2–80 characters).' }, 400);
  }
  if (!shopType || !presetsByType.has(shopType)) {
    return c.json({ error: 'Please select a valid shop category.' }, 400);
  }
  if (!isValidEmail(email)) {
    return c.json({ error: 'Please enter a valid email address.' }, 400);
  }
  if (password.length < 6 || password.length > 72) {
    return c.json({ error: 'Password must be at least 6 characters.' }, 400);
  }

  const envSa = getEnvSuperAdmin(c);
  if ((envSa && envSa.email === email) || findUserByEmail(email)) {
    return c.json(
      { error: 'This email is already registered. Please sign in or verify your OTP.' },
      409
    );
  }

  const pw = await hashSecret(password);
  const now = Date.now();
  const userId = `usr_${now.toString(36)}_${randomHex(4)}`;
  const shopId = `shop_${now.toString(36)}_${randomHex(3)}`;

  const user: StoredUserAccount = {
    id: userId,
    role: 'shop_admin',
    shopId,
    shopName,
    shopType,
    name,
    email,
    passwordSalt: pw.salt,
    passwordHash: pw.hash,
    status: 'pending_otp',
    createdAt: now,
    updatedAt: now,
  };

  usersById.set(user.id, user);
  await persistUserToCloud(c, user);

  return c.json({ ok: true, user: toPublicUser(user) }, 201);
});

app.post('/api/auth/verify-otp', async (c) => {
  await ensureCloudAuthLoaded(c);
  const ip = getClientIp(c);
  if (!checkRateLimit(`otp:${ip}`)) {
    return c.json({ error: 'Too many OTP attempts. Please wait a few minutes.' }, 429);
  }

  const body = await readJsonBody(c);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const otp = typeof body.otp === 'string' ? body.otp.trim() : '';

  if (!isValidEmail(email) || otp.length < 4 || otp.length > 12) {
    return c.json({ error: 'Please enter your email and OTP.' }, 400);
  }

  const user = findUserByEmail(email);
  if (!user) {
    recordFailedAttempt(`otp:${ip}`);
    return c.json({ error: 'No account found for this email.' }, 404);
  }

  if (user.status === 'verified') {
    return c.json({ error: 'Account is already verified. Please sign in with your password.' }, 409);
  }

  if (!user.otpHash || !user.otpSalt) {
    return c.json(
      {
        error:
          user.role === 'staff'
            ? 'Your Shop Admin has not set your OTP yet. Please wait for the OTP.'
            : 'Super Admin has not set your OTP yet. Please wait for your OTP.',
      },
      400
    );
  }

  if (user.otpExpiresAt && user.otpExpiresAt < Date.now()) {
    return c.json({ error: 'This OTP has expired. Please request a new OTP.' }, 400);
  }

  if (!(await verifySecretHash(otp, user.otpSalt, user.otpHash))) {
    recordFailedAttempt(`otp:${ip}`);
    return c.json({ error: 'Invalid OTP. Please check the code you received.' }, 401);
  }

  clearFailedAttempts(`otp:${ip}`);
  const now = Date.now();
  user.status = 'verified';
  user.otpHash = undefined;
  user.otpSalt = undefined;
  user.otpSetAt = undefined;
  user.otpExpiresAt = undefined;
  user.otpPurpose = undefined;
  user.otpFailedAttempts = 0;
  user.passwordResetRequestedAt = undefined;
  user.verifiedAt = now;
  user.updatedAt = now;

  await persistUserToCloud(c, user);

  const persistent = Boolean(body.persistent);
  const token = await issueSessionToken(
    c,
    {
      role: user.role,
      userId: user.id,
      shopId: user.shopId,
      shopName: user.shopName,
      email: user.email,
      name: user.name,
    },
    persistent
  );

  return c.json({ ok: true, token, user: toPublicUser(user) });
});

app.post('/api/auth/forgot-password', async (c) => {
  await ensureCloudAuthLoaded(c);
  const ip = getClientIp(c);
  if (!checkRateLimit(`forgot:${ip}`)) {
    return c.json({ error: 'Too many password reset requests. Please wait a few minutes.' }, 429);
  }

  const body = await readJsonBody(c);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!isValidEmail(email)) {
    return c.json({ error: 'Please enter a valid email address.' }, 400);
  }

  // Record attempt to throttle abuse without leaking whether the email exists
  recordFailedAttempt(`forgot:${ip}`);

  const envSa = getEnvSuperAdmin(c);
  const user = envSa && envSa.email === email ? undefined : findUserByEmail(email);

  if (user) {
    const now = Date.now();
    user.passwordResetRequestedAt = now;
    user.updatedAt = now;
    await persistUserToCloud(c, user);
  }

  return c.json({
    ok: true,
    message:
      'If an account exists for this email, your password reset request has been submitted. Contact your Shop Admin or Super Admin to receive your Reset OTP.',
  });
});

app.post('/api/auth/reset-password', async (c) => {
  await ensureCloudAuthLoaded(c);
  const ip = getClientIp(c);
  const body = await readJsonBody(c);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const otp = typeof body.otp === 'string' ? body.otp.trim() : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  if (!checkRateLimit(`reset:${ip}`) || (email && !checkRateLimit(`reset_email:${email}`))) {
    return c.json({ error: 'Too many password reset attempts. Please wait a few minutes.' }, 429);
  }

  if (!isValidEmail(email)) {
    return c.json({ error: 'Please enter a valid email address.' }, 400);
  }
  if (otp.length < 4 || otp.length > 12 || !/^[a-zA-Z0-9]+$/.test(otp)) {
    return c.json({ error: 'Please enter the Reset OTP you received.' }, 400);
  }
  if (newPassword.length < 6 || newPassword.length > 72) {
    return c.json({ error: 'New password must be at least 6 characters.' }, 400);
  }

  const envSa = getEnvSuperAdmin(c);
  if (envSa && envSa.email === email) {
    recordFailedAttempt(`reset:${ip}`);
    return c.json({ error: 'Invalid email or Reset OTP.' }, 401);
  }

  const user = findUserByEmail(email);
  if (!user || !user.otpHash || !user.otpSalt) {
    recordFailedAttempt(`reset:${ip}`);
    if (email) recordFailedAttempt(`reset_email:${email}`);
    return c.json({ error: 'Invalid email or Reset OTP. Please ask your admin for a Reset OTP.' }, 401);
  }

  if (user.otpPurpose !== 'reset') {
    recordFailedAttempt(`reset:${ip}`);
    recordFailedAttempt(`reset_email:${email}`);
    return c.json({ error: 'No active password reset OTP found. Please ask your admin to set a Reset OTP.' }, 400);
  }

  if (user.otpExpiresAt && user.otpExpiresAt < Date.now()) {
    return c.json({ error: 'This Reset OTP has expired. Please request a new Reset OTP.' }, 400);
  }

  const validOtp = await verifySecretHash(otp, user.otpSalt, user.otpHash);
  if (!validOtp) {
    recordFailedAttempt(`reset:${ip}`);
    recordFailedAttempt(`reset_email:${email}`);
    user.otpFailedAttempts = (user.otpFailedAttempts || 0) + 1;
    // Burn OTP after 5 wrong guesses to prevent brute-forcing short codes
    if (user.otpFailedAttempts >= 5) {
      user.otpHash = undefined;
      user.otpSalt = undefined;
      user.otpSetAt = undefined;
      user.otpExpiresAt = undefined;
      user.otpPurpose = undefined;
      user.otpFailedAttempts = 0;
      user.updatedAt = Date.now();
      await persistUserToCloud(c, user);
      return c.json(
        { error: 'Too many invalid OTP attempts. Please ask your admin for a new Reset OTP.' },
        401
      );
    }
    await persistUserToCloud(c, user);
    return c.json({ error: 'Invalid email or Reset OTP.' }, 401);
  }

  clearFailedAttempts(`reset:${ip}`);
  clearFailedAttempts(`reset_email:${email}`);

  const now = Date.now();
  const pw = await hashSecret(newPassword);
  user.passwordSalt = pw.salt;
  user.passwordHash = pw.hash;
  user.mustChangePassword = false;
  user.status = 'verified';
  if (!user.verifiedAt) user.verifiedAt = now;
  user.otpHash = undefined;
  user.otpSalt = undefined;
  user.otpSetAt = undefined;
  user.otpExpiresAt = undefined;
  user.otpPurpose = undefined;
  user.otpFailedAttempts = 0;
  user.passwordResetRequestedAt = undefined;
  user.updatedAt = now;

  await persistUserToCloud(c, user);

  const persistent = Boolean(body.persistent);
  const token = await issueSessionToken(
    c,
    {
      role: user.role,
      userId: user.id,
      shopId: user.shopId,
      shopName: user.shopName,
      email: user.email,
      name: user.name,
    },
    persistent
  );

  return c.json({ ok: true, token, user: toPublicUser(user) });
});

app.post('/api/auth/login', async (c) => {
  await ensureCloudAuthLoaded(c);
  const ip = getClientIp(c);
  if (!checkRateLimit(`login:${ip}`)) {
    logEvent('warn', 'auth.login', { outcome: 'rate_limited' });
    return c.json({ error: 'Too many login attempts. Please wait a few minutes.' }, 429);
  }

  const body = await readJsonBody(c);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const persistent = Boolean(body.persistent);

  if (!isValidEmail(email) || !password || password.length > 72) {
    logEvent('warn', 'auth.login', { outcome: 'invalid_input' });
    return c.json({ error: 'Please enter your email and password.' }, 400);
  }

  // 1. Check Backend Super Admin first
  const saDiag = inspectSuperAdminEnv(c);
  const envSa = getEnvSuperAdmin(c);
  const hasSessionSecret = Boolean(getEnv(c, 'ADMIN_SESSION_SECRET')?.trim());
  const superAdminEmailMatched = Boolean(envSa && email === envSa.email);

  if (envSa && superAdminEmailMatched) {
    if (!(await constantTimeStringEqual(password, envSa.password))) {
      recordFailedAttempt(`login:${ip}`);
      logEvent('warn', 'auth.login', {
        outcome: 'super_admin_wrong_password',
        ...saDiag,
        superAdminEmailMatched: true,
        hasSessionSecret,
        boundEnvKeys: getBoundEnvKeys(c),
      });
      return c.json({ error: 'Invalid email or password.' }, 401);
    }
    clearFailedAttempts(`login:${ip}`);
    logEvent('info', 'auth.login', {
      outcome: 'super_admin_ok',
      passwordFormat: envSa.format,
      hasSessionSecret,
      persistent,
      usingEphemeralFallbackSecret: !hasSessionSecret,
    });
    const token = await issueSessionToken(
      c,
      {
        role: 'super_admin',
        userId: 'super_admin',
        shopId: 'super_admin_shop',
        shopName: 'Super Admin',
        email: envSa.email,
        name: 'Super Admin',
      },
      persistent
    );
    return c.json({
      ok: true,
      token,
      user: {
        id: 'super_admin',
        role: 'super_admin' as const,
        shopId: 'super_admin_shop',
        shopName: 'Super Admin',
        shopType: 'pakoda_soup',
        name: 'Super Admin',
        email: envSa.email,
        status: 'verified' as const,
        mustChangePassword: false,
        createdAt: Date.now(),
        otpSetAt: null,
        otpExpiresAt: null,
        verifiedAt: Date.now(),
      },
    });
  }

  // 2. Check Shop Admin or Staff accounts
  const user = findUserByEmail(email);
  if (!user || !(await verifySecretHash(password, user.passwordSalt, user.passwordHash))) {
    recordFailedAttempt(`login:${ip}`);
    logEvent('warn', 'auth.login', {
      outcome: user ? 'user_wrong_password' : 'user_not_found',
      ...saDiag,
      superAdminConfigured: Boolean(envSa),
      superAdminEmailMatched: false,
      cloudUsersCount: usersById.size,
      boundEnvKeys: getBoundEnvKeys(c),
    });
    return c.json({ error: 'Invalid email or password.' }, 401);
  }

  clearFailedAttempts(`login:${ip}`);

  if (user.status !== 'verified') {
    return c.json(
      {
        error:
          user.role === 'staff'
            ? 'OTP verification required. Enter the OTP sent by your Shop Admin.'
            : 'OTP verification required. Enter the OTP sent by Super Admin.',
        needsOtp: true,
        email: user.email,
      },
      403
    );
  }

  if (user.passwordResetRequestedAt) {
    user.passwordResetRequestedAt = undefined;
    user.updatedAt = Date.now();
    await persistUserToCloud(c, user);
  }

  const token = await issueSessionToken(
    c,
    {
      role: user.role,
      userId: user.id,
      shopId: user.shopId,
      shopName: user.shopName,
      email: user.email,
      name: user.name,
    },
    persistent
  );

  return c.json({ ok: true, token, user: toPublicUser(user) });
});

app.post('/api/auth/logout', (c) => {
  const token = extractBearerToken(c);
  if (token) revokedTokens.add(token);
  clearSessionCookie(c);
  return c.json({ ok: true });
});

app.post('/api/auth/change-password', async (c) => {
  await ensureCloudAuthLoaded(c);
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Authentication required.' }, 401);
  }
  if (claims.role === 'super_admin') {
    return c.json({ error: 'Super Admin password is managed directly on the server.' }, 400);
  }
  const user = usersById.get(claims.userId);
  if (!user) {
    return c.json({ error: 'Account not found.' }, 404);
  }
  const body = await readJsonBody(c);
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
  if (!(await verifySecretHash(currentPassword, user.passwordSalt, user.passwordHash))) {
    return c.json({ error: 'Current password is incorrect.' }, 401);
  }
  if (newPassword.length < 6 || newPassword.length > 72) {
    return c.json({ error: 'New password must be at least 6 characters.' }, 400);
  }
  const pw = await hashSecret(newPassword);
  user.passwordSalt = pw.salt;
  user.passwordHash = pw.hash;
  user.mustChangePassword = false;
  user.updatedAt = Date.now();
  await persistUserToCloud(c, user);
  return c.json({ ok: true });
});

// ===========================================================================
// SHOP ADMIN STAFF & OTP MANAGEMENT (/api/shop/staff*)
// ===========================================================================

app.get('/api/shop/staff', async (c) => {
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Session expired. Please sign in again.' }, 401);
  }
  if (claims.role !== 'shop_admin' && claims.role !== 'super_admin') {
    return c.json({ error: 'Shop Admin access required.' }, 403);
  }
  await ensureCloudAuthLoaded(c);

  const staff = Array.from(usersById.values())
    .filter((u) => u.role === 'staff' && (claims.role === 'super_admin' || u.shopId === claims.shopId))
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(toPublicUser);

  return c.json({ ok: true, staff });
});

app.post('/api/shop/staff', async (c) => {
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Session expired. Please sign in again.' }, 401);
  }
  if (claims.role !== 'shop_admin' && claims.role !== 'super_admin') {
    return c.json({ error: 'Shop Admin access required.' }, 403);
  }
  await ensureCloudAuthLoaded(c);

  const body = await readJsonBody(c);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const initialOtp = typeof body.otp === 'string' ? body.otp.trim() : '';

  if (name.length < 2 || name.length > 80) {
    return c.json({ error: 'Please enter staff name (2–80 characters).' }, 400);
  }
  if (!isValidEmail(email)) {
    return c.json({ error: 'Please enter a valid staff email address.' }, 400);
  }
  if (initialOtp && (initialOtp.length < 4 || initialOtp.length > 12 || !/^[a-zA-Z0-9]+$/.test(initialOtp))) {
    return c.json({ error: 'OTP must be 4 to 12 letters or digits.' }, 400);
  }

  const envSa = getEnvSuperAdmin(c);
  if ((envSa && envSa.email === email) || findUserByEmail(email)) {
    return c.json({ error: 'This email is already registered.' }, 409);
  }

  const defaultPassword = buildStaffDefaultPassword(email);
  const pw = await hashSecret(defaultPassword);
  const now = Date.now();
  const creator = usersById.get(claims.userId);
  const shopId = creator?.shopId || claims.shopId;
  const shopName = creator?.shopName || claims.shopName || 'Shop';
  const shopType = creator?.shopType || 'pakoda_soup';

  const staffUser: StoredUserAccount = {
    id: `stf_${now.toString(36)}_${randomHex(4)}`,
    role: 'staff',
    shopId,
    shopName,
    shopType,
    name,
    email,
    passwordSalt: pw.salt,
    passwordHash: pw.hash,
    status: initialOtp ? 'otp_sent' : 'pending_otp',
    mustChangePassword: true,
    createdBy: claims.userId,
    createdAt: now,
    updatedAt: now,
  };

  if (initialOtp) {
    const otpH = await hashSecret(initialOtp);
    staffUser.otpSalt = otpH.salt;
    staffUser.otpHash = otpH.hash;
    staffUser.otpSetAt = now;
    staffUser.otpExpiresAt = now + 24 * 60 * 60 * 1000;
    staffUser.otpPurpose = 'verify';
    staffUser.otpFailedAttempts = 0;
  }

  usersById.set(staffUser.id, staffUser);
  await persistUserToCloud(c, staffUser);

  return c.json(
    {
      ok: true,
      staff: toPublicUser(staffUser),
      defaultPassword,
    },
    201
  );
});

app.post('/api/shop/staff/:id/otp', async (c) => {
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Session expired. Please sign in again.' }, 401);
  }
  if (claims.role !== 'shop_admin' && claims.role !== 'super_admin') {
    return c.json({ error: 'Shop Admin access required.' }, 403);
  }
  await ensureCloudAuthLoaded(c);

  const staffId = String(c.req.param('id') || '').trim();
  const target = usersById.get(staffId);
  if (!target || target.role !== 'staff') {
    return c.json({ error: 'Staff member not found.' }, 404);
  }
  if (claims.role === 'shop_admin' && target.shopId !== claims.shopId) {
    return c.json({ error: 'You can only manage staff in your own shop.' }, 403);
  }

  const body = await readJsonBody(c);
  const otp = typeof body.otp === 'string' ? body.otp.trim() : '';
  const requestedPurpose = body.purpose === 'reset' ? 'reset' : body.purpose === 'verify' ? 'verify' : undefined;
  if (otp.length < 4 || otp.length > 12 || !/^[a-zA-Z0-9]+$/.test(otp)) {
    return c.json({ error: 'OTP must be 4 to 12 letters or digits.' }, 400);
  }

  const hashedOtp = await hashSecret(otp);
  const now = Date.now();
  const effectivePurpose: 'verify' | 'reset' =
    requestedPurpose || (target.status === 'verified' || target.passwordResetRequestedAt ? 'reset' : 'verify');

  target.otpSalt = hashedOtp.salt;
  target.otpHash = hashedOtp.hash;
  target.otpSetAt = now;
  target.otpExpiresAt = now + 24 * 60 * 60 * 1000;
  target.otpPurpose = effectivePurpose;
  target.otpFailedAttempts = 0;
  if (target.status !== 'verified') target.status = 'otp_sent';
  target.updatedAt = now;

  await persistUserToCloud(c, target);
  return c.json({ ok: true, staff: toPublicUser(target) });
});

app.delete('/api/shop/staff/:id', async (c) => {
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Session expired. Please sign in again.' }, 401);
  }
  if (claims.role !== 'shop_admin' && claims.role !== 'super_admin') {
    return c.json({ error: 'Shop Admin access required.' }, 403);
  }
  await ensureCloudAuthLoaded(c);

  const staffId = String(c.req.param('id') || '').trim();
  const target = usersById.get(staffId);
  if (!target || target.role !== 'staff') {
    return c.json({ error: 'Staff member not found.' }, 404);
  }
  if (claims.role === 'shop_admin' && target.shopId !== claims.shopId) {
    return c.json({ error: 'You can only remove staff in your own shop.' }, 403);
  }

  usersById.delete(staffId);
  await deleteUserFromCloud(c, staffId);
  return c.json({ ok: true });
});

// ===========================================================================
// SUPER ADMIN CONSOLE ROUTES (/api/superadmin/*)
// ===========================================================================

app.get('/api/superadmin/overview', async (c) => {
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Session expired. Please sign in again.' }, 401);
  }
  if (claims.role !== 'super_admin') {
    return c.json({ error: 'Super Admin access required.' }, 403);
  }
  await ensureCloudAuthLoaded(c);

  const all = Array.from(usersById.values()).sort((a, b) => b.createdAt - a.createdAt);
  const shopAdmins = all.filter((u) => u.role === 'shop_admin').map(toPublicUser);
  const staff = all.filter((u) => u.role === 'staff').map(toPublicUser);

  return c.json({
    ok: true,
    shopAdmins,
    staff,
  });
});

app.post('/api/superadmin/users/:id/otp', async (c) => {
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Session expired. Please sign in again.' }, 401);
  }
  if (claims.role !== 'super_admin') {
    return c.json({ error: 'Super Admin access required.' }, 403);
  }
  await ensureCloudAuthLoaded(c);

  const userId = String(c.req.param('id') || '').trim();
  const target = usersById.get(userId);
  if (!target) {
    return c.json({ error: 'User not found.' }, 404);
  }

  const body = await readJsonBody(c);
  const otp = typeof body.otp === 'string' ? body.otp.trim() : '';
  const requestedPurpose = body.purpose === 'reset' ? 'reset' : body.purpose === 'verify' ? 'verify' : undefined;
  if (otp.length < 4 || otp.length > 12 || !/^[a-zA-Z0-9]+$/.test(otp)) {
    return c.json({ error: 'OTP must be 4 to 12 letters or digits.' }, 400);
  }

  const hashedOtp = await hashSecret(otp);
  const now = Date.now();
  const effectivePurpose: 'verify' | 'reset' =
    requestedPurpose || (target.status === 'verified' || target.passwordResetRequestedAt ? 'reset' : 'verify');

  target.otpSalt = hashedOtp.salt;
  target.otpHash = hashedOtp.hash;
  target.otpSetAt = now;
  target.otpExpiresAt = now + 24 * 60 * 60 * 1000;
  target.otpPurpose = effectivePurpose;
  target.otpFailedAttempts = 0;
  if (target.status !== 'verified') target.status = 'otp_sent';
  target.updatedAt = now;

  await persistUserToCloud(c, target);
  return c.json({ ok: true, user: toPublicUser(target) });
});

app.delete('/api/superadmin/users/:id', async (c) => {
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Session expired. Please sign in again.' }, 401);
  }
  if (claims.role !== 'super_admin') {
    return c.json({ error: 'Super Admin access required.' }, 403);
  }
  await ensureCloudAuthLoaded(c);

  const userId = String(c.req.param('id') || '').trim();
  const target = usersById.get(userId);
  if (!target) {
    return c.json({ error: 'User not found.' }, 404);
  }

  usersById.delete(userId);
  await deleteUserFromCloud(c, userId);
  if (target.role === 'shop_admin') {
    for (const u of Array.from(usersById.values())) {
      if (u.role === 'staff' && u.shopId === target.shopId) {
        usersById.delete(u.id);
        await deleteUserFromCloud(c, u.id);
      }
    }
  }

  return c.json({ ok: true });
});

app.patch('/api/superadmin/users/:id', async (c) => {
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Session expired. Please sign in again.' }, 401);
  }
  if (claims.role !== 'super_admin') {
    return c.json({ error: 'Super Admin access required.' }, 403);
  }
  await ensureCloudAuthLoaded(c);

  const userId = String(c.req.param('id') || '').trim();
  const target = usersById.get(userId);
  if (!target) {
    return c.json({ error: 'User not found.' }, 404);
  }

  const body = await readJsonBody(c);
  const nextName = typeof body.name === 'string' ? body.name.trim() : undefined;
  const nextShopName = typeof body.shopName === 'string' ? body.shopName.trim() : undefined;
  const nextShopType = typeof body.shopType === 'string' ? body.shopType.trim() : undefined;

  if (nextName !== undefined) {
    if (nextName.length < 2 || nextName.length > 80) {
      return c.json({ error: 'Name must be 2 to 80 characters.' }, 400);
    }
    target.name = nextName;
  }

  if (target.role === 'shop_admin') {
    if (nextShopName !== undefined) {
      if (nextShopName.length < 2 || nextShopName.length > 80) {
        return c.json({ error: 'Shop name must be 2 to 80 characters.' }, 400);
      }
      target.shopName = nextShopName;
    }
    if (nextShopType !== undefined) {
      if (!presetsByType.has(nextShopType)) {
        return c.json({ error: 'Selected shop category does not exist.' }, 400);
      }
      target.shopType = nextShopType;
    }

    for (const member of usersById.values()) {
      if (member.role === 'staff' && member.shopId === target.shopId) {
        member.shopName = target.shopName;
        member.shopType = target.shopType;
        member.updatedAt = Date.now();
        await persistUserToCloud(c, member);
      }
    }
  }

  target.updatedAt = Date.now();
  await persistUserToCloud(c, target);
  return c.json({ ok: true, user: toPublicUser(target) });
});

// ===========================================================================
// GLOBAL SHOP CATEGORIES & PRESETS (Public Read + Super Admin CRUD)
// ===========================================================================

app.get('/api/presets', async (c) => {
  await ensureCloudAuthLoaded(c);
  return c.json({ ok: true, presets: getOrderedPresets() });
});

app.post('/api/superadmin/presets/reset', async (c) => {
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Session expired. Please sign in again.' }, 401);
  }
  if (claims.role !== 'super_admin') {
    return c.json({ error: 'Super Admin access required.' }, 403);
  }
  await ensureCloudAuthLoaded(c);

  seedBuiltInPresets();
  for (const id of BUILTIN_PRESET_IDS) {
    const preset = presetsByType.get(id);
    if (preset) {
      await persistPresetToCloud(c, preset);
    }
  }
  return c.json({ ok: true, presets: getOrderedPresets() });
});

app.put('/api/superadmin/presets/:type', async (c) => {
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Session expired. Please sign in again.' }, 401);
  }
  if (claims.role !== 'super_admin') {
    return c.json({ error: 'Super Admin access required.' }, 403);
  }
  await ensureCloudAuthLoaded(c);

  const rawType = String(c.req.param('type') || '');
  const body = await readJsonBody(c);
  const parsed = sanitizePresetPayload(rawType, body);
  if (!parsed.ok) {
    return c.json({ error: parsed.error }, 400);
  }

  presetsByType.set(parsed.preset.type, parsed.preset);
  await persistPresetToCloud(c, parsed.preset);
  return c.json({ ok: true, preset: parsed.preset, presets: getOrderedPresets() });
});

app.delete('/api/superadmin/presets/:type', async (c) => {
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Session expired. Please sign in again.' }, 401);
  }
  if (claims.role !== 'super_admin') {
    return c.json({ error: 'Super Admin access required.' }, 403);
  }
  await ensureCloudAuthLoaded(c);

  const type = String(c.req.param('type') || '').trim().toLowerCase();
  if (!presetsByType.has(type)) {
    return c.json({ error: 'Shop category not found.' }, 404);
  }
  if (presetsByType.size <= 1) {
    return c.json({ error: 'At least one shop category must remain.' }, 400);
  }

  presetsByType.delete(type);
  await deletePresetFromCloud(c, type);
  return c.json({ ok: true, presets: getOrderedPresets() });
});

// ===========================================================================
// UPSTASH VECTOR CLOUD BACKUP & SYNC ROUTES (/api/sync/*)
// ===========================================================================

app.get('/api/sync/status', async (c) => {
  const index = getVectorIndex(c);
  const namespace = getVectorNamespace(c);
  if (!index) {
    logEvent('warn', 'upstash.sync_status_unconfigured', { namespace });
    return c.json({
      configured: false,
      namespace,
      vectorCount: 0,
      dimension: 0,
      embeddingModel: null,
      similarityFunction: null,
    });
  }

  try {
    const caps = await getIndexCaps(index, namespace, true);
    return c.json({
      configured: true,
      namespace,
      vectorCount: caps.vectorCount,
      dimension: caps.dimension,
      embeddingModel: caps.embeddingModel,
      similarityFunction: caps.similarityFunction,
    });
  } catch (err) {
    const msg = recordUpstashFailure(c, 'sync_status', err);
    return c.json(
      {
        configured: true,
        namespace,
        vectorCount: 0,
        dimension: 0,
        embeddingModel: null,
        similarityFunction: null,
        error: msg,
      },
      502
    );
  }
});

app.post('/api/sync/push', async (c) => {
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Sign in required to sync with Upstash Vector.' }, 401);
  }

  const index = getVectorIndex(c);
  if (!index) {
    return c.json({ error: 'Upstash Vector is not configured on the server.' }, 503);
  }

  const body = await readJsonBody(c);
  const isShopManager = claims.role === 'shop_admin' || claims.role === 'super_admin';
  const shopPrefix = `s:${claims.shopId}:`;

  const hasShopProfile = Boolean(body.shopProfile && typeof body.shopProfile === 'object');
  const rawItems = Array.isArray(body.items) ? body.items : [];
  const rawEntries = Array.isArray(body.entries) ? body.entries : [];
  const rawGenericRecords = Array.isArray(body.genericRecords) ? body.genericRecords : [];
  const rawDeletedIds = Array.isArray(body.deletedIds) ? body.deletedIds : [];

  const modifiesRestrictedGeneric =
    rawGenericRecords.some((rec: unknown) => {
      if (!rec || typeof rec !== 'object') return false;
      const kind = (rec as Record<string, unknown>).kind;
      return kind === 'contact' || kind === 'product_category';
    }) ||
    rawDeletedIds.some(
      (id: unknown) =>
        typeof id === 'string' &&
        !id.startsWith('tx:') &&
        !id.startsWith('gen:todo:')
    );

  const modifiesCatalog =
    hasShopProfile ||
    rawItems.length > 0 ||
    modifiesRestrictedGeneric;

  if (modifiesCatalog && !isShopManager) {
    return c.json({ error: 'Only Shop Admin can sync catalog, contacts, or delete categories.' }, 403);
  }

  if (
    rawItems.length > 300 ||
    rawEntries.length > 500 ||
    rawGenericRecords.length > 500 ||
    rawDeletedIds.length > 300
  ) {
    return c.json({ error: 'Sync batch exceeds allowed size limits.' }, 400);
  }

  const toUpsert: Array<{ id: string; text: string; metadata: Record<string, unknown> }> = [];

  if (hasShopProfile) {
    const sp = body.shopProfile as Record<string, unknown>;
    if (
      isValidString(sp.shopType, 40) &&
      isValidString(sp.shopNameTa, 120) &&
      isValidString(sp.shopNameEn, 120)
    ) {
      const safeLogoDataUrl =
        typeof sp.logoDataUrl === 'string' &&
        sp.logoDataUrl.length <= 32_000 &&
        /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(sp.logoDataUrl)
          ? sp.logoDataUrl
          : '';
      const validPresets = new Set([
        'store',
        'utensils',
        'coffee',
        'soup',
        'shopping_bag',
        'sprout',
        'cake',
        'book',
      ]);
      const safeIconPreset =
        typeof sp.iconPreset === 'string' && validPresets.has(sp.iconPreset)
          ? sp.iconPreset
          : 'store';
      const safeIconColor =
        typeof sp.iconColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(sp.iconColor.trim())
          ? sp.iconColor.trim()
          : '#0D6E52';
      const validMobileIcons = new Set([
        'default',
        'emerald',
        'amber',
        'indigo',
        'rose',
        'slate',
      ]);
      const safeMobileAppIcon =
        typeof sp.mobileAppIcon === 'string' && validMobileIcons.has(sp.mobileAppIcon)
          ? sp.mobileAppIcon
          : 'default';

      toUpsert.push({
        id: `${shopPrefix}meta:shop`,
        text: `${sp.shopNameTa} ${sp.shopNameEn} ${sp.shopType}`,
        metadata: {
          recordType: 'shop_profile',
          shopId: claims.shopId,
          shopType: sp.shopType,
          shopNameTa: sp.shopNameTa,
          shopNameEn: sp.shopNameEn,
          defaultPaymentMode: sp.defaultPaymentMode === 'upi' ? 'upi' : 'cash',
          autoSync: Boolean(sp.autoSync),
          logoDataUrl: safeLogoDataUrl,
          iconPreset: safeIconPreset,
          iconColor: safeIconColor,
          mobileAppIcon: safeMobileAppIcon,
          updatedAt: isFiniteNonNegNumber(sp.updatedAt, Number.MAX_SAFE_INTEGER)
            ? sp.updatedAt
            : Date.now(),
        },
      });
    }
  }

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    if (
      !isValidString(item.id, 64) ||
      !/^[a-zA-Z0-9_-]+$/.test(item.id) ||
      !isValidString(item.nameTa, 120) ||
      !isValidString(item.nameEn, 120) ||
      !isFiniteNonNegNumber(item.price, 100_000) ||
      !isValidString(item.category, 48)
    ) {
      continue;
    }
    toUpsert.push({
      id: `${shopPrefix}item:${item.id}`,
      text: `${item.nameTa} ${item.nameEn} ${item.category} Rs ${item.price}`,
      metadata: {
        recordType: 'menu_item',
        shopId: claims.shopId,
        id: item.id,
        nameTa: item.nameTa,
        nameEn: item.nameEn,
        price: item.price,
        category: item.category,
        active: item.active !== false,
        sortOrder: isFiniteNonNegNumber(item.sortOrder, 10_000) ? item.sortOrder : 0,
        updatedAt: isFiniteNonNegNumber(item.updatedAt, Number.MAX_SAFE_INTEGER)
          ? item.updatedAt
          : Date.now(),
      },
    });
  }

  for (const raw of rawEntries) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Record<string, unknown>;
    if (
      !isValidString(entry.id, 64) ||
      !/^[a-zA-Z0-9_-]+$/.test(entry.id) ||
      (entry.type !== 'income' && entry.type !== 'expense') ||
      !isFiniteNonNegNumber(entry.amount, 10_000_000)
    ) {
      continue;
    }
    const safeItems = Array.isArray(entry.items)
      ? entry.items.slice(0, 60).map((li: Record<string, unknown>) => ({
          itemId: isValidString(li?.itemId, 64) ? li.itemId : 'custom',
          nameTa: isValidString(li?.nameTa, 120) ? li.nameTa : '',
          nameEn: isValidString(li?.nameEn, 120) ? li.nameEn : '',
          unitPrice: isFiniteNonNegNumber(li?.unitPrice, 100_000) ? li.unitPrice : 0,
          qty: isFiniteNonNegNumber(li?.qty, 10_000) ? li.qty : 1,
        }))
      : undefined;

    const note = isValidString(entry.note, 240) ? entry.note : '';
    const catTa = isValidString(entry.categoryNameTa, 100) ? entry.categoryNameTa : '';
    const catEn = isValidString(entry.categoryNameEn, 100) ? entry.categoryNameEn : '';

    toUpsert.push({
      id: `${shopPrefix}tx:${entry.id}`,
      text: `${entry.type} ${catTa} ${catEn} ${note} Rs ${entry.amount}`,
      metadata: {
        recordType: 'ledger_entry',
        shopId: claims.shopId,
        id: entry.id,
        type: entry.type,
        source: entry.source === 'bill' || entry.source === 'quick_income' ? entry.source : 'expense',
        amount: entry.amount,
        paymentMode: entry.paymentMode === 'upi' ? 'upi' : 'cash',
        categoryId: isValidString(entry.categoryId, 64) ? entry.categoryId : 'other',
        categoryNameTa: catTa,
        categoryNameEn: catEn,
        itemsJson: safeItems ? JSON.stringify(safeItems) : '',
        note,
        timestamp: isFiniteNonNegNumber(entry.timestamp, Number.MAX_SAFE_INTEGER)
          ? entry.timestamp
          : Date.now(),
        updatedAt: isFiniteNonNegNumber(entry.updatedAt, Number.MAX_SAFE_INTEGER)
          ? entry.updatedAt
          : Date.now(),
      },
    });
  }

  const VALID_GENERIC_CONTACT_CATS = new Set([
    'supplier',
    'delivery',
    'service',
    'staff',
    'customer',
    'other',
  ]);

  for (const raw of rawGenericRecords) {
    if (!raw || typeof raw !== 'object') continue;
    const rec = raw as Record<string, unknown>;
    const kind = rec.kind as ShopGenericKind;
    if (
      kind !== 'todo' &&
      kind !== 'expense_category' &&
      kind !== 'product_category' &&
      kind !== 'contact'
    ) continue;
    if (!isValidString(rec.id, 64) || !/^[a-zA-Z0-9_-]+$/.test(rec.id)) continue;
    const payload =
      rec.data && typeof rec.data === 'object' && !Array.isArray(rec.data)
        ? (rec.data as Record<string, unknown>)
        : null;
    if (!payload) continue;

    const updatedAt = isFiniteNonNegNumber(rec.updatedAt, Number.MAX_SAFE_INTEGER)
      ? rec.updatedAt
      : Date.now();

    let safeData: Record<string, unknown> | null = null;
    let searchText = '';

    if (kind === 'expense_category' || kind === 'product_category') {
      const nameTa = isValidString(payload.nameTa, 80) ? payload.nameTa.trim() : '';
      const nameEn = isValidString(payload.nameEn, 80) ? payload.nameEn.trim() : '';
      if (!nameTa && !nameEn) continue;
      safeData = {
        id: rec.id,
        nameTa: nameTa || nameEn,
        nameEn: nameEn || nameTa,
        sortOrder: isFiniteNonNegNumber(payload.sortOrder, 10_000) ? payload.sortOrder : 0,
        updatedAt,
      };
      searchText = `${kind} ${safeData.nameTa} ${safeData.nameEn}`;
    } else if (kind === 'todo') {
      const text = isValidString(payload.text, 100) ? payload.text.trim() : '';
      if (!text) continue;
      const phase = payload.phase === 'close' ? 'close' : 'open';
      const dateKey =
        typeof payload.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.dateKey)
          ? payload.dateKey
          : undefined;
      safeData = {
        id: rec.id,
        text,
        done: Boolean(payload.done),
        phase,
        dateKey,
        createdAt: isFiniteNonNegNumber(payload.createdAt, Number.MAX_SAFE_INTEGER)
          ? payload.createdAt
          : updatedAt,
      };
      searchText = `todo ${phase} ${text}`;
    } else if (kind === 'contact') {
      const name = isValidString(payload.name, 80) ? payload.name.trim() : '';
      const phone = isValidString(payload.phone, 24) ? payload.phone.trim() : '';
      if (!name || !phone) continue;
      const altPhone = isValidString(payload.altPhone, 24) ? payload.altPhone.trim() : '';
      const rawCat = typeof payload.category === 'string' ? payload.category : 'other';
      const category = VALID_GENERIC_CONTACT_CATS.has(rawCat) ? rawCat : 'other';
      const note = isValidString(payload.note, 200) ? payload.note.trim() : '';
      safeData = {
        id: rec.id,
        name,
        phone,
        altPhone,
        category,
        note,
        pinned: Boolean(payload.pinned),
        createdAt: isFiniteNonNegNumber(payload.createdAt, Number.MAX_SAFE_INTEGER)
          ? payload.createdAt
          : updatedAt,
        updatedAt,
      };
      searchText = `contact ${category} ${name} ${phone} ${note}`;
    }

    if (!safeData) continue;

    toUpsert.push({
      id: `${shopPrefix}gen:${kind}:${rec.id}`,
      text: searchText.slice(0, 300),
      metadata: {
        recordType: 'shop_generic',
        shopId: claims.shopId,
        kind,
        id: rec.id,
        dataJson: JSON.stringify(safeData),
        updatedAt,
      },
    });
  }

  const validDeleteIds: string[] = (rawDeletedIds as unknown[])
    .filter(
      (id: unknown): id is string =>
        typeof id === 'string' &&
        id.length <= 100 &&
        (/^(tx|item):[a-zA-Z0-9_-]+$/.test(id) ||
          /^gen:(todo|expense_category|contact):[a-zA-Z0-9_-]+$/.test(id))
    )
    .map((id: string) => `${shopPrefix}${id}`);

  const namespace = getVectorNamespace(c);
  const startedAt = Date.now();
  try {
    if (toUpsert.length > 0) {
      await upsertRecordsSmart(index, namespace, toUpsert);
    }
    if (validDeleteIds.length > 0) {
      await index.delete(validDeleteIds, { namespace });
      cachedCaps = null;
    }
    logEvent('info', 'upstash.sync_push_ok', {
      namespace,
      shopId: claims.shopId,
      pushedCount: toUpsert.length,
      deletedCount: validDeleteIds.length,
      durationMs: Date.now() - startedAt,
    });
    return c.json({
      ok: true,
      pushedCount: toUpsert.length,
      deletedCount: validDeleteIds.length,
      syncedAt: Date.now(),
    });
  } catch (err) {
    const msg = recordUpstashFailure(c, 'sync_push', err, {
      shopId: claims.shopId,
      attemptedUpserts: toUpsert.length,
      attemptedDeletes: validDeleteIds.length,
    });
    return c.json({ error: msg }, 502);
  }
});

app.get('/api/sync/pull', async (c) => {
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Sign in required to restore from Upstash Vector.' }, 401);
  }

  const index = getVectorIndex(c);
  if (!index) {
    return c.json({ error: 'Upstash Vector is not configured on the server.' }, 503);
  }

  const shopPrefix = `s:${claims.shopId}:`;
  const namespace = getVectorNamespace(c);

  try {
    let shopProfile: Record<string, unknown> | null = null;
    const items: Record<string, unknown>[] = [];
    const entries: Record<string, unknown>[] = [];
    const genericRecords: Array<{
      id: string;
      kind: ShopGenericKind;
      updatedAt: number;
      data: Record<string, unknown>;
    }> = [];

    let cursor = '0';
    let pages = 0;

    while (pages < 25) {
      const page = await index.range(
        {
          cursor,
          limit: 100,
          prefix: shopPrefix,
          includeMetadata: true,
          includeVectors: false,
        },
        { namespace }
      );

      for (const vec of page.vectors || []) {
        if (vec.id.startsWith('meta:')) continue;
        const meta = (vec.metadata || {}) as Record<string, unknown>;
        if (meta.recordType === 'superadmin_auth' || meta.recordType === 'user_account') continue;

        if (vec.id === `${shopPrefix}meta:shop` || meta.recordType === 'shop_profile') {
          const pulledLogo =
            typeof meta.logoDataUrl === 'string' &&
            meta.logoDataUrl.length <= 32_000 &&
            /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(meta.logoDataUrl)
              ? meta.logoDataUrl
              : undefined;
          shopProfile = {
            shopType: meta.shopType,
            shopNameTa: meta.shopNameTa,
            shopNameEn: meta.shopNameEn,
            defaultPaymentMode: meta.defaultPaymentMode === 'upi' ? 'upi' : 'cash',
            autoSync: Boolean(meta.autoSync),
            logoDataUrl: pulledLogo,
            iconPreset: typeof meta.iconPreset === 'string' ? meta.iconPreset : undefined,
            iconColor: typeof meta.iconColor === 'string' ? meta.iconColor : undefined,
            mobileAppIcon: typeof meta.mobileAppIcon === 'string' ? meta.mobileAppIcon : undefined,
            updatedAt: Number(meta.updatedAt) || Date.now(),
          };
        } else if (vec.id.startsWith(`${shopPrefix}item:`) || meta.recordType === 'menu_item') {
          items.push({
            id: String(meta.id || vec.id.replace(`${shopPrefix}item:`, '')),
            nameTa: String(meta.nameTa || ''),
            nameEn: String(meta.nameEn || ''),
            price: Number(meta.price) || 0,
            category: String(meta.category || 'other'),
            active: meta.active !== false,
            sortOrder: Number(meta.sortOrder) || 0,
            updatedAt: Number(meta.updatedAt) || Date.now(),
          });
        } else if (vec.id.startsWith(`${shopPrefix}tx:`) || meta.recordType === 'ledger_entry') {
          let parsedItems = undefined;
          if (typeof meta.itemsJson === 'string' && meta.itemsJson.length > 0) {
            try {
              parsedItems = JSON.parse(meta.itemsJson);
            } catch {
              parsedItems = undefined;
            }
          }
          entries.push({
            id: String(meta.id || vec.id.replace(`${shopPrefix}tx:`, '')),
            type: meta.type === 'expense' ? 'expense' : 'income',
            source:
              meta.source === 'bill' || meta.source === 'quick_income' ? meta.source : 'expense',
            amount: Number(meta.amount) || 0,
            paymentMode: meta.paymentMode === 'upi' ? 'upi' : 'cash',
            categoryId: String(meta.categoryId || 'other'),
            categoryNameTa: String(meta.categoryNameTa || ''),
            categoryNameEn: String(meta.categoryNameEn || ''),
            items: parsedItems,
            note: String(meta.note || ''),
            timestamp: Number(meta.timestamp) || Date.now(),
            updatedAt: Number(meta.updatedAt) || Date.now(),
          });
        } else if (vec.id.startsWith(`${shopPrefix}gen:`) || meta.recordType === 'shop_generic') {
          const rest = vec.id.startsWith(`${shopPrefix}gen:`)
            ? vec.id.slice(`${shopPrefix}gen:`.length)
            : '';
          const colonIdx = rest.indexOf(':');
          const idKind = colonIdx > 0 ? rest.slice(0, colonIdx) : '';
          const idKey = colonIdx > 0 ? rest.slice(colonIdx + 1) : '';
          const rawKind = typeof meta.kind === 'string' ? meta.kind : idKind;
          if (
            rawKind !== 'todo' &&
            rawKind !== 'expense_category' &&
            rawKind !== 'product_category' &&
            rawKind !== 'contact'
          ) {
            continue;
          }
          let parsedData: Record<string, unknown> | null = null;
          if (typeof meta.dataJson === 'string' && meta.dataJson.length > 0) {
            try {
              const obj = JSON.parse(meta.dataJson);
              if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
                parsedData = obj as Record<string, unknown>;
              }
            } catch {
              parsedData = null;
            }
          }
          if (!parsedData) continue;
          genericRecords.push({
            id: String(meta.id || idKey),
            kind: rawKind,
            updatedAt: Number(meta.updatedAt) || Date.now(),
            data: parsedData,
          });
        }
      }

      pages += 1;
      if (!page.nextCursor || page.nextCursor === '' || page.nextCursor === '0') break;
      cursor = String(page.nextCursor);
    }

    const totalRecords =
      items.length + entries.length + genericRecords.length + (shopProfile ? 1 : 0);
    logEvent('info', 'upstash.sync_pull_ok', {
      namespace,
      shopId: claims.shopId,
      itemsCount: items.length,
      entriesCount: entries.length,
      genericRecordsCount: genericRecords.length,
      hasProfile: Boolean(shopProfile),
      totalRecords,
    });
    return c.json({
      ok: true,
      shopProfile,
      items,
      entries,
      genericRecords,
      totalRecords,
      pulledAt: Date.now(),
    });
  } catch (err) {
    const msg = recordUpstashFailure(c, 'sync_pull', err, { shopId: claims.shopId });
    return c.json({ error: msg }, 502);
  }
});

// ===========================================================================
// SUPER ADMIN UPSTASH VECTOR METRICS & ON-DEMAND RECORD INSPECTOR
// ===========================================================================

const UPSTASH_TABLE_DEFS: ReadonlyArray<{
  table: UpstashTableName;
  labelEn: string;
  labelTa: string;
  prefixPattern: string;
}> = [
  {
    table: 'user_account',
    labelEn: 'Users & Staff',
    labelTa: 'பயனர்கள் & பணியாளர்கள்',
    prefixPattern: 'meta:user:*',
  },
  {
    table: 'shop_preset',
    labelEn: 'Shop Presets',
    labelTa: 'கடை முன்-அமைப்புகள்',
    prefixPattern: 'meta:preset:*',
  },
  {
    table: 'shop_profile',
    labelEn: 'Shop Profiles',
    labelTa: 'கடை விவரங்கள்',
    prefixPattern: 's:*:meta:shop',
  },
  {
    table: 'menu_item',
    labelEn: 'Menu Products',
    labelTa: 'பொருட்கள் பட்டியல்',
    prefixPattern: 's:*:item:*',
  },
  {
    table: 'ledger_entry',
    labelEn: 'Ledger Entries',
    labelTa: 'கணக்கு & பில் பதிவுகள்',
    prefixPattern: 's:*:tx:*',
  },
  {
    table: 'shop_generic',
    labelEn: 'Shop Generic (Todos, Categories, Contacts)',
    labelTa: 'பொது பதிவுகள் (Todo, வகைகள், தொடர்புகள்)',
    prefixPattern: 's:*:gen:*',
  },
  {
    table: 'other',
    labelEn: 'Other Records',
    labelTa: 'மற்ற பதிவுகள்',
    prefixPattern: '*',
  },
];

const VALID_UPSTASH_TABLES = new Set<string>(UPSTASH_TABLE_DEFS.map((d) => d.table));

const REDACTED_META_KEYS = new Set<string>([
  'passwordHash',
  'passwordSalt',
  'otpHash',
  'otpSalt',
  'secret',
  'token',
  'privateKey',
]);

function classifyUpstashRecord(
  id: string,
  meta: Record<string, unknown>
): { table: UpstashTableName; shopId: string | null } {
  let table: UpstashTableName = 'other';
  if (id.startsWith('meta:user:') || meta.recordType === 'user_account') {
    table = 'user_account';
  } else if (id.startsWith('meta:preset:') || meta.recordType === 'shop_preset') {
    table = 'shop_preset';
  } else if (/^s:[^:]+:meta:shop$/.test(id) || meta.recordType === 'shop_profile') {
    table = 'shop_profile';
  } else if (/^s:[^:]+:item:/.test(id) || meta.recordType === 'menu_item') {
    table = 'menu_item';
  } else if (/^s:[^:]+:tx:/.test(id) || meta.recordType === 'ledger_entry') {
    table = 'ledger_entry';
  } else if (/^s:[^:]+:gen:/.test(id) || meta.recordType === 'shop_generic') {
    table = 'shop_generic';
  }

  let shopId: string | null =
    typeof meta.shopId === 'string' && meta.shopId.trim().length > 0 ? meta.shopId.trim() : null;
  if (!shopId) {
    const m = id.match(/^s:([^:]+):/);
    if (m && m[1]) shopId = m[1];
  }
  return { table, shopId };
}

function extractRecordUpdatedAt(meta: Record<string, unknown>): number | null {
  for (const key of ['updatedAt', 'timestamp', 'createdAt']) {
    const v = meta[key];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      return v;
    }
  }
  return null;
}

function sanitizeMetadataForInspection(
  table: UpstashTableName,
  meta: Record<string, unknown>
): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (REDACTED_META_KEYS.has(k)) continue;
    if (k === 'itemsJson' && typeof v === 'string' && v.length > 0) {
      try {
        safe.items = JSON.parse(v);
        continue;
      } catch {
        safe.itemsJson = v;
        continue;
      }
    }
    if (k === 'presetJson' && typeof v === 'string' && v.length > 0) {
      try {
        safe.preset = JSON.parse(v);
        continue;
      } catch {
        safe.presetJson = v;
        continue;
      }
    }
    if (k === 'dataJson' && typeof v === 'string' && v.length > 0) {
      try {
        safe.data = JSON.parse(v);
        continue;
      } catch {
        safe.dataJson = v;
        continue;
      }
    }
    safe[k] = v;
  }
  if (table === 'user_account') {
    safe.hasPassword = Boolean(meta.passwordHash);
    safe.hasActiveOtp = Boolean(meta.otpHash);
  }
  return safe;
}

function summarizeUpstashRecord(
  table: UpstashTableName,
  id: string,
  meta: Record<string, unknown>
): string {
  if (table === 'user_account') {
    const role = String(meta.role || 'user');
    const name = String(meta.name || '');
    const email = String(meta.email || '');
    const status = String(meta.status || '');
    return `${role} · ${name || email}${name && email ? ` (${email})` : ''}${status ? ` · ${status}` : ''}`;
  }
  if (table === 'shop_preset') {
    const type = String(meta.type || id.replace('meta:preset:', ''));
    if (typeof meta.presetJson === 'string') {
      try {
        const parsed = JSON.parse(meta.presetJson) as Partial<ShopPresetTemplate>;
        const label = parsed.labelEn || parsed.labelTa || type;
        const count = Array.isArray(parsed.products) ? parsed.products.length : 0;
        return `${label} (${type}) · ${count} items`;
      } catch {
        // fallback below
      }
    }
    return `Preset · ${type}`;
  }
  if (table === 'shop_profile') {
    const name = String(meta.shopNameEn || meta.shopNameTa || meta.shopId || id);
    const shopType = String(meta.shopType || '');
    const mode = String(meta.defaultPaymentMode || 'cash').toUpperCase();
    return `${name}${shopType ? ` · ${shopType}` : ''} · ${mode}`;
  }
  if (table === 'menu_item') {
    const name = String(meta.nameEn || meta.nameTa || meta.id || id);
    const price = Number(meta.price) || 0;
    const cat = String(meta.category || '');
    const activeNote = meta.active === false ? ' (inactive)' : '';
    return `${name} · ₹${price}${cat ? ` · ${cat}` : ''}${activeNote}`;
  }
  if (table === 'ledger_entry') {
    const kind = meta.type === 'expense' ? 'EXPENSE' : 'INCOME';
    const amount = Number(meta.amount) || 0;
    const mode = String(meta.paymentMode || 'cash').toUpperCase();
    const cat = String(meta.categoryNameEn || meta.categoryNameTa || meta.source || '');
    const note = typeof meta.note === 'string' && meta.note.trim() ? ` — ${meta.note.trim()}` : '';
    return `${kind} · ₹${amount} · ${mode}${cat ? ` · ${cat}` : ''}${note}`.slice(0, 140);
  }
  if (table === 'shop_generic') {
    const kind = String(meta.kind || 'generic');
    let parsed: Record<string, unknown> = {};
    if (typeof meta.dataJson === 'string' && meta.dataJson.length > 0) {
      try {
        parsed = JSON.parse(meta.dataJson) as Record<string, unknown>;
      } catch {
        parsed = {};
      }
    }
    if (kind === 'expense_category') {
      const label = String(parsed.nameEn || parsed.nameTa || meta.id || id);
      return `[expense_category] ${label}`.slice(0, 140);
    }
    if (kind === 'todo') {
      const phase = parsed.phase === 'close' ? 'close' : 'open';
      const text = String(parsed.text || meta.id || id);
      return `[todo · ${phase}] ${text}`.slice(0, 140);
    }
    if (kind === 'contact') {
      const name = String(parsed.name || meta.id || id);
      const phone = String(parsed.phone || '');
      const cat = String(parsed.category || '');
      return `[contact${cat ? ` · ${cat}` : ''}] ${name}${phone ? ` · ${phone}` : ''}`.slice(0, 140);
    }
    return `[${kind}] ${id}`;
  }
  const rtype = typeof meta.recordType === 'string' ? meta.recordType : 'unknown';
  return `${rtype} · ${id}`;
}

function buildShopNameLookup(): Map<string, string> {
  const map = new Map<string, string>();
  for (const u of usersById.values()) {
    if (u.shopId && u.shopName && !map.has(u.shopId)) {
      map.set(u.shopId, u.shopName);
    }
  }
  return map;
}

function sanitizeNamespaceParam(raw: string | undefined, fallback: string): string {
  if (raw === undefined) return fallback;
  const trimmed = raw.trim();
  // Allow explicit empty string (Upstash default namespace "") or safe identifier characters
  if (trimmed === '') return '';
  if (/^[a-zA-Z0-9._:-]{1,80}$/.test(trimmed)) return trimmed;
  return fallback;
}

async function loadExistingShopIdsInNamespace(
  index: Index<Record<string, unknown>>,
  namespace: string,
  activeNamespace: string
): Promise<Set<string>> {
  const existing = new Set<string>();
  if (namespace === activeNamespace) {
    for (const u of usersById.values()) {
      if (u.shopId && u.shopId.trim()) {
        existing.add(u.shopId.trim());
      }
    }
  }
  let cursor = '0';
  let pages = 0;
  while (pages < 10) {
    const page = await index.range(
      {
        cursor,
        limit: 100,
        prefix: 'meta:user:',
        includeMetadata: true,
        includeVectors: false,
      },
      { namespace }
    );
    for (const vec of page.vectors || []) {
      const m = (vec.metadata || {}) as Record<string, unknown>;
      if (typeof m.shopId === 'string' && m.shopId.trim()) {
        existing.add(m.shopId.trim());
      }
    }
    pages += 1;
    if (!page.nextCursor || page.nextCursor === '' || page.nextCursor === '0') break;
    cursor = String(page.nextCursor);
  }
  return existing;
}

function isOrphanRecord(
  id: string,
  table: UpstashTableName,
  shopId: string | null,
  existingShopIds: Set<string>
): boolean {
  if (table === 'user_account' || table === 'shop_preset') return false;
  if (
    table === 'shop_profile' ||
    table === 'menu_item' ||
    table === 'ledger_entry' ||
    table === 'shop_generic'
  ) {
    return !shopId || !existingShopIds.has(shopId);
  }
  if (shopId) return !existingShopIds.has(shopId);
  if (id.startsWith('s:')) return true;
  return false;
}

app.get('/api/superadmin/upstash/metrics', async (c) => {
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Session expired. Please sign in again.' }, 401);
  }
  if (claims.role !== 'super_admin') {
    return c.json({ error: 'Super Admin access required.' }, 403);
  }
  await ensureCloudAuthLoaded(c);

  const activeNamespace = getVectorNamespace(c);
  const selectedNamespace = sanitizeNamespaceParam(c.req.query('namespace'), activeNamespace);
  const index = getVectorIndex(c);

  if (!index) {
    return c.json({
      ok: true,
      configured: false,
      host: null,
      activeNamespace,
      selectedNamespace,
      totalVectorCount: 0,
      namespaceVectorCount: 0,
      pendingVectorCount: 0,
      indexSizeBytes: null,
      dimension: 0,
      embeddingModel: null,
      similarityFunction: null,
      namespaces: [],
      tables: UPSTASH_TABLE_DEFS.filter((d) => d.table !== 'other').map((d) => ({
        ...d,
        count: 0,
        latestUpdatedAt: null,
      })),
      shopsBreakdown: [],
      orphans: {
        totalCount: 0,
        ledgerEntryCount: 0,
        menuItemCount: 0,
        shopProfileCount: 0,
        shopGenericCount: 0,
        otherCount: 0,
        orphanShopIds: [],
      },
      scannedCount: 0,
      truncated: false,
      fetchedAt: Date.now(),
    });
  }

  const startedAt = Date.now();
  try {
    const [info, existingShopIds] = await Promise.all([
      index.info(),
      loadExistingShopIdsInNamespace(index, selectedNamespace, activeNamespace),
    ]);
    const rawInfo = info as unknown as {
      dimension?: number;
      vectorCount?: number;
      pendingVectorCount?: number;
      indexSize?: number;
      similarityFunction?: string;
      denseIndex?: { dimension?: number; embeddingModel?: string; similarityFunction?: string };
      namespaces?: Record<string, { vectorCount?: number; pendingVectorCount?: number }>;
    };

    const dimension = rawInfo.dimension || rawInfo.denseIndex?.dimension || 0;
    const embeddingModel = rawInfo.denseIndex?.embeddingModel || null;
    const similarityFunction =
      rawInfo.similarityFunction || rawInfo.denseIndex?.similarityFunction || null;
    const totalVectorCount = Number(rawInfo.vectorCount) || 0;
    const pendingVectorCount = Number(rawInfo.pendingVectorCount) || 0;
    const indexSizeBytes =
      typeof rawInfo.indexSize === 'number' && Number.isFinite(rawInfo.indexSize)
        ? rawInfo.indexSize
        : null;

    const namespacesMap = rawInfo.namespaces || {};
    const namespaces = Object.entries(namespacesMap)
      .map(([name, stats]) => ({
        name,
        vectorCount: Number(stats?.vectorCount) || 0,
        pendingVectorCount: Number(stats?.pendingVectorCount) || 0,
      }))
      .sort((a, b) => b.vectorCount - a.vectorCount || a.name.localeCompare(b.name));

    if (!namespaces.some((n) => n.name === activeNamespace)) {
      namespaces.unshift({ name: activeNamespace, vectorCount: 0, pendingVectorCount: 0 });
    }

    const nsEntry = namespacesMap[selectedNamespace];
    const namespaceVectorCount =
      nsEntry && typeof nsEntry.vectorCount === 'number'
        ? nsEntry.vectorCount
        : selectedNamespace === ''
          ? totalVectorCount
          : 0;

    // Scan selected namespace to compute exact per-table, per-shop & orphan counts
    const tableStats = new Map<
      UpstashTableName,
      { count: number; latestUpdatedAt: number | null }
    >();
    for (const def of UPSTASH_TABLE_DEFS) {
      tableStats.set(def.table, { count: 0, latestUpdatedAt: null });
    }

    const shopNames = buildShopNameLookup();
    const shopsMap = new Map<
      string,
      {
        shopId: string;
        shopName: string;
        isOrphan: boolean;
        profileCount: number;
        menuItemCount: number;
        ledgerEntryCount: number;
        genericCount: number;
        otherCount: number;
        totalRecords: number;
        latestUpdatedAt: number | null;
      }
    >();

    const orphanShopIdSet = new Set<string>();
    const orphans = {
      totalCount: 0,
      ledgerEntryCount: 0,
      menuItemCount: 0,
      shopProfileCount: 0,
      shopGenericCount: 0,
      otherCount: 0,
    };

    let cursor = '0';
    let pages = 0;
    let scannedCount = 0;
    let truncated = false;
    const MAX_SCAN_PAGES = 40;

    while (pages < MAX_SCAN_PAGES) {
      const page = await index.range(
        {
          cursor,
          limit: 100,
          includeMetadata: true,
          includeVectors: false,
        },
        { namespace: selectedNamespace }
      );

      const vectors = page.vectors || [];
      for (const vec of vectors) {
        scannedCount += 1;
        const vecId = String(vec.id);
        const meta = (vec.metadata || {}) as Record<string, unknown>;
        const { table, shopId } = classifyUpstashRecord(vecId, meta);
        const updatedAt = extractRecordUpdatedAt(meta);
        const orphan = isOrphanRecord(vecId, table, shopId, existingShopIds);

        const ts = tableStats.get(table)!;
        ts.count += 1;
        if (updatedAt && (!ts.latestUpdatedAt || updatedAt > ts.latestUpdatedAt)) {
          ts.latestUpdatedAt = updatedAt;
        }

        if (orphan) {
          orphans.totalCount += 1;
          if (table === 'ledger_entry') orphans.ledgerEntryCount += 1;
          else if (table === 'menu_item') orphans.menuItemCount += 1;
          else if (table === 'shop_profile') orphans.shopProfileCount += 1;
          else if (table === 'shop_generic') orphans.shopGenericCount += 1;
          else orphans.otherCount += 1;
          if (shopId) orphanShopIdSet.add(shopId);
        }

        if (shopId && table !== 'user_account' && table !== 'shop_preset') {
          let shopRow = shopsMap.get(shopId);
          if (!shopRow) {
            shopRow = {
              shopId,
              shopName: shopNames.get(shopId) || shopId,
              isOrphan: !existingShopIds.has(shopId),
              profileCount: 0,
              menuItemCount: 0,
              ledgerEntryCount: 0,
              genericCount: 0,
              otherCount: 0,
              totalRecords: 0,
              latestUpdatedAt: null,
            };
            shopsMap.set(shopId, shopRow);
          }
          if (table === 'shop_profile') {
            shopRow.profileCount += 1;
            const pName = String(meta.shopNameEn || meta.shopNameTa || '').trim();
            if (pName) shopRow.shopName = pName;
          } else if (table === 'menu_item') {
            shopRow.menuItemCount += 1;
          } else if (table === 'ledger_entry') {
            shopRow.ledgerEntryCount += 1;
          } else if (table === 'shop_generic') {
            shopRow.genericCount += 1;
          } else {
            shopRow.otherCount += 1;
          }
          shopRow.totalRecords += 1;
          if (updatedAt && (!shopRow.latestUpdatedAt || updatedAt > shopRow.latestUpdatedAt)) {
            shopRow.latestUpdatedAt = updatedAt;
          }
        }
      }

      pages += 1;
      if (!page.nextCursor || page.nextCursor === '' || page.nextCursor === '0') {
        break;
      }
      cursor = String(page.nextCursor);
      if (pages >= MAX_SCAN_PAGES) {
        truncated = true;
      }
    }

    const tables = UPSTASH_TABLE_DEFS.filter(
      (def) => def.table !== 'other' || (tableStats.get('other')?.count || 0) > 0
    ).map((def) => {
      const st = tableStats.get(def.table)!;
      return {
        table: def.table,
        labelEn: def.labelEn,
        labelTa: def.labelTa,
        prefixPattern: def.prefixPattern,
        count: st.count,
        latestUpdatedAt: st.latestUpdatedAt,
      };
    });

    const shopsBreakdown = Array.from(shopsMap.values()).sort(
      (a, b) =>
        Number(b.isOrphan) - Number(a.isOrphan) ||
        b.totalRecords - a.totalRecords ||
        a.shopName.localeCompare(b.shopName)
    );

    logEvent('info', 'superadmin.upstash_metrics_ok', {
      selectedNamespace,
      totalVectorCount,
      namespaceVectorCount,
      scannedCount,
      truncated,
      shopsCount: shopsBreakdown.length,
      orphanTotal: orphans.totalCount,
      orphanLedgerCount: orphans.ledgerEntryCount,
      durationMs: Date.now() - startedAt,
    });

    return c.json({
      ok: true,
      configured: true,
      host: getUpstashHost(c),
      activeNamespace,
      selectedNamespace,
      totalVectorCount,
      namespaceVectorCount,
      pendingVectorCount,
      indexSizeBytes,
      dimension,
      embeddingModel,
      similarityFunction,
      namespaces,
      tables,
      shopsBreakdown,
      orphans: {
        ...orphans,
        orphanShopIds: Array.from(orphanShopIdSet).sort(),
      },
      scannedCount,
      truncated,
      fetchedAt: Date.now(),
    });
  } catch (err) {
    const msg = recordUpstashFailure(c, 'superadmin_metrics', err, { selectedNamespace });
    return c.json({ error: msg }, 502);
  }
});

app.get('/api/superadmin/upstash/records', async (c) => {
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Session expired. Please sign in again.' }, 401);
  }
  if (claims.role !== 'super_admin') {
    return c.json({ error: 'Super Admin access required.' }, 403);
  }
  await ensureCloudAuthLoaded(c);

  const activeNamespace = getVectorNamespace(c);
  const namespace = sanitizeNamespaceParam(c.req.query('namespace'), activeNamespace);
  const rawTable = (c.req.query('table') || 'all').trim();
  const table: UpstashTableName | 'all' =
    rawTable === 'all' || VALID_UPSTASH_TABLES.has(rawTable)
      ? (rawTable as UpstashTableName | 'all')
      : 'all';

  const rawShopId = (c.req.query('shopId') || '').trim();
  const shopId = rawShopId && /^[a-zA-Z0-9_-]{1,80}$/.test(rawShopId) ? rawShopId : null;
  const orphanOnly = c.req.query('orphanOnly') === 'true';
  const q = (c.req.query('q') || '').trim().slice(0, 80);
  const qLower = q.toLowerCase();

  const rawLimit = Number(c.req.query('limit') || 25);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.round(rawLimit))) : 25;

  const rawCursor = (c.req.query('cursor') || '0').trim();
  let cursor = rawCursor.length > 0 && rawCursor.length <= 200 ? rawCursor : '0';

  const index = getVectorIndex(c);
  if (!index) {
    return c.json({
      ok: true,
      configured: false,
      namespace,
      table,
      shopId,
      orphanOnly,
      q,
      records: [],
      nextCursor: null,
      hasMore: false,
      scannedCount: 0,
      fetchedAt: Date.now(),
    });
  }

  // Pick the narrowest Upstash key prefix possible to minimize scanned vectors
  let prefix = '';
  if (shopId) {
    if (table === 'user_account') {
      prefix = 'meta:user:';
    } else if (table === 'shop_preset') {
      prefix = 'meta:preset:';
    } else if (table === 'shop_profile') {
      prefix = `s:${shopId}:meta:shop`;
    } else if (table === 'menu_item') {
      prefix = `s:${shopId}:item:`;
    } else if (table === 'ledger_entry') {
      prefix = `s:${shopId}:tx:`;
    } else if (table === 'shop_generic') {
      prefix = `s:${shopId}:gen:`;
    } else {
      prefix = `s:${shopId}:`;
    }
  } else {
    if (table === 'user_account') {
      prefix = 'meta:user:';
    } else if (table === 'shop_preset') {
      prefix = 'meta:preset:';
    } else if (
      table === 'shop_profile' ||
      table === 'menu_item' ||
      table === 'ledger_entry' ||
      table === 'shop_generic'
    ) {
      prefix = 's:';
    }
  }

  const shopNames = buildShopNameLookup();
  const records: Array<{
    id: string;
    table: UpstashTableName;
    shopId: string | null;
    shopName: string | null;
    isOrphan: boolean;
    summary: string;
    updatedAt: number | null;
    metadata: Record<string, unknown>;
  }> = [];

  const startedAt = Date.now();
  try {
    const existingShopIds = await loadExistingShopIdsInNamespace(index, namespace, activeNamespace);
    let pages = 0;
    let scannedCount = 0;
    let nextCursor: string | null = null;
    let hasMore = false;
    const MAX_PAGES = 15;
    const needsFilter =
      orphanOnly ||
      Boolean(qLower) ||
      (table !== 'all' &&
        !(table === 'user_account' && prefix === 'meta:user:') &&
        !(table === 'shop_preset' && prefix === 'meta:preset:') &&
        !(
          shopId &&
          (table === 'shop_profile' ||
            table === 'menu_item' ||
            table === 'ledger_entry' ||
            table === 'shop_generic')
        ));

    // When no client-side filtering is needed, ask Upstash directly for `limit` so cursor aligns cleanly
    const pageLimit = needsFilter ? 100 : limit;

    while (pages < MAX_PAGES && records.length < limit) {
      const page = await index.range(
        {
          cursor,
          limit: pageLimit,
          prefix: prefix || undefined,
          includeMetadata: true,
          includeVectors: false,
        },
        { namespace }
      );

      const vectors = page.vectors || [];
      for (const vec of vectors) {
        scannedCount += 1;
        const id = String(vec.id);
        const rawMeta = (vec.metadata || {}) as Record<string, unknown>;
        const classified = classifyUpstashRecord(id, rawMeta);
        const orphan = isOrphanRecord(id, classified.table, classified.shopId, existingShopIds);

        if (orphanOnly && !orphan) continue;
        if (table !== 'all' && classified.table !== table) continue;
        if (shopId && classified.shopId !== shopId) continue;

        const safeMeta = sanitizeMetadataForInspection(classified.table, rawMeta);
        const summary = summarizeUpstashRecord(classified.table, id, rawMeta);
        const shopName =
          (classified.shopId && shopNames.get(classified.shopId)) ||
          (typeof rawMeta.shopName === 'string' && rawMeta.shopName) ||
          (typeof rawMeta.shopNameEn === 'string' && rawMeta.shopNameEn) ||
          (typeof rawMeta.shopNameTa === 'string' && rawMeta.shopNameTa) ||
          null;

        if (qLower) {
          const haystack = `${id} ${summary} ${shopName || ''} ${JSON.stringify(safeMeta)}`.toLowerCase();
          if (!haystack.includes(qLower)) continue;
        }

        records.push({
          id,
          table: classified.table,
          shopId: classified.shopId,
          shopName,
          isOrphan: orphan,
          summary,
          updatedAt: extractRecordUpdatedAt(rawMeta),
          metadata: safeMeta,
        });

        if (records.length >= limit) break;
      }

      pages += 1;
      const rawNext = page.nextCursor ? String(page.nextCursor) : '';
      if (!rawNext || rawNext === '0') {
        nextCursor = null;
        hasMore = false;
        break;
      }
      cursor = rawNext;
      nextCursor = rawNext;
      hasMore = true;

      if (!needsFilter) {
        // Exact single-page fetch aligned with Upstash cursor
        break;
      }
    }

    logEvent('info', 'superadmin.upstash_records_ok', {
      namespace,
      table,
      shopId,
      orphanOnly,
      qLen: q.length,
      returned: records.length,
      scannedCount,
      hasMore,
      durationMs: Date.now() - startedAt,
    });

    return c.json({
      ok: true,
      configured: true,
      namespace,
      table,
      shopId,
      orphanOnly,
      q,
      records,
      nextCursor,
      hasMore,
      scannedCount,
      fetchedAt: Date.now(),
    });
  } catch (err) {
    const msg = recordUpstashFailure(c, 'superadmin_records', err, { namespace, table, shopId });
    return c.json({ error: msg }, 502);
  }
});

app.post('/api/superadmin/upstash/orphans/delete', async (c) => {
  const claims = await verifySessionToken(c, extractBearerToken(c));
  if (!claims) {
    return c.json({ error: 'Session expired. Please sign in again.' }, 401);
  }
  if (claims.role !== 'super_admin') {
    return c.json({ error: 'Super Admin access required.' }, 403);
  }
  await ensureCloudAuthLoaded(c);

  const index = getVectorIndex(c);
  if (!index) {
    return c.json({ error: 'Upstash Vector is not configured on the server.' }, 503);
  }

  const body = await readJsonBody(c);
  const activeNamespace = getVectorNamespace(c);
  const namespace = sanitizeNamespaceParam(
    typeof body.namespace === 'string' ? body.namespace : undefined,
    activeNamespace
  );
  const scope: 'ledger_only' | 'all_orphans' =
    body.scope === 'ledger_only' ? 'ledger_only' : 'all_orphans';
  const rawShopId = typeof body.shopId === 'string' ? body.shopId.trim() : '';
  const targetShopId =
    rawShopId && /^[a-zA-Z0-9_-]{1,80}$/.test(rawShopId) ? rawShopId : null;

  const startedAt = Date.now();
  try {
    const existingShopIds = await loadExistingShopIdsInNamespace(index, namespace, activeNamespace);

    if (targetShopId && existingShopIds.has(targetShopId)) {
      return c.json(
        { error: 'This shop still has active accounts and cannot be deleted as orphan data.' },
        400
      );
    }

    const prefix = targetShopId
      ? scope === 'ledger_only'
        ? `s:${targetShopId}:tx:`
        : `s:${targetShopId}:`
      : undefined;

    const idsToDelete: string[] = [];
    const deletedByTable = {
      ledger_entry: 0,
      menu_item: 0,
      shop_profile: 0,
      shop_generic: 0,
      other: 0,
    };

    let cursor = '0';
    let pages = 0;
    let truncated = false;
    const MAX_SCAN_PAGES = 40;

    while (pages < MAX_SCAN_PAGES) {
      const page = await index.range(
        {
          cursor,
          limit: 100,
          prefix,
          includeMetadata: true,
          includeVectors: false,
        },
        { namespace }
      );

      for (const vec of page.vectors || []) {
        const id = String(vec.id);
        const meta = (vec.metadata || {}) as Record<string, unknown>;
        const { table, shopId } = classifyUpstashRecord(id, meta);

        if (!isOrphanRecord(id, table, shopId, existingShopIds)) continue;
        if (targetShopId && shopId !== targetShopId) continue;
        if (scope === 'ledger_only' && table !== 'ledger_entry') continue;

        idsToDelete.push(id);
        if (table === 'ledger_entry') deletedByTable.ledger_entry += 1;
        else if (table === 'menu_item') deletedByTable.menu_item += 1;
        else if (table === 'shop_profile') deletedByTable.shop_profile += 1;
        else if (table === 'shop_generic') deletedByTable.shop_generic += 1;
        else deletedByTable.other += 1;
      }

      pages += 1;
      if (!page.nextCursor || page.nextCursor === '' || page.nextCursor === '0') {
        break;
      }
      cursor = String(page.nextCursor);
      if (pages >= MAX_SCAN_PAGES) {
        truncated = true;
      }
    }

    const DELETE_BATCH = 100;
    for (let i = 0; i < idsToDelete.length; i += DELETE_BATCH) {
      const batch = idsToDelete.slice(i, i + DELETE_BATCH);
      await index.delete(batch, { namespace });
    }
    if (idsToDelete.length > 0) {
      cachedCaps = null;
    }

    logEvent('info', 'superadmin.upstash_orphans_deleted', {
      namespace,
      scope,
      shopId: targetShopId,
      deletedCount: idsToDelete.length,
      deletedByTable,
      truncated,
      durationMs: Date.now() - startedAt,
    });

    return c.json({
      ok: true,
      namespace,
      scope,
      shopId: targetShopId,
      deletedCount: idsToDelete.length,
      deletedByTable,
      truncated,
    });
  } catch (err) {
    const msg = recordUpstashFailure(c, 'superadmin_delete_orphans', err, {
      namespace,
      scope,
      shopId: targetShopId,
    });
    return c.json({ error: msg }, 502);
  }
});

interface ApkManifestInfo {
  available: boolean;
  filename?: string;
  version?: string;
  sizeBytes?: number;
  updatedAt?: number;
  downloadUrl?: string;
}

function extractApkVersion(filename?: string): string | undefined {
  if (!filename) return undefined;
  const match = filename.match(/v?(\d+\.\d+(?:\.\d+)?)/i);
  return match ? match[1] : undefined;
}

async function resolveApkFromDisk(): Promise<{
  filePath: string;
  filename: string;
  sizeBytes: number;
  updatedAt: number;
} | null> {
  try {
    const proc = (globalThis as { process?: { cwd?: () => string; versions?: { node?: string } } })
      .process;
    if (!proc?.versions?.node || typeof proc.cwd !== 'function') return null;

    const fsMod = await import('node:fs');
    const pathMod = await import('node:path');
    const apkDir = pathMod.resolve(proc.cwd(), 'backend/resources/apk');
    if (!fsMod.existsSync(apkDir)) return null;

    const entries = fsMod.readdirSync(apkDir, { withFileTypes: true });
    let latest: {
      filePath: string;
      filename: string;
      sizeBytes: number;
      updatedAt: number;
    } | null = null;

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.apk')) continue;
      const fullPath = pathMod.join(apkDir, entry.name);
      const stat = fsMod.statSync(fullPath);
      if (!stat.isFile() || stat.size <= 0) continue;
      if (!latest || stat.mtimeMs > latest.updatedAt) {
        latest = {
          filePath: fullPath,
          filename: entry.name,
          sizeBytes: stat.size,
          updatedAt: Math.round(stat.mtimeMs),
        };
      }
    }
    return latest;
  } catch {
    return null;
  }
}

async function resolveApkManifest(c: AppContext): Promise<ApkManifestInfo> {
  const diskApk = await resolveApkFromDisk();
  if (diskApk) {
    return {
      available: true,
      filename: diskApk.filename,
      version: extractApkVersion(diskApk.filename),
      sizeBytes: diskApk.sizeBytes,
      updatedAt: diskApk.updatedAt,
      downloadUrl: '/api/apk/download',
    };
  }

  try {
    const assets = c.env?.ASSETS;
    if (assets && typeof assets.fetch === 'function') {
      const manifestUrl = new URL('/apk/manifest.json', c.req.url);
      const res = await assets.fetch(new Request(manifestUrl.toString()));
      if (res.ok) {
        const data = (await res.json()) as ApkManifestInfo;
        if (data && data.available && data.filename) {
          return {
            available: true,
            filename: data.filename,
            version: data.version || extractApkVersion(data.filename),
            sizeBytes: data.sizeBytes,
            updatedAt: data.updatedAt,
            downloadUrl: '/api/apk/download',
          };
        }
      }
    }
  } catch {
    // ignore asset manifest lookup failures
  }

  return { available: false };
}

app.get('/api/apk/info', async (c) => {
  const manifest = await resolveApkManifest(c);
  c.header('Cache-Control', 'no-store');
  return c.json(manifest);
});

app.get('/api/apk/download', async (c) => {
  const diskApk = await resolveApkFromDisk();
  if (diskApk) {
    try {
      const fsMod = await import('node:fs');
      const buf = fsMod.readFileSync(diskApk.filePath);
      const safeName = diskApk.filename.replace(/["\\\r\n]/g, '_');
      return new Response(buf, {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.android.package-archive',
          'Content-Disposition': `attachment; filename="${safeName}"`,
          'Content-Length': String(buf.byteLength),
          'Cache-Control': 'no-store',
        },
      });
    } catch {
      return c.json({ error: 'Failed to read APK file.' }, 500);
    }
  }

  const assets = c.env?.ASSETS;
  if (assets && typeof assets.fetch === 'function') {
    const manifest = await resolveApkManifest(c);
    if (manifest.available && manifest.filename) {
      const assetUrl = new URL(`/apk/${encodeURIComponent(manifest.filename)}`, c.req.url);
      const assetRes = await assets.fetch(new Request(assetUrl.toString()));
      if (assetRes.ok && assetRes.body) {
        const safeName = manifest.filename.replace(/["\\\r\n]/g, '_');
        const headers = new Headers(assetRes.headers);
        headers.set('Content-Type', 'application/vnd.android.package-archive');
        headers.set('Content-Disposition', `attachment; filename="${safeName}"`);
        headers.set('Cache-Control', 'no-store');
        return new Response(assetRes.body, { status: 200, headers });
      }
    }
  }

  return c.json({ error: 'No APK file found in backend/resources/apk/.' }, 404);
});

app.notFound((c) => c.json({ error: 'API route not found.' }, 404));
