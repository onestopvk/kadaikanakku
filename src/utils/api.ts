const API_BASE = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  ''
).replace(/\/$/, '');

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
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
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (options.adminToken) {
    headers['Authorization'] = `Bearer ${options.adminToken}`;
  }

  const startedAt = Date.now();
  let res: Response;
  try {
    res = await fetch(apiUrl(path), {
      method,
      headers,
      credentials: 'include',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch (networkErr) {
    const durationMs = Date.now() - startedAt;
    const msg =
      networkErr instanceof Error ? networkErr.message : 'Network error connecting to server';
    uiLog('error', 'api', `${method} ${path} network failure`, { durationMs, error: msg });
    if (path.startsWith('/api/sync/')) {
      emitUpstashError(`Upstash sync unreachable: ${msg}`, { operation: path });
    }
    throw new Error(msg);
  }

  const durationMs = Date.now() - startedAt;
  const upstashErrorHeader = res.headers.get('X-Upstash-Error')?.trim() || '';
  const data = await res.json().catch(() => ({}));

  if (upstashErrorHeader) {
    emitUpstashError(`Upstash error (${upstashErrorHeader})`, {
      operation: path,
      status: res.status,
    });
  }

  if (!res.ok) {
    const message =
      typeof data?.error === 'string' && data.error.length > 0
        ? data.error
        : `Request failed (${res.status})`;
    uiLog('error', 'api', `${method} ${path} failed`, {
      status: res.status,
      durationMs,
      error: message,
      upstashError: upstashErrorHeader || undefined,
    });
    if (res.status === 401 && options.adminToken && path !== '/api/auth/logout') {
      emitSessionExpired(message);
    }
    if (!upstashErrorHeader && path.startsWith('/api/sync/') && res.status >= 500) {
      emitUpstashError(`Upstash error: ${message}`, {
        operation: path,
        status: res.status,
      });
    }
    throw new Error(message);
  }

  uiLog('info', 'api', `${method} ${path}`, {
    status: res.status,
    durationMs,
  });

  return data as T;
}
