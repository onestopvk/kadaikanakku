import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';

export type QuickAction = 'bill' | 'income' | 'expense';

const VALID_ACTIONS = new Set<string>(['bill', 'income', 'expense']);

/**
 * Extracts a quick action (`bill`, `income`, or `expense`) from either:
 * - Native widget deep link: `kadaikanakku://quick/bill`, `kadaikanakku://quick/income`, `kadaikanakku://quick/expense`
 * - Web / PWA shortcut URL: `/?quick=bill`, `/?quick=income`, `/?quick=expense` (or `?action=...`)
 */
export function parseQuickActionFromUrl(rawUrl: string | null | undefined): QuickAction | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl, window.location.origin);

    const queryAction = (
      parsed.searchParams.get('quick') ||
      parsed.searchParams.get('action') ||
      ''
    )
      .trim()
      .toLowerCase();
    if (VALID_ACTIONS.has(queryAction)) {
      return queryAction as QuickAction;
    }

    // Handle custom scheme `kadaikanakku://quick/expense` or `kadaikanakku://expense`
    const host = parsed.hostname.toLowerCase();
    const pathSegments = parsed.pathname
      .split('/')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (host === 'quick' && pathSegments[0] && VALID_ACTIONS.has(pathSegments[0])) {
      return pathSegments[0] as QuickAction;
    }
    if (VALID_ACTIONS.has(host)) {
      return host as QuickAction;
    }
    if (pathSegments[0] === 'quick' && pathSegments[1] && VALID_ACTIONS.has(pathSegments[1])) {
      return pathSegments[1] as QuickAction;
    }
  } catch {
    // Ignore malformed URLs safely
  }
  return null;
}

/**
 * Clears `?quick=` / `?action=` from the browser URL bar once consumed so
 * refreshing the page does not re-trigger the widget action.
 */
export function clearWebQuickActionParam(): void {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('quick') && !url.searchParams.has('action')) return;
    url.searchParams.delete('quick');
    url.searchParams.delete('action');
    const clean = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState({}, '', clean);
  } catch {
    // Ignore history restrictions in sandboxed webviews
  }
}

/**
 * Subscribes to native Capacitor widget / app-shortcut deep links (cold & warm launches)
 * as well as browser URL changes.
 */
export function subscribeQuickActions(onAction: (action: QuickAction) => void): () => void {
  let cancelled = false;
  let removeNativeListener: (() => void) | null = null;

  // 1. Check initial browser URL (PWA shortcuts / web deep link)
  const initialWeb = parseQuickActionFromUrl(window.location.href);
  if (initialWeb) {
    clearWebQuickActionParam();
    onAction(initialWeb);
  }

  // 2. Listen for native Capacitor Android/iOS widget intents
  if (Capacitor.isNativePlatform()) {
    void CapApp.getLaunchUrl()
      .then((res) => {
        if (cancelled) return;
        const action = parseQuickActionFromUrl(res?.url);
        if (action) onAction(action);
      })
      .catch(() => {});

    void CapApp.addListener('appUrlOpen', (event) => {
      if (cancelled) return;
      const action = parseQuickActionFromUrl(event.url);
      if (action) onAction(action);
    })
      .then((handle) => {
        if (cancelled) {
          void handle.remove();
        } else {
          removeNativeListener = () => {
            void handle.remove();
          };
        }
      })
      .catch(() => {});
  }

  return () => {
    cancelled = true;
    if (removeNativeListener) {
      removeNativeListener();
    }
  };
}
