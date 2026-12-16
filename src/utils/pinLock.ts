import { isAndroidNativeApp, isNativeCapacitorApp } from './api';

const PIN_KEY_PREFIX = 'kadai_kanakku_pin_v1_';
const PIN_SKIP_PREFIX = 'kadai_kanakku_pin_skip_v1_';
const PBKDF2_ITERATIONS = 100_000;

interface StoredPinRecord {
  salt: string;
  hash: string;
  algo: 'pbkdf2' | 'sha256';
  updatedAt: number;
}

const encoder = new TextEncoder();

function safeUserKey(userId: string): string {
  return (userId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function constantTimeStringEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePinHash(
  pin: string,
  salt: string,
  algo: 'pbkdf2' | 'sha256'
): Promise<string> {
  if (algo === 'pbkdf2' && typeof crypto !== 'undefined' && crypto.subtle) {
    const baseKey = await crypto.subtle.importKey(
      'raw',
      encoder.encode(pin),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: encoder.encode(`kk-pin-v1:${salt}`),
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256',
      },
      baseKey,
      256
    );
    return bytesToHex(new Uint8Array(bits));
  }

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest(
      'SHA-256',
      encoder.encode(`kk-pin-v1:${salt}:${pin}`)
    );
    return bytesToHex(new Uint8Array(digest));
  }

  // Fallback for non-secure HTTP contexts lacking Web Crypto subtle
  let h1 = 0x811c9dc5;
  const input = `kk-pin-v1:${salt}:${pin}`;
  for (let i = 0; i < input.length; i++) {
    h1 ^= input.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0');
}

export function isPhoneDevice(): boolean {
  if (isNativeCapacitorApp()) return true;
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

export function isPinOptionEnabled(): boolean {
  return isAndroidNativeApp();
}

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function hasPinForUser(userId: string): boolean {
  try {
    const raw = localStorage.getItem(`${PIN_KEY_PREFIX}${safeUserKey(userId)}`);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<StoredPinRecord>;
    return Boolean(parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string');
  } catch {
    return false;
  }
}

export function isPinSkippedForUser(userId: string): boolean {
  try {
    return localStorage.getItem(`${PIN_SKIP_PREFIX}${safeUserKey(userId)}`) === '1';
  } catch {
    return false;
  }
}

export function setPinSkippedForUser(userId: string, skipped: boolean): void {
  try {
    const key = `${PIN_SKIP_PREFIX}${safeUserKey(userId)}`;
    if (skipped) {
      localStorage.setItem(key, '1');
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

export async function savePinForUser(userId: string, pin: string): Promise<void> {
  if (!isValidPin(pin)) {
    throw new Error('PIN must be 4 digits.');
  }
  const salt = randomHex(16);
  const algo: 'pbkdf2' | 'sha256' =
    typeof crypto !== 'undefined' && Boolean(crypto.subtle) ? 'pbkdf2' : 'sha256';
  const hash = await derivePinHash(pin, salt, algo);
  const record: StoredPinRecord = {
    salt,
    hash,
    algo,
    updatedAt: Date.now(),
  };
  localStorage.setItem(`${PIN_KEY_PREFIX}${safeUserKey(userId)}`, JSON.stringify(record));
  setPinSkippedForUser(userId, false);
}

export async function verifyPinForUser(userId: string, pin: string): Promise<boolean> {
  if (!isValidPin(pin)) return false;
  try {
    const raw = localStorage.getItem(`${PIN_KEY_PREFIX}${safeUserKey(userId)}`);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<StoredPinRecord>;
    if (!parsed || typeof parsed.salt !== 'string' || typeof parsed.hash !== 'string') {
      return false;
    }
    const algo = parsed.algo === 'sha256' ? 'sha256' : 'pbkdf2';
    const actual = await derivePinHash(pin, parsed.salt, algo);
    return constantTimeStringEqual(actual, parsed.hash);
  } catch {
    return false;
  }
}

export function clearPinForUser(userId: string): void {
  try {
    localStorage.removeItem(`${PIN_KEY_PREFIX}${safeUserKey(userId)}`);
    localStorage.removeItem(`${PIN_SKIP_PREFIX}${safeUserKey(userId)}`);
  } catch {
    // ignore storage errors
  }
}
