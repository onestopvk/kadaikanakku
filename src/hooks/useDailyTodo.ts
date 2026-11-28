import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { DailyTodoItem, Language } from '../types/shop';

interface StoredDailyTodoState {
  dateKey: string;
  items: DailyTodoItem[];
}

function getTodayDateKey(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function buildTodoStorageKey(shopId: string): string {
  const safe = shopId.replace(/[^a-zA-Z0-9_-]/g, '') || 'default';
  return `kadai_kanakku_${safe}_daily_todo_v1`;
}

function createStarterTodos(lang: Language): DailyTodoItem[] {
  const now = Date.now();
  const texts =
    lang === 'ta'
      ? [
          'காலை சில்லறை பணம் சரிபார்',
          'இருப்பு & பொருட்கள் சரிபார்',
          'இரவு கணக்கு & பணம் / UPI சரிபார்',
        ]
      : [
          'Check opening cash float',
          'Check stock & supplies',
          'Tally closing cash & UPI',
        ];

  return texts.map((text, idx) => ({
    id: `todo_init_${idx + 1}`,
    text,
    done: false,
    createdAt: now + idx,
  }));
}

function loadShopTodos(shopId: string, lang: Language): StoredDailyTodoState {
  const today = getTodayDateKey();
  const key = buildTodoStorageKey(shopId);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      return { dateKey: today, items: createStarterTodos(lang) };
    }
    const parsed = JSON.parse(raw) as Partial<StoredDailyTodoState>;
    const rawItems = Array.isArray(parsed.items)
      ? parsed.items.filter(
          (item): item is DailyTodoItem =>
            Boolean(item) &&
            typeof item.id === 'string' &&
            typeof item.text === 'string' &&
            item.text.trim().length > 0
        )
      : [];

    // Automatically uncheck all routine tasks when a new local day starts
    if (parsed.dateKey !== today) {
      return {
        dateKey: today,
        items: rawItems.map((item) => ({ ...item, done: false })),
      };
    }

    return {
      dateKey: today,
      items: rawItems.map((item) => ({ ...item, done: Boolean(item.done) })),
    };
  } catch {
    return { dateKey: today, items: createStarterTodos(lang) };
  }
}

function saveShopTodos(shopId: string, state: StoredDailyTodoState): void {
  try {
    localStorage.setItem(buildTodoStorageKey(shopId), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

/**
 * Strictly localStorage-backed per-shop daily checklist.
 * Intentionally excluded from Upstash cloud sync.
 */
export function useDailyTodo(shopId: string, lang: Language) {
  const loadedShopRef = useRef<string>(shopId);
  const [state, setState] = useState<StoredDailyTodoState>(() => loadShopTodos(shopId, lang));

  // Switch isolated local checklist whenever the active shop changes
  useEffect(() => {
    if (loadedShopRef.current === shopId) return;
    loadedShopRef.current = shopId;
    setState(loadShopTodos(shopId, lang));
  }, [shopId, lang]);

  // Persist strictly to localStorage per shop (never synced to cloud)
  useEffect(() => {
    if (!shopId || shopId === 'guest') return;
    saveShopTodos(shopId, state);
  }, [shopId, state]);

  // Reset checkmarks if the app stays open across midnight
  const ensureCurrentDay = useCallback(() => {
    const today = getTodayDateKey();
    setState((prev) => {
      if (prev.dateKey === today) return prev;
      return {
        dateKey: today,
        items: prev.items.map((item) => ({ ...item, done: false })),
      };
    });
  }, []);

  const addItem = useCallback((rawText: string) => {
    const text = rawText.trim();
    if (!text) return;
    const today = getTodayDateKey();
    setState((prev) => {
      const baseItems =
        prev.dateKey === today ? prev.items : prev.items.map((i) => ({ ...i, done: false }));
      return {
        dateKey: today,
        items: [
          ...baseItems,
          {
            id: `todo_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            text: text.slice(0, 100),
            done: false,
            createdAt: Date.now(),
          },
        ],
      };
    });
  }, []);

  const toggleItem = useCallback((id: string) => {
    const today = getTodayDateKey();
    setState((prev) => {
      const baseItems =
        prev.dateKey === today ? prev.items : prev.items.map((i) => ({ ...i, done: false }));
      return {
        dateKey: today,
        items: baseItems.map((item) => (item.id === id ? { ...item, done: !item.done } : item)),
      };
    });
  }, []);

  const deleteItem = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== id),
    }));
  }, []);

  const resetToday = useCallback(() => {
    setState((prev) => ({
      dateKey: getTodayDateKey(),
      items: prev.items.map((item) => ({ ...item, done: false })),
    }));
  }, []);

  const importItems = useCallback(
    (
      incoming: { dateKey: string; items: DailyTodoItem[] },
      mode: 'merge' | 'replace'
    ) => {
      const today = getTodayDateKey();
      const sameDay = incoming.dateKey === today;
      const normalizedIncoming = incoming.items.map((item) => ({
        id: item.id,
        text: item.text.trim().slice(0, 100),
        done: sameDay ? Boolean(item.done) : false,
        createdAt: item.createdAt,
      }));

      if (mode === 'replace') {
        setState({
          dateKey: today,
          items: normalizedIncoming,
        });
        return;
      }

      setState((prev) => {
        const currentItems =
          prev.dateKey === today
            ? prev.items
            : prev.items.map((item) => ({ ...item, done: false }));
        const existingIds = new Set(currentItems.map((i) => i.id));
        const existingTexts = new Set(currentItems.map((i) => i.text.toLowerCase()));
        const additions = normalizedIncoming.filter(
          (item) => !existingIds.has(item.id) && !existingTexts.has(item.text.toLowerCase())
        );
        return {
          dateKey: today,
          items: [...currentItems, ...additions],
        };
      });
    },
    []
  );

  const doneCount = useMemo(() => state.items.filter((i) => i.done).length, [state.items]);
  const totalCount = state.items.length;
  const allDone = totalCount > 0 && doneCount === totalCount;

  return {
    dateKey: state.dateKey,
    items: state.items,
    doneCount,
    totalCount,
    allDone,
    ensureCurrentDay,
    addItem,
    toggleItem,
    deleteItem,
    resetToday,
    importItems,
  };
}
