import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type {
  ContactCategory,
  DailyTodoItem,
  DailyTodoPhase,
  ExpenseCategory,
  Language,
  ProductCategory,
  ShopContact,
  ShopGenericRecord,
} from '../types/shop';

export interface ContactInput {
  name: string;
  phone: string;
  altPhone?: string;
  category: ContactCategory;
  note?: string;
  pinned?: boolean;
}

interface StoredGenericTableState {
  version: 1;
  todoDateKey: string;
  seededTodos: boolean;
  seededCategories: boolean;
  seededProductCategories?: boolean;
  expenseCategories: ExpenseCategory[];
  productCategories?: ProductCategory[];
  todos: DailyTodoItem[];
  contacts: ShopContact[];
}

const VALID_CONTACT_CATEGORIES = new Set<ContactCategory>([
  'supplier',
  'delivery',
  'service',
  'staff',
  'customer',
  'other',
]);

function normalizeContactCategory(raw: unknown): ContactCategory {
  if (typeof raw === 'string' && VALID_CONTACT_CATEGORIES.has(raw as ContactCategory)) {
    return raw as ContactCategory;
  }
  return 'other';
}

function getTodayDateKey(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function normalizePhase(item: Partial<DailyTodoItem>): DailyTodoPhase {
  if (item.phase === 'close') return 'close';
  if (item.phase === 'open') return 'open';
  if (item.id === 'todo_init_3') return 'close';
  return 'open';
}

function createStarterTodos(lang: Language): DailyTodoItem[] {
  const now = Date.now();
  const entries: Array<{ text: string; phase: DailyTodoPhase }> =
    lang === 'ta'
      ? [
          { text: 'காலை சில்லறை பணம் சரிபார்', phase: 'open' },
          { text: 'இருப்பு & பொருட்கள் சரிபார்', phase: 'open' },
          { text: 'கடை சுத்தம் & விளக்கு / இயந்திரம் சரிபார்', phase: 'open' },
          { text: 'இரவு கணக்கு & பணம் / UPI சரிபார்', phase: 'close' },
          { text: 'கேஸ், விளக்கு & மின் இணைப்பு அணைத்து பூட்டு', phase: 'close' },
          { text: 'நாளை வாங்க வேண்டிய பொருட்கள் குறிப்பு', phase: 'close' },
        ]
      : [
          { text: 'Check opening cash float', phase: 'open' },
          { text: 'Check stock & supplies', phase: 'open' },
          { text: 'Clean counter & turn on equipment', phase: 'open' },
          { text: 'Tally closing cash & UPI', phase: 'close' },
          { text: 'Turn off gas, lights & lock cash box', phase: 'close' },
          { text: 'Note next-day purchase list', phase: 'close' },
        ];

  return entries.map((entry, idx) => ({
    id: `todo_init_${idx + 1}`,
    text: entry.text,
    done: false,
    phase: entry.phase,
    createdAt: now + idx,
  }));
}

function buildStorageKeys(shopId: string) {
  const safe = shopId.replace(/[^a-zA-Z0-9_-]/g, '') || 'default';
  return {
    generic: `kadai_kanakku_${safe}_generic_v1`,
    legacyTodos: `kadai_kanakku_${safe}_daily_todo_v1`,
    legacyContacts: `kadai_kanakku_${safe}_contacts_v1`,
  };
}

function normalizePresetCategories(list: ExpenseCategory[]): ExpenseCategory[] {
  const now = Date.now();
  return list.map((c, idx) => ({
    id: c.id,
    nameTa: c.nameTa.trim() || c.nameEn.trim(),
    nameEn: c.nameEn.trim() || c.nameTa.trim(),
    sortOrder: typeof c.sortOrder === 'number' ? c.sortOrder : idx,
    updatedAt: typeof c.updatedAt === 'number' ? c.updatedAt : now,
  }));
}

function loadGenericTableState(
  shopId: string,
  lang: Language,
  defaultExpenseCategories: ExpenseCategory[],
  defaultProductCategories: ProductCategory[] = []
): StoredGenericTableState {
  const today = getTodayDateKey();
  const keys = buildStorageKeys(shopId);

  try {
    const raw = localStorage.getItem(keys.generic);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredGenericTableState>;
      const rawTodos = Array.isArray(parsed.todos)
        ? parsed.todos.filter(
            (item): item is DailyTodoItem =>
              Boolean(item) &&
              typeof item.id === 'string' &&
              typeof item.text === 'string' &&
              item.text.trim().length > 0
          )
        : [];
      const sameDay = parsed.todoDateKey === today;
      const todos = rawTodos.map((item) => ({
        ...item,
        phase: normalizePhase(item),
        done: sameDay ? Boolean(item.done) : false,
      }));

      const seededCategories = Boolean(parsed.seededCategories);
      const rawCats = Array.isArray(parsed.expenseCategories)
        ? parsed.expenseCategories.filter(
            (c): c is ExpenseCategory =>
              Boolean(c) &&
              typeof c.id === 'string' &&
              (typeof c.nameTa === 'string' || typeof c.nameEn === 'string')
          )
        : [];
      const expenseCategories =
        seededCategories || rawCats.length > 0
          ? normalizePresetCategories(rawCats)
          : normalizePresetCategories(defaultExpenseCategories);

      const rawContacts = Array.isArray(parsed.contacts)
        ? parsed.contacts.filter(
            (c): c is ShopContact =>
              Boolean(c) &&
              typeof c.id === 'string' &&
              typeof c.name === 'string' &&
              c.name.trim().length > 0 &&
              typeof c.phone === 'string' &&
              c.phone.trim().length > 0
          )
        : [];

      const contacts: ShopContact[] = rawContacts.map((c) => ({
        id: c.id,
        name: c.name.trim().slice(0, 80),
        phone: c.phone.trim().slice(0, 24),
        altPhone: typeof c.altPhone === 'string' ? c.altPhone.trim().slice(0, 24) : '',
        category: normalizeContactCategory(c.category),
        note: typeof c.note === 'string' ? c.note.trim().slice(0, 200) : '',
        pinned: Boolean(c.pinned),
        createdAt: typeof c.createdAt === 'number' && Number.isFinite(c.createdAt) ? c.createdAt : Date.now(),
        updatedAt: typeof c.updatedAt === 'number' && Number.isFinite(c.updatedAt) ? c.updatedAt : Date.now(),
      }));

      const seededProductCategories = Boolean(parsed.seededProductCategories);
      const rawProdCats = Array.isArray(parsed.productCategories)
        ? parsed.productCategories.filter(
            (c): c is ProductCategory =>
              Boolean(c) &&
              typeof c.id === 'string' &&
              (typeof c.nameTa === 'string' || typeof c.nameEn === 'string')
          )
        : [];
      const productCategories: ProductCategory[] =
        seededProductCategories || rawProdCats.length > 0
          ? rawProdCats.map((c) => ({
              id: c.id,
              nameTa: (c.nameTa || c.nameEn || '').trim().slice(0, 80),
              nameEn: (c.nameEn || c.nameTa || '').trim().slice(0, 80),
            }))
          : defaultProductCategories.map((c) => ({ ...c }));

      return {
        version: 1,
        todoDateKey: today,
        seededTodos: parsed.seededTodos !== false,
        seededCategories: true,
        seededProductCategories: true,
        expenseCategories,
        productCategories,
        todos: parsed.seededTodos === false && todos.length === 0 ? createStarterTodos(lang) : todos,
        contacts,
      };
    }
  } catch {
    // Fall through to legacy migration / fresh seed
  }

  // One-time seamless migration from legacy separate localStorage keys
  let migratedTodos: DailyTodoItem[] | null = null;
  try {
    const legacyRaw = localStorage.getItem(keys.legacyTodos);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as { dateKey?: string; items?: DailyTodoItem[] };
      if (Array.isArray(parsed.items)) {
        const sameDay = parsed.dateKey === today;
        migratedTodos = parsed.items
          .filter(
            (i): i is DailyTodoItem =>
              Boolean(i) && typeof i.id === 'string' && typeof i.text === 'string' && i.text.trim().length > 0
          )
          .map((item) => ({
            ...item,
            phase: normalizePhase(item),
            done: sameDay ? Boolean(item.done) : false,
          }));
      }
    }
  } catch {
    migratedTodos = null;
  }

  let migratedContacts: ShopContact[] = [];
  try {
    const legacyRaw = localStorage.getItem(keys.legacyContacts);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (Array.isArray(parsed)) {
        migratedContacts = parsed
          .filter(
            (c): c is ShopContact =>
              Boolean(c) &&
              typeof c.id === 'string' &&
              typeof c.name === 'string' &&
              c.name.trim().length > 0 &&
              typeof c.phone === 'string' &&
              c.phone.trim().length > 0
          )
          .map((c) => ({
            id: c.id,
            name: c.name.trim().slice(0, 80),
            phone: c.phone.trim().slice(0, 24),
            altPhone: typeof c.altPhone === 'string' ? c.altPhone.trim().slice(0, 24) : '',
            category: normalizeContactCategory(c.category),
            note: typeof c.note === 'string' ? c.note.trim().slice(0, 200) : '',
            pinned: Boolean(c.pinned),
            createdAt: typeof c.createdAt === 'number' && Number.isFinite(c.createdAt) ? c.createdAt : Date.now(),
            updatedAt: typeof c.updatedAt === 'number' && Number.isFinite(c.updatedAt) ? c.updatedAt : Date.now(),
          }));
      }
    }
  } catch {
    migratedContacts = [];
  }

  return {
    version: 1,
    todoDateKey: today,
    seededTodos: true,
    seededCategories: true,
    seededProductCategories: true,
    expenseCategories: normalizePresetCategories(defaultExpenseCategories),
    productCategories: defaultProductCategories.map((c) => ({ ...c })),
    todos: migratedTodos ?? createStarterTodos(lang),
    contacts: migratedContacts,
  };
}

function saveGenericTableState(shopId: string, state: StoredGenericTableState): void {
  try {
    localStorage.setItem(buildStorageKeys(shopId).generic, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function toGenericRecordForCategory(cat: ExpenseCategory): ShopGenericRecord {
  const updatedAt = typeof cat.updatedAt === 'number' ? cat.updatedAt : Date.now();
  return {
    id: cat.id,
    kind: 'expense_category',
    updatedAt,
    data: {
      id: cat.id,
      nameTa: cat.nameTa,
      nameEn: cat.nameEn,
      sortOrder: typeof cat.sortOrder === 'number' ? cat.sortOrder : 0,
      updatedAt,
    },
  };
}

function toGenericRecordForProductCategory(
  cat: ProductCategory,
  sortOrder = 0,
  updatedAt = Date.now()
): ShopGenericRecord {
  return {
    id: cat.id,
    kind: 'product_category',
    updatedAt,
    data: {
      id: cat.id,
      nameTa: cat.nameTa,
      nameEn: cat.nameEn,
      sortOrder,
      updatedAt,
    },
  };
}

function toGenericRecordForTodo(item: DailyTodoItem, dateKey: string): ShopGenericRecord {
  const updatedAt = typeof item.createdAt === 'number' ? item.createdAt : Date.now();
  return {
    id: item.id,
    kind: 'todo',
    updatedAt,
    data: {
      id: item.id,
      text: item.text,
      done: Boolean(item.done),
      phase: item.phase,
      dateKey,
      createdAt: item.createdAt,
    },
  };
}

function toGenericRecordForContact(contact: ShopContact): ShopGenericRecord {
  return {
    id: contact.id,
    kind: 'contact',
    updatedAt: contact.updatedAt,
    data: {
      id: contact.id,
      name: contact.name,
      phone: contact.phone,
      altPhone: contact.altPhone || '',
      category: contact.category,
      note: contact.note || '',
      pinned: Boolean(contact.pinned),
      createdAt: contact.createdAt,
      updatedAt: contact.updatedAt,
    },
  };
}

export interface UseShopGenericTableOptions {
  shopId: string;
  lang: Language;
  defaultExpenseCategories: ExpenseCategory[];
  defaultProductCategories?: ProductCategory[];
  onRecordUpsert?: (record: ShopGenericRecord) => void;
  onRecordDelete?: (deleteId: string) => void;
}

/**
 * Single generic table store for per-shop:
 * - Expense Categories (`kind: 'expense_category'`)
 * - Daily Checklist Todos (`kind: 'todo'`)
 * - Important Contacts (`kind: 'contact'`)
 *
 * Stored in one unified localStorage table + synced to one generic Upstash table (`shop_generic`).
 */
export function useShopGenericTable({
  shopId,
  lang,
  defaultExpenseCategories,
  defaultProductCategories = [],
  onRecordUpsert,
  onRecordDelete,
}: UseShopGenericTableOptions) {
  const loadedShopRef = useRef<string>(shopId);
  const [state, setState] = useState<StoredGenericTableState>(() =>
    loadGenericTableState(shopId, lang, defaultExpenseCategories, defaultProductCategories)
  );
  const stateRef = useRef(state);
  stateRef.current = state;

  // Switch isolated shop table whenever authenticated shop changes
  useEffect(() => {
    if (loadedShopRef.current === shopId) return;
    loadedShopRef.current = shopId;
    setState(
      loadGenericTableState(shopId, lang, defaultExpenseCategories, defaultProductCategories)
    );
  }, [shopId, lang, defaultExpenseCategories, defaultProductCategories]);

  // Persist immediately to localStorage
  useEffect(() => {
    if (!shopId || shopId === 'guest') return;
    saveGenericTableState(shopId, state);
  }, [shopId, state]);

  // =========================================================================
  // EXPENSE CATEGORIES CRUD
  // =========================================================================

  const addExpenseCategory = useCallback(
    (input: { nameTa: string; nameEn: string }): ExpenseCategory | null => {
      const cleanTa = input.nameTa.trim().slice(0, 80);
      const cleanEn = input.nameEn.trim().slice(0, 80);
      if (!cleanTa && !cleanEn) return null;
      const now = Date.now();
      const created: ExpenseCategory = {
        id: `exp_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        nameTa: cleanTa || cleanEn,
        nameEn: cleanEn || cleanTa,
        sortOrder: state.expenseCategories.length,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        seededCategories: true,
        expenseCategories: [
          ...prev.expenseCategories,
          { ...created, sortOrder: prev.expenseCategories.length },
        ],
      }));
      onRecordUpsert?.(toGenericRecordForCategory(created));
      return created;
    },
    [state.expenseCategories.length, onRecordUpsert]
  );

  const updateExpenseCategory = useCallback(
    (id: string, patch: { nameTa?: string; nameEn?: string }) => {
      const existing = stateRef.current.expenseCategories.find((c) => c.id === id);
      if (!existing) return;
      const nextTa = patch.nameTa !== undefined ? patch.nameTa.trim().slice(0, 80) : existing.nameTa;
      const nextEn = patch.nameEn !== undefined ? patch.nameEn.trim().slice(0, 80) : existing.nameEn;
      if (!nextTa && !nextEn) return;
      const updatedCat: ExpenseCategory = {
        ...existing,
        nameTa: nextTa || nextEn,
        nameEn: nextEn || nextTa,
        updatedAt: Date.now(),
      };
      setState((prev) => ({
        ...prev,
        expenseCategories: prev.expenseCategories.map((c) => (c.id === id ? updatedCat : c)),
      }));
      onRecordUpsert?.(toGenericRecordForCategory(updatedCat));
    },
    [onRecordUpsert]
  );

  const deleteExpenseCategory = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        expenseCategories: prev.expenseCategories.filter((c) => c.id !== id),
      }));
      onRecordDelete?.(`gen:expense_category:${id}`);
    },
    [onRecordDelete]
  );

  const applyPresetExpenseCategories = useCallback(
    (presetCategories: ExpenseCategory[], mode: 'replace' | 'append') => {
      const normalized = normalizePresetCategories(presetCategories);
      if (mode === 'replace') {
        const newIds = new Set(normalized.map((c) => c.id));
        for (const old of state.expenseCategories) {
          if (!newIds.has(old.id)) {
            onRecordDelete?.(`gen:expense_category:${old.id}`);
          }
        }
        setState((prev) => ({
          ...prev,
          seededCategories: true,
          expenseCategories: normalized,
        }));
        for (const c of normalized) {
          onRecordUpsert?.(toGenericRecordForCategory(c));
        }
      } else {
        const existingIds = new Set(state.expenseCategories.map((c) => c.id));
        const toAdd = normalized
          .filter((c) => !existingIds.has(c.id))
          .map((c, idx) => ({ ...c, sortOrder: state.expenseCategories.length + idx }));
        if (toAdd.length === 0) return;
        setState((prev) => ({
          ...prev,
          seededCategories: true,
          expenseCategories: [...prev.expenseCategories, ...toAdd],
        }));
        for (const c of toAdd) {
          onRecordUpsert?.(toGenericRecordForCategory(c));
        }
      }
    },
    [state.expenseCategories, onRecordDelete, onRecordUpsert]
  );

  // =========================================================================
  // PRODUCT / BILL CATEGORIES CRUD
  // =========================================================================

  const addProductCategory = useCallback(
    (input: { nameTa: string; nameEn: string }): ProductCategory | null => {
      const cleanTa = input.nameTa.trim().slice(0, 80);
      const cleanEn = input.nameEn.trim().slice(0, 80);
      if (!cleanTa && !cleanEn) return null;
      const now = Date.now();
      const created: ProductCategory = {
        id: `pcat_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        nameTa: cleanTa || cleanEn,
        nameEn: cleanEn || cleanTa,
      };
      const sortOrder = (stateRef.current.productCategories || []).length;
      setState((prev) => ({
        ...prev,
        seededProductCategories: true,
        productCategories: [...(prev.productCategories || []), created],
      }));
      onRecordUpsert?.(toGenericRecordForProductCategory(created, sortOrder, now));
      return created;
    },
    [onRecordUpsert]
  );

  const updateProductCategory = useCallback(
    (id: string, patch: { nameTa?: string; nameEn?: string }) => {
      const list = stateRef.current.productCategories || [];
      const idx = list.findIndex((c) => c.id === id);
      if (idx === -1) return;
      const existing = list[idx];
      const nextTa = patch.nameTa !== undefined ? patch.nameTa.trim().slice(0, 80) : existing.nameTa;
      const nextEn = patch.nameEn !== undefined ? patch.nameEn.trim().slice(0, 80) : existing.nameEn;
      if (!nextTa && !nextEn) return;
      const updatedCat: ProductCategory = {
        ...existing,
        nameTa: nextTa || nextEn,
        nameEn: nextEn || nextTa,
      };
      setState((prev) => ({
        ...prev,
        seededProductCategories: true,
        productCategories: (prev.productCategories || []).map((c) =>
          c.id === id ? updatedCat : c
        ),
      }));
      onRecordUpsert?.(toGenericRecordForProductCategory(updatedCat, idx, Date.now()));
    },
    [onRecordUpsert]
  );

  const deleteProductCategory = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        seededProductCategories: true,
        productCategories: (prev.productCategories || []).filter((c) => c.id !== id),
      }));
      onRecordDelete?.(`gen:product_category:${id}`);
    },
    [onRecordDelete]
  );

  const applyPresetProductCategories = useCallback(
    (presetCategories: ProductCategory[], mode: 'replace' | 'append') => {
      const normalized: ProductCategory[] = presetCategories.map((c) => ({
        id: c.id,
        nameTa: (c.nameTa || c.nameEn || '').trim().slice(0, 80),
        nameEn: (c.nameEn || c.nameTa || '').trim().slice(0, 80),
      }));
      const currentList = stateRef.current.productCategories || [];
      if (mode === 'replace') {
        const newIds = new Set(normalized.map((c) => c.id));
        for (const old of currentList) {
          if (!newIds.has(old.id)) {
            onRecordDelete?.(`gen:product_category:${old.id}`);
          }
        }
        setState((prev) => ({
          ...prev,
          seededProductCategories: true,
          productCategories: normalized,
        }));
        normalized.forEach((c, idx) => {
          onRecordUpsert?.(toGenericRecordForProductCategory(c, idx, Date.now()));
        });
      } else {
        const existingIds = new Set(currentList.map((c) => c.id));
        const toAdd = normalized.filter((c) => !existingIds.has(c.id));
        if (toAdd.length === 0) return;
        setState((prev) => ({
          ...prev,
          seededProductCategories: true,
          productCategories: [...(prev.productCategories || []), ...toAdd],
        }));
        toAdd.forEach((c, idx) => {
          onRecordUpsert?.(
            toGenericRecordForProductCategory(c, currentList.length + idx, Date.now())
          );
        });
      }
    },
    [onRecordDelete, onRecordUpsert]
  );

  // =========================================================================
  // DAILY CHECKLIST (TODOS) CRUD
  // =========================================================================

  const ensureTodoCurrentDay = useCallback(() => {
    const today = getTodayDateKey();
    setState((prev) => {
      if (prev.todoDateKey === today) return prev;
      return {
        ...prev,
        todoDateKey: today,
        todos: prev.todos.map((item) => ({ ...item, done: false })),
      };
    });
  }, []);

  const addTodoItem = useCallback(
    (rawText: string, phase: DailyTodoPhase = 'open') => {
      const text = rawText.trim().slice(0, 100);
      if (!text) return;
      const today = getTodayDateKey();
      const created: DailyTodoItem = {
        id: `todo_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        text,
        done: false,
        phase,
        createdAt: Date.now(),
      };
      setState((prev) => {
        const baseItems =
          prev.todoDateKey === today ? prev.todos : prev.todos.map((i) => ({ ...i, done: false }));
        return {
          ...prev,
          todoDateKey: today,
          seededTodos: true,
          todos: [...baseItems, created],
        };
      });
      onRecordUpsert?.(toGenericRecordForTodo(created, today));
    },
    [onRecordUpsert]
  );

  const toggleTodoItem = useCallback(
    (id: string) => {
      const today = getTodayDateKey();
      const cur = stateRef.current;
      const baseItems =
        cur.todoDateKey === today ? cur.todos : cur.todos.map((i) => ({ ...i, done: false }));
      const existing = baseItems.find((item) => item.id === id);
      if (!existing) return;
      const toggledItem: DailyTodoItem = { ...existing, done: !existing.done };
      setState((prev) => {
        const prevBase =
          prev.todoDateKey === today ? prev.todos : prev.todos.map((i) => ({ ...i, done: false }));
        return {
          ...prev,
          todoDateKey: today,
          todos: prevBase.map((item) => (item.id === id ? toggledItem : item)),
        };
      });
      onRecordUpsert?.(toGenericRecordForTodo(toggledItem, today));
    },
    [onRecordUpsert]
  );

  const updateTodoItem = useCallback(
    (id: string, patch: { text?: string; phase?: DailyTodoPhase }) => {
      const today = getTodayDateKey();
      const cur = stateRef.current;
      const baseItems =
        cur.todoDateKey === today ? cur.todos : cur.todos.map((i) => ({ ...i, done: false }));
      const existing = baseItems.find((item) => item.id === id);
      if (!existing) return;
      const nextText =
        patch.text !== undefined ? patch.text.trim().slice(0, 100) : existing.text;
      if (!nextText) return;
      const nextPhase = patch.phase ?? existing.phase;
      const updated: DailyTodoItem = {
        ...existing,
        text: nextText,
        phase: nextPhase,
      };
      setState((prev) => {
        const prevBase =
          prev.todoDateKey === today ? prev.todos : prev.todos.map((i) => ({ ...i, done: false }));
        return {
          ...prev,
          todoDateKey: today,
          todos: prevBase.map((item) => (item.id === id ? updated : item)),
        };
      });
      onRecordUpsert?.(toGenericRecordForTodo(updated, today));
    },
    [onRecordUpsert]
  );

  const deleteTodoItem = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        todos: prev.todos.filter((item) => item.id !== id),
      }));
      onRecordDelete?.(`gen:todo:${id}`);
    },
    [onRecordDelete]
  );

  const resetTodosToday = useCallback(
    (phase?: DailyTodoPhase) => {
      const today = getTodayDateKey();
      const changed = stateRef.current.todos
        .filter((item) => (!phase || item.phase === phase) && item.done)
        .map((item) => ({ ...item, done: false }));
      setState((prev) => ({
        ...prev,
        todoDateKey: today,
        todos: prev.todos.map((item) =>
          !phase || item.phase === phase ? { ...item, done: false } : item
        ),
      }));
      for (const item of changed) {
        onRecordUpsert?.(toGenericRecordForTodo(item, today));
      }
    },
    [onRecordUpsert]
  );

  // =========================================================================
  // IMPORTANT CONTACTS CRUD
  // =========================================================================

  const addContact = useCallback(
    (input: ContactInput): ShopContact | null => {
      const name = input.name.trim().slice(0, 80);
      const phone = input.phone.trim().slice(0, 24);
      if (!name || !phone) return null;
      const now = Date.now();
      const created: ShopContact = {
        id: `contact_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        phone,
        altPhone: (input.altPhone || '').trim().slice(0, 24),
        category: normalizeContactCategory(input.category),
        note: (input.note || '').trim().slice(0, 200),
        pinned: Boolean(input.pinned),
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        contacts: [created, ...prev.contacts],
      }));
      onRecordUpsert?.(toGenericRecordForContact(created));
      return created;
    },
    [onRecordUpsert]
  );

  const updateContact = useCallback(
    (id: string, patch: Partial<ContactInput>) => {
      const existing = stateRef.current.contacts.find((c) => c.id === id);
      if (!existing) return;
      const nextName = patch.name !== undefined ? patch.name.trim().slice(0, 80) : existing.name;
      const nextPhone = patch.phone !== undefined ? patch.phone.trim().slice(0, 24) : existing.phone;
      if (!nextName || !nextPhone) return;
      const updatedContact: ShopContact = {
        ...existing,
        name: nextName,
        phone: nextPhone,
        altPhone:
          patch.altPhone !== undefined ? patch.altPhone.trim().slice(0, 24) : existing.altPhone,
        category:
          patch.category !== undefined
            ? normalizeContactCategory(patch.category)
            : existing.category,
        note: patch.note !== undefined ? patch.note.trim().slice(0, 200) : existing.note,
        pinned: patch.pinned !== undefined ? Boolean(patch.pinned) : existing.pinned,
        updatedAt: Date.now(),
      };
      setState((prev) => ({
        ...prev,
        contacts: prev.contacts.map((c) => (c.id === id ? updatedContact : c)),
      }));
      onRecordUpsert?.(toGenericRecordForContact(updatedContact));
    },
    [onRecordUpsert]
  );

  const toggleContactPin = useCallback(
    (id: string) => {
      const existing = stateRef.current.contacts.find((c) => c.id === id);
      if (!existing) return;
      const updatedContact: ShopContact = {
        ...existing,
        pinned: !existing.pinned,
        updatedAt: Date.now(),
      };
      setState((prev) => ({
        ...prev,
        contacts: prev.contacts.map((c) => (c.id === id ? updatedContact : c)),
      }));
      onRecordUpsert?.(toGenericRecordForContact(updatedContact));
    },
    [onRecordUpsert]
  );

  const deleteContact = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        contacts: prev.contacts.filter((c) => c.id !== id),
      }));
      onRecordDelete?.(`gen:contact:${id}`);
    },
    [onRecordDelete]
  );

  // =========================================================================
  // GENERIC TABLE CLOUD MERGE & FULL BACKUP IMPORT/EXPORT
  // =========================================================================

  const allGenericRecords = useMemo<ShopGenericRecord[]>(() => {
    const prodCats = state.productCategories || [];
    return [
      ...state.expenseCategories.map((c) => toGenericRecordForCategory(c)),
      ...prodCats.map((c, idx) => toGenericRecordForProductCategory(c, idx)),
      ...state.todos.map((item) => toGenericRecordForTodo(item, state.todoDateKey)),
      ...state.contacts.map((c) => toGenericRecordForContact(c)),
    ];
  }, [
    state.expenseCategories,
    state.productCategories,
    state.todos,
    state.contacts,
    state.todoDateKey,
  ]);

  const mergeRemoteGenericRecords = useCallback((remoteRecords: ShopGenericRecord[]) => {
    if (!remoteRecords || remoteRecords.length === 0) return;
    const today = getTodayDateKey();

    setState((prev) => {
      const catMap = new Map<string, ExpenseCategory>();
      for (const c of prev.expenseCategories) catMap.set(c.id, c);

      const prodCatMap = new Map<string, ProductCategory & { sortOrder?: number }>();
      (prev.productCategories || []).forEach((c, idx) => {
        prodCatMap.set(c.id, { ...c, sortOrder: idx });
      });

      const todoMap = new Map<string, DailyTodoItem>();
      const baseTodos =
        prev.todoDateKey === today ? prev.todos : prev.todos.map((t) => ({ ...t, done: false }));
      for (const t of baseTodos) todoMap.set(t.id, t);

      const contactMap = new Map<string, ShopContact>();
      for (const c of prev.contacts) contactMap.set(c.id, c);

      let hadCats = false;
      let hadProdCats = false;
      let hadTodos = false;

      for (const rec of remoteRecords) {
        const d = rec.data || {};
        if (rec.kind === 'expense_category') {
          const nameTa = typeof d.nameTa === 'string' ? d.nameTa.trim().slice(0, 80) : '';
          const nameEn = typeof d.nameEn === 'string' ? d.nameEn.trim().slice(0, 80) : '';
          if (!nameTa && !nameEn) continue;
          hadCats = true;
          const incoming: ExpenseCategory = {
            id: rec.id,
            nameTa: nameTa || nameEn,
            nameEn: nameEn || nameTa,
            sortOrder:
              typeof d.sortOrder === 'number' && Number.isFinite(d.sortOrder)
                ? d.sortOrder
                : catMap.size,
            updatedAt: rec.updatedAt || Date.now(),
          };
          const existing = catMap.get(rec.id);
          if (!existing || (incoming.updatedAt || 0) >= (existing.updatedAt || 0)) {
            catMap.set(rec.id, incoming);
          }
        } else if (rec.kind === 'product_category') {
          const nameTa = typeof d.nameTa === 'string' ? d.nameTa.trim().slice(0, 80) : '';
          const nameEn = typeof d.nameEn === 'string' ? d.nameEn.trim().slice(0, 80) : '';
          if (!nameTa && !nameEn) continue;
          hadProdCats = true;
          prodCatMap.set(rec.id, {
            id: rec.id,
            nameTa: nameTa || nameEn,
            nameEn: nameEn || nameTa,
            sortOrder:
              typeof d.sortOrder === 'number' && Number.isFinite(d.sortOrder)
                ? d.sortOrder
                : prodCatMap.size,
          });
        } else if (rec.kind === 'todo') {
          const text = typeof d.text === 'string' ? d.text.trim().slice(0, 100) : '';
          if (!text) continue;
          hadTodos = true;
          const sameDay = d.dateKey === today;
          const incoming: DailyTodoItem = {
            id: rec.id,
            text,
            done: sameDay ? Boolean(d.done) : false,
            phase: d.phase === 'close' || rec.id === 'todo_init_3' ? 'close' : 'open',
            createdAt:
              typeof d.createdAt === 'number' && Number.isFinite(d.createdAt)
                ? d.createdAt
                : rec.updatedAt || Date.now(),
          };
          const existing = todoMap.get(rec.id);
          if (!existing || rec.updatedAt >= existing.createdAt) {
            todoMap.set(rec.id, incoming);
          }
        } else if (rec.kind === 'contact') {
          const name = typeof d.name === 'string' ? d.name.trim().slice(0, 80) : '';
          const phone = typeof d.phone === 'string' ? d.phone.trim().slice(0, 24) : '';
          if (!name || !phone) continue;
          const incoming: ShopContact = {
            id: rec.id,
            name,
            phone,
            altPhone: typeof d.altPhone === 'string' ? d.altPhone.trim().slice(0, 24) : '',
            category: normalizeContactCategory(d.category),
            note: typeof d.note === 'string' ? d.note.trim().slice(0, 200) : '',
            pinned: Boolean(d.pinned),
            createdAt:
              typeof d.createdAt === 'number' && Number.isFinite(d.createdAt)
                ? d.createdAt
                : rec.updatedAt || Date.now(),
            updatedAt: rec.updatedAt || Date.now(),
          };
          const existing = contactMap.get(rec.id);
          if (!existing || incoming.updatedAt >= existing.updatedAt) {
            contactMap.set(rec.id, incoming);
          }
        }
      }

      return {
        ...prev,
        todoDateKey: today,
        seededCategories: prev.seededCategories || hadCats,
        seededProductCategories: prev.seededProductCategories || hadProdCats,
        seededTodos: prev.seededTodos || hadTodos,
        expenseCategories: Array.from(catMap.values()).sort(
          (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
        ),
        productCategories: Array.from(prodCatMap.values())
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
          .map(({ id, nameTa, nameEn }) => ({ id, nameTa, nameEn })),
        todos: Array.from(todoMap.values()),
        contacts: Array.from(contactMap.values()),
      };
    });
  }, []);

  const importGenericBackup = useCallback(
    (
      incoming: {
        expenseCategories?: ExpenseCategory[];
        contacts?: ShopContact[];
        dailyTodo?: { dateKey: string; items: DailyTodoItem[] };
      },
      mode: 'merge' | 'replace'
    ) => {
      const today = getTodayDateKey();
      setState((prev) => {
        // Expense Categories
        let nextCategories = prev.expenseCategories;
        if (incoming.expenseCategories && incoming.expenseCategories.length > 0) {
          if (mode === 'replace') {
            nextCategories = normalizePresetCategories(incoming.expenseCategories);
          } else {
            const byId = new Map<string, ExpenseCategory>();
            for (const c of prev.expenseCategories) byId.set(c.id, c);
            for (const c of normalizePresetCategories(incoming.expenseCategories)) {
              const existing = byId.get(c.id);
              if (!existing || (c.updatedAt || 0) >= (existing.updatedAt || 0)) {
                byId.set(c.id, c);
              }
            }
            nextCategories = Array.from(byId.values()).sort(
              (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
            );
          }
        }

        // Daily Todos
        let nextTodos =
          prev.todoDateKey === today ? prev.todos : prev.todos.map((t) => ({ ...t, done: false }));
        if (incoming.dailyTodo && incoming.dailyTodo.items.length > 0) {
          const sameDay = incoming.dailyTodo.dateKey === today;
          const normalizedIncoming: DailyTodoItem[] = incoming.dailyTodo.items.map((item) => ({
            id: item.id,
            text: item.text.trim().slice(0, 100),
            done: sameDay ? Boolean(item.done) : false,
            phase: normalizePhase(item),
            createdAt: item.createdAt,
          }));
          if (mode === 'replace') {
            nextTodos = normalizedIncoming;
          } else {
            const existingIds = new Set(nextTodos.map((i) => i.id));
            const existingPhaseTexts = new Set(
              nextTodos.map((i) => `${i.phase}:${i.text.toLowerCase()}`)
            );
            const additions = normalizedIncoming.filter(
              (item) =>
                !existingIds.has(item.id) &&
                !existingPhaseTexts.has(`${item.phase}:${item.text.toLowerCase()}`)
            );
            nextTodos = [...nextTodos, ...additions];
          }
        }

        // Contacts
        let nextContacts = prev.contacts;
        if (incoming.contacts && incoming.contacts.length > 0) {
          if (mode === 'replace') {
            nextContacts = incoming.contacts;
          } else {
            const byId = new Map<string, ShopContact>();
            const phoneKeys = new Set<string>();
            for (const existing of prev.contacts) {
              byId.set(existing.id, existing);
              phoneKeys.add(
                `${existing.name.toLowerCase()}::${existing.phone.replace(/\D/g, '')}`
              );
            }
            for (const item of incoming.contacts) {
              const existing = byId.get(item.id);
              const dedupeKey = `${item.name.toLowerCase()}::${item.phone.replace(/\D/g, '')}`;
              if (existing) {
                if (item.updatedAt >= existing.updatedAt) {
                  byId.set(item.id, item);
                }
              } else if (!phoneKeys.has(dedupeKey)) {
                byId.set(item.id, item);
                phoneKeys.add(dedupeKey);
              }
            }
            nextContacts = Array.from(byId.values());
          }
        }

        return {
          ...prev,
          todoDateKey: today,
          seededCategories: true,
          seededTodos: true,
          expenseCategories: nextCategories,
          todos: nextTodos,
          contacts: nextContacts,
        };
      });
    },
    []
  );

  const sortedContacts = useMemo(() => {
    return [...state.contacts].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
  }, [state.contacts]);

  const todoDoneCount = useMemo(
    () => state.todos.filter((i) => i.done).length,
    [state.todos]
  );
  const todoTotalCount = state.todos.length;
  const todoAllDone = todoTotalCount > 0 && todoDoneCount === todoTotalCount;

  return {
    // Expense categories
    expenseCategories: state.expenseCategories,
    addExpenseCategory,
    updateExpenseCategory,
    deleteExpenseCategory,
    applyPresetExpenseCategories,
    // Product / Bill categories
    productCategories: state.productCategories || [],
    addProductCategory,
    updateProductCategory,
    deleteProductCategory,
    applyPresetProductCategories,
    // Todos
    todoDateKey: state.todoDateKey,
    todoItems: state.todos,
    todoDoneCount,
    todoTotalCount,
    todoAllDone,
    ensureTodoCurrentDay,
    addTodoItem,
    toggleTodoItem,
    updateTodoItem,
    deleteTodoItem,
    resetTodosToday,
    // Contacts
    contacts: sortedContacts,
    rawContacts: state.contacts,
    addContact,
    updateContact,
    toggleContactPin,
    deleteContact,
    // Unified generic sync & backup helpers
    allGenericRecords,
    mergeRemoteGenericRecords,
    importGenericBackup,
  };
}
