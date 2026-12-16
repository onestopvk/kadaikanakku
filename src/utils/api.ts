const CONFIGURED_API_BASE = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  ''
).replace(/\/$/, '');

export function isNativeCapacitorApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (
    window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
    }
  ).Capacitor;
  try {
    return Boolean(cap?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export function isAndroidNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (
    window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
    }
  ).Capacitor;
  try {
    if (cap?.getPlatform?.() === 'android') return true;
    return Boolean(
      cap?.isNativePlatform?.() &&
        typeof navigator !== 'undefined' &&
        /Android/i.test(navigator.userAgent)
    );
  } catch {
    return false;
  }
}

export function getApiBase(): string {
  return isAndroidNativeApp() ? CONFIGURED_API_BASE : '';
}

export const API_BASE = getApiBase();

export function apiUrl(path: string): string {
  const base = getApiBase();
  return base ? `${base}${path}` : path;
}

export class ApiError extends Error {
  status?: number;
  isNetworkError: boolean;
  isUpstashError: boolean;

  constructor(
    message: string,
    opts: { status?: number; isNetworkError?: boolean; isUpstashError?: boolean } = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = opts.status;
    this.isNetworkError = Boolean(opts.isNetworkError);
    this.isUpstashError = Boolean(opts.isUpstashError);
  }
}

// ===========================================================================
// STRUCTURED UI DEBUG LOGGER & GLOBAL UPSTASH ERROR SNACKBAR BUS
// ===========================================================================

export function uiLog(
  level: 'info' | 'warn' | 'error',
  scope: string,
  message: string,
  meta?: Record<string, unknown>
): void {
  const prefix = `[kadai-kanakku:${scope}] ${message}`;
  if (level === 'error') {
    if (meta) console.error(prefix, meta);
    else console.error(prefix);
  } else if (level === 'warn') {
    if (meta) console.warn(prefix, meta);
    else console.warn(prefix);
  } else {
    if (meta) console.info(prefix, meta);
    else console.info(prefix);
  }
}

export interface UpstashErrorEvent {
  message: string;
  operation?: string;
  status?: number;
}

type UpstashErrorListener = (event: UpstashErrorEvent) => void;
const upstashListeners = new Set<UpstashErrorListener>();
let lastUpstashToastKey = '';
let lastUpstashToastAt = 0;

export function subscribeUpstashErrors(listener: UpstashErrorListener): () => void {
  upstashListeners.add(listener);
  return () => {
    upstashListeners.delete(listener);
  };
}

type SessionExpiredListener = (message: string) => void;
const sessionExpiredListeners = new Set<SessionExpiredListener>();

export function subscribeSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

function emitSessionExpired(message: string): void {
  for (const listener of sessionExpiredListeners) {
    try {
      listener(message);
    } catch {
      // ignore listener error
    }
  }
}

export function emitUpstashError(message: string, detail?: { operation?: string; status?: number }): void {
  const cleanMsg = message.trim() || 'Upstash cloud sync error';
  const now = Date.now();
  const dedupeKey = `${detail?.operation || ''}:${cleanMsg}`;
  // Avoid flooding identical snackbars within 2.5 seconds
  if (dedupeKey === lastUpstashToastKey && now - lastUpstashToastAt < 2500) {
    return;
  }
  lastUpstashToastKey = dedupeKey;
  lastUpstashToastAt = now;

  uiLog('error', 'upstash', cleanMsg, detail);
  const event: UpstashErrorEvent = {
    message: cleanMsg,
    operation: detail?.operation,
    status: detail?.status,
  };
  for (const listener of upstashListeners) {
    try {
      listener(event);
    } catch {
      // ignore listener error
    }
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    adminToken?: string | null;
  } = {}
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (options.adminToken) {
    headers['Authorization'] = `Bearer ${options.adminToken}`;
  }

  const activeBase = getApiBase();
  const targetUrl = apiUrl(path);
  const startedAt = Date.now();
  let res: Response;
  try {
    res = await fetch(targetUrl, {
      method,
      headers,
      credentials: 'include',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch (networkErr) {
    const durationMs = Date.now() - startedAt;
    const rawMsg =
      networkErr instanceof Error ? networkErr.message : 'Network error connecting to server';
    const msg = activeBase
      ? `Cannot reach server (${activeBase}): ${rawMsg}`
      : `Cannot reach server: ${rawMsg}`;
    uiLog('error', 'api', `${method} ${path} network failure`, {
      targetUrl,
      durationMs,
      error: rawMsg,
    });
    throw new ApiError(msg, { isNetworkError: true });
  }

  const durationMs = Date.now() - startedAt;
  const upstashErrorHeader = res.headers.get('X-Upstash-Error')?.trim() || '';
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const isJsonResponse = contentType.includes('application/json');
  const data = isJsonResponse ? await res.json().catch(() => ({})) : {};

  if (upstashErrorHeader) {
    emitUpstashError(`Upstash error (${upstashErrorHeader})`, {
      operation: path,
      status: res.status,
    });
  }

  if (!res.ok) {
    const isLikelyMissingApiHost = !isJsonResponse && (res.status === 404 || res.status === 405);
    const message =
      typeof data?.error === 'string' && data.error.length > 0
        ? data.error
        : isLikelyMissingApiHost
        ? isAndroidNativeApp()
          ? `API endpoint not found (${res.status}). Check VITE_API_URL.`
          : `API endpoint not found (${res.status}).`
        : `Request failed (${res.status})`;
    uiLog('error', 'api', `${method} ${path} failed`, {
      targetUrl,
      status: res.status,
      durationMs,
      error: message,
      upstashError: upstashErrorHeader || undefined,
    });
    if (res.status === 401 && options.adminToken && path !== '/api/auth/logout') {
      emitSessionExpired(message);
    }
    const isUpstashErr =
      Boolean(upstashErrorHeader) || (path.startsWith('/api/sync/') && res.status >= 500 && isJsonResponse);
    if (!upstashErrorHeader && isUpstashErr) {
      emitUpstashError(`Upstash error: ${message}`, {
        operation: path,
        status: res.status,
      });
    }
    throw new ApiError(message, {
      status: res.status,
      isNetworkError: isLikelyMissingApiHost,
      isUpstashError: isUpstashErr,
    });
  }

  if (!isJsonResponse) {
    const msg = activeBase
      ? `Server at ${activeBase} returned non-JSON response. Check VITE_API_URL.`
      : isAndroidNativeApp()
      ? 'App received HTML instead of API JSON. Set VITE_API_URL to your deployed backend.'
      : 'Server returned a non-JSON response.';
    uiLog('error', 'api', `${method} ${path} non-JSON response`, {
      targetUrl,
      contentType,
      durationMs,
    });
    throw new ApiError(msg, { status: res.status, isNetworkError: true });
  }

  uiLog('info', 'api', `${method} ${path}`, {
    status: res.status,
    durationMs,
  });

  return data as T;
}
