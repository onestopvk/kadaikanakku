import type {
  BillLineItem,
  ContactCategory,
  DailyTodoItem,
  ExpenseCategory,
  FullShopBackupPayload,
  LedgerEntry,
  MenuItem,
  ShopContact,
  ShopGenericRecord,
  ShopProfile,
} from '../types/shop';
import {
  isValidLogoDataUrl,
  sanitizeIconColor,
  sanitizeIconPreset,
} from './shopBranding';
import { sanitizeMobileAppIcon } from './nativeAppIcon';

const VALID_CONTACT_CATEGORIES = new Set<ContactCategory>([
  'supplier',
  'delivery',
  'service',
  'staff',
  'customer',
  'other',
]);

const MAX_PRODUCTS_IMPORT = 1000;
const MAX_ENTRIES_IMPORT = 5000;
const MAX_EXPENSE_CATEGORIES_IMPORT = 200;
const MAX_CONTACTS_IMPORT = 500;
const MAX_TODOS_IMPORT = 200;

/**
 * Sanitize a phone string for safe `tel:` anchor hrefs.
 * Preserves only digits and an optional leading `+`.
 */
export function sanitizePhoneForTel(phone: string): string {
  const trimmed = phone.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  return hasPlus ? `+${digits}` : digits;
}

export function buildFullShopBackupJson(params: {
  shopName?: string;
  profile: ShopProfile;
  products: MenuItem[];
  entries: LedgerEntry[];
  expenseCategories: ExpenseCategory[];
  contacts: ShopContact[];
  dailyTodo: {
    dateKey: string;
    items: DailyTodoItem[];
  };
  genericRecords: ShopGenericRecord[];
}): string {
  const payload: FullShopBackupPayload = {
    type: 'kadai_kanakku_full_backup',
    version: 2,
    exportedAt: Date.now(),
    shopName: params.shopName?.trim().slice(0, 80) || undefined,
    profile: params.profile,
    products: params.products,
    entries: params.entries,
    expenseCategories: params.expenseCategories,
    contacts: params.contacts,
    dailyTodo: {
      dateKey: params.dailyTodo.dateKey,
      items: params.dailyTodo.items,
    },
    genericRecords: params.genericRecords,
  };
  return JSON.stringify(payload, null, 2);
}

export interface ParsedFullBackupResult {
  ok: true;
  payload: FullShopBackupPayload;
  hasProfile: boolean;
  hasProducts: boolean;
  hasEntries: boolean;
  hasExpenseCategories: boolean;
  hasContacts: boolean;
  hasDailyTodo: boolean;
}

export interface ParsedFullBackupError {
  ok: false;
  errorKey: 'invalid_json' | 'invalid_format' | 'empty_backup';
}

function sanitizeExpenseCategory(raw: unknown, idx: number, now: number): ExpenseCategory | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const c = raw as Record<string, unknown>;
  const nameTa = typeof c.nameTa === 'string' ? c.nameTa.trim().slice(0, 80) : '';
  const nameEn = typeof c.nameEn === 'string' ? c.nameEn.trim().slice(0, 80) : '';
  if (!nameTa && !nameEn) return null;
  const rawId = typeof c.id === 'string' ? c.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
  return {
    id: rawId || `exp_${now.toString(36)}_${idx}`,
    nameTa: nameTa || nameEn,
    nameEn: nameEn || nameTa,
    sortOrder: typeof c.sortOrder === 'number' && Number.isFinite(c.sortOrder) ? c.sortOrder : idx,
    updatedAt: typeof c.updatedAt === 'number' && Number.isFinite(c.updatedAt) ? c.updatedAt : now,
  };
}

function sanitizeContact(raw: unknown, idx: number, now: number): ShopContact | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const c = raw as Record<string, unknown>;
  const name = typeof c.name === 'string' ? c.name.trim().slice(0, 80) : '';
  const phone = typeof c.phone === 'string' ? c.phone.trim().slice(0, 24) : '';
  if (!name || !phone) return null;
  const rawId = typeof c.id === 'string' ? c.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
  const categoryRaw = typeof c.category === 'string' ? c.category : 'other';
  const category: ContactCategory = VALID_CONTACT_CATEGORIES.has(categoryRaw as ContactCategory)
    ? (categoryRaw as ContactCategory)
    : 'other';

  return {
    id: rawId || `contact_${now.toString(36)}_${idx}`,
    name,
    phone,
    altPhone: typeof c.altPhone === 'string' ? c.altPhone.trim().slice(0, 24) : '',
    category,
    note: typeof c.note === 'string' ? c.note.trim().slice(0, 200) : '',
    pinned: Boolean(c.pinned),
    createdAt: typeof c.createdAt === 'number' && Number.isFinite(c.createdAt) ? c.createdAt : now,
    updatedAt: typeof c.updatedAt === 'number' && Number.isFinite(c.updatedAt) ? c.updatedAt : now,
  };
}

function sanitizeTodo(raw: unknown, idx: number, now: number): DailyTodoItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const item = raw as Record<string, unknown>;
  const text = typeof item.text === 'string' ? item.text.trim().slice(0, 100) : '';
  if (!text) return null;
  const rawId = typeof item.id === 'string' ? item.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
  const id = rawId || `todo_${now.toString(36)}_${idx}`;
  const phase = item.phase === 'close' || id === 'todo_init_3' ? 'close' : 'open';
  return {
    id,
    text,
    done: Boolean(item.done),
    phase,
    createdAt: typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : now,
  };
}

function sanitizeProduct(raw: unknown, idx: number, now: number): MenuItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const p = raw as Record<string, unknown>;
  const nameTa = typeof p.nameTa === 'string' ? p.nameTa.trim().slice(0, 120) : '';
  const nameEn = typeof p.nameEn === 'string' ? p.nameEn.trim().slice(0, 120) : '';
  if (!nameTa && !nameEn) return null;
  const price = typeof p.price === 'number' && Number.isFinite(p.price) && p.price >= 0 ? Math.round(p.price) : 0;
  const rawId = typeof p.id === 'string' ? p.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
  return {
    id: rawId || `prod_${now.toString(36)}_${idx}`,
    nameTa: nameTa || nameEn,
    nameEn: nameEn || nameTa,
    price,
    category: typeof p.category === 'string' && p.category.trim() ? p.category.trim().slice(0, 48) : 'other',
    active: p.active !== false,
    sortOrder: typeof p.sortOrder === 'number' && Number.isFinite(p.sortOrder) ? p.sortOrder : idx,
    updatedAt: typeof p.updatedAt === 'number' && Number.isFinite(p.updatedAt) ? p.updatedAt : now,
  };
}

function sanitizeLedgerEntry(raw: unknown, idx: number, now: number): LedgerEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const e = raw as Record<string, unknown>;
  if (e.type !== 'income' && e.type !== 'expense') return null;
  const amount = typeof e.amount === 'number' && Number.isFinite(e.amount) && e.amount >= 0 ? Math.round(e.amount) : -1;
  if (amount < 0) return null;
  const rawId = typeof e.id === 'string' ? e.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
  const items: BillLineItem[] | undefined = Array.isArray(e.items)
    ? e.items
        .slice(0, 60)
        .filter((li): li is Record<string, unknown> => Boolean(li) && typeof li === 'object')
        .map((li) => ({
          itemId: typeof li.itemId === 'string' ? li.itemId.slice(0, 64) : 'custom',
          nameTa: typeof li.nameTa === 'string' ? li.nameTa.slice(0, 120) : '',
          nameEn: typeof li.nameEn === 'string' ? li.nameEn.slice(0, 120) : '',
          unitPrice:
            typeof li.unitPrice === 'number' && Number.isFinite(li.unitPrice) && li.unitPrice >= 0
              ? li.unitPrice
              : 0,
          qty: typeof li.qty === 'number' && Number.isFinite(li.qty) && li.qty > 0 ? li.qty : 1,
        }))
    : undefined;

  return {
    id: rawId || `tx_${now.toString(36)}_${idx}`,
    type: e.type,
    source: e.source === 'bill' || e.source === 'quick_income' ? e.source : 'expense',
    amount,
    paymentMode: e.paymentMode === 'upi' ? 'upi' : 'cash',
    categoryId: typeof e.categoryId === 'string' && e.categoryId.trim() ? e.categoryId.trim().slice(0, 64) : 'other',
    categoryNameTa: typeof e.categoryNameTa === 'string' ? e.categoryNameTa.trim().slice(0, 100) : '',
    categoryNameEn: typeof e.categoryNameEn === 'string' ? e.categoryNameEn.trim().slice(0, 100) : '',
    items: items && items.length > 0 ? items : undefined,
    note: typeof e.note === 'string' ? e.note.trim().slice(0, 240) : '',
    timestamp: typeof e.timestamp === 'number' && Number.isFinite(e.timestamp) ? e.timestamp : now,
    updatedAt: typeof e.updatedAt === 'number' && Number.isFinite(e.updatedAt) ? e.updatedAt : now,
  };
}

/**
 * Parses and validates any Kadai Kanakku JSON backup:
 * - v2 Full Backup (`kadai_kanakku_full_backup`) with profile, products, entries, categories, contacts, todos, genericRecords
 * - v1 Full Backup (`{ version: 1, profile, products, entries, contacts?, dailyTodo? }`)
 * - Legacy Local Backup (`kadai_kanakku_local_backup`) with contacts & dailyTodo
 */
export function parseFullShopBackupJson(
  rawText: string
): ParsedFullBackupResult | ParsedFullBackupError {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, errorKey: 'invalid_json' };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(trimmed);
  } catch {
    return { ok: false, errorKey: 'invalid_json' };
  }

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errorKey: 'invalid_format' };
  }

  const obj = raw as Record<string, unknown>;

  const hasProfile = Boolean(obj.profile && typeof obj.profile === 'object' && !Array.isArray(obj.profile));
  const hasProductsKey = Array.isArray(obj.products);
  const hasEntriesKey = Array.isArray(obj.entries);
  const hasCategoriesKey = Array.isArray(obj.expenseCategories);
  const hasContactsKey = Array.isArray(obj.contacts);
  const hasDailyTodoKey =
    Boolean(obj.dailyTodo) &&
    typeof obj.dailyTodo === 'object' &&
    !Array.isArray(obj.dailyTodo) &&
    Array.isArray((obj.dailyTodo as Record<string, unknown>).items);
  const hasGenericRecordsKey = Array.isArray(obj.genericRecords);

  if (
    obj.type !== 'kadai_kanakku_full_backup' &&
    obj.type !== 'kadai_kanakku_local_backup' &&
    !hasProfile &&
    !hasProductsKey &&
    !hasEntriesKey &&
    !hasCategoriesKey &&
    !hasContactsKey &&
    !hasDailyTodoKey &&
    !hasGenericRecordsKey
  ) {
    return { ok: false, errorKey: 'invalid_format' };
  }

  const now = Date.now();

  let cleanProfile: ShopProfile | undefined;
  if (hasProfile) {
    const sp = obj.profile as Record<string, unknown>;
    if (typeof sp.shopType === 'string' && sp.shopType.trim().length > 0) {
      cleanProfile = {
        shopType: sp.shopType.trim().slice(0, 40),
        shopNameTa: typeof sp.shopNameTa === 'string' ? sp.shopNameTa.trim().slice(0, 120) : '',
        shopNameEn: typeof sp.shopNameEn === 'string' ? sp.shopNameEn.trim().slice(0, 120) : '',
        defaultPaymentMode: sp.defaultPaymentMode === 'upi' ? 'upi' : 'cash',
        autoSync: sp.autoSync !== false,
        logoDataUrl: isValidLogoDataUrl(sp.logoDataUrl) ? sp.logoDataUrl : undefined,
        iconPreset: sp.iconPreset ? sanitizeIconPreset(sp.iconPreset) : undefined,
        iconColor: typeof sp.iconColor === 'string' ? sanitizeIconColor(sp.iconColor) : undefined,
        mobileAppIcon: sp.mobileAppIcon ? sanitizeMobileAppIcon(sp.mobileAppIcon) : undefined,
        updatedAt: typeof sp.updatedAt === 'number' && Number.isFinite(sp.updatedAt) ? sp.updatedAt : now,
      };
    }
  }

  const cleanProducts: MenuItem[] = [];
  if (Array.isArray(obj.products)) {
    for (const entry of obj.products.slice(0, MAX_PRODUCTS_IMPORT)) {
      const p = sanitizeProduct(entry, cleanProducts.length, now);
      if (p) cleanProducts.push(p);
    }
  }

  const cleanEntries: LedgerEntry[] = [];
  if (Array.isArray(obj.entries)) {
    for (const entry of obj.entries.slice(0, MAX_ENTRIES_IMPORT)) {
      const e = sanitizeLedgerEntry(entry, cleanEntries.length, now);
      if (e) cleanEntries.push(e);
    }
  }

  const categoriesMap = new Map<string, ExpenseCategory>();
  const contactsMap = new Map<string, ShopContact>();
  const todosMap = new Map<string, DailyTodoItem>();
  let dateKey = new Date().toISOString().slice(0, 10);

  if (Array.isArray(obj.expenseCategories)) {
    for (const entry of obj.expenseCategories.slice(0, MAX_EXPENSE_CATEGORIES_IMPORT)) {
      const c = sanitizeExpenseCategory(entry, categoriesMap.size, now);
      if (c) categoriesMap.set(c.id, c);
    }
  }

  if (Array.isArray(obj.contacts)) {
    for (const entry of obj.contacts.slice(0, MAX_CONTACTS_IMPORT)) {
      const c = sanitizeContact(entry, contactsMap.size, now);
      if (c) contactsMap.set(c.id, c);
    }
  }

  if (obj.dailyTodo && typeof obj.dailyTodo === 'object' && !Array.isArray(obj.dailyTodo)) {
    const dt = obj.dailyTodo as Record<string, unknown>;
    if (typeof dt.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dt.dateKey)) {
      dateKey = dt.dateKey;
    }
    if (Array.isArray(dt.items)) {
      for (const entry of dt.items.slice(0, MAX_TODOS_IMPORT)) {
        const item = sanitizeTodo(entry, todosMap.size, now);
        if (item) todosMap.set(item.id, item);
      }
    }
  }

  // Also absorb genericRecords array if present in the backup
  if (Array.isArray(obj.genericRecords)) {
    for (const rawRec of obj.genericRecords.slice(0, 1000)) {
      if (!rawRec || typeof rawRec !== 'object' || Array.isArray(rawRec)) continue;
      const rec = rawRec as Record<string, unknown>;
      const data =
        rec.data && typeof rec.data === 'object' && !Array.isArray(rec.data)
          ? (rec.data as Record<string, unknown>)
          : null;
      if (!data) continue;
      const merged = { ...data, id: typeof rec.id === 'string' ? rec.id : data.id };
      if (rec.kind === 'expense_category' && !categoriesMap.has(String(merged.id || ''))) {
        const c = sanitizeExpenseCategory(merged, categoriesMap.size, now);
        if (c) categoriesMap.set(c.id, c);
      } else if (rec.kind === 'contact' && !contactsMap.has(String(merged.id || ''))) {
        const c = sanitizeContact(merged, contactsMap.size, now);
        if (c) contactsMap.set(c.id, c);
      } else if (rec.kind === 'todo' && !todosMap.has(String(merged.id || ''))) {
        const item = sanitizeTodo(merged, todosMap.size, now);
        if (item) todosMap.set(item.id, item);
      }
    }
  }

  const cleanCategories = Array.from(categoriesMap.values());
  const cleanContacts = Array.from(contactsMap.values());
  const cleanTodos = Array.from(todosMap.values());

  if (
    !cleanProfile &&
    cleanProducts.length === 0 &&
    cleanEntries.length === 0 &&
    cleanCategories.length === 0 &&
    cleanContacts.length === 0 &&
    cleanTodos.length === 0
  ) {
    return { ok: false, errorKey: 'empty_backup' };
  }

  const exportedAt =
    typeof obj.exportedAt === 'number' && Number.isFinite(obj.exportedAt) ? obj.exportedAt : now;

  const genericRecords: ShopGenericRecord[] = [
    ...cleanCategories.map((c) => ({
      id: c.id,
      kind: 'expense_category' as const,
      updatedAt: c.updatedAt || now,
      data: c as unknown as Record<string, unknown>,
    })),
    ...cleanTodos.map((item) => ({
      id: item.id,
      kind: 'todo' as const,
      updatedAt: item.createdAt || now,
      data: { ...item, dateKey } as unknown as Record<string, unknown>,
    })),
    ...cleanContacts.map((c) => ({
      id: c.id,
      kind: 'contact' as const,
      updatedAt: c.updatedAt || now,
      data: c as unknown as Record<string, unknown>,
    })),
  ];

  return {
    ok: true,
    hasProfile: Boolean(cleanProfile),
    hasProducts: hasProductsKey,
    hasEntries: hasEntriesKey,
    hasExpenseCategories: hasCategoriesKey || cleanCategories.length > 0,
    hasContacts: hasContactsKey || cleanContacts.length > 0,
    hasDailyTodo: hasDailyTodoKey || cleanTodos.length > 0,
    payload: {
      type: 'kadai_kanakku_full_backup',
      version: 2,
      exportedAt,
      shopName: typeof obj.shopName === 'string' ? obj.shopName.trim().slice(0, 80) : undefined,
      profile: cleanProfile,
      products: cleanProducts,
      entries: cleanEntries,
      expenseCategories: cleanCategories,
      contacts: cleanContacts,
      dailyTodo: {
        dateKey,
        items: cleanTodos,
      },
      genericRecords,
    },
  };
}
