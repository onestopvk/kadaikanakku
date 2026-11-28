import type {
  ContactCategory,
  DailyTodoItem,
  NonCloudBackupPayload,
  ShopContact,
} from '../types/shop';

const VALID_CONTACT_CATEGORIES = new Set<ContactCategory>([
  'supplier',
  'delivery',
  'service',
  'staff',
  'customer',
  'other',
]);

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

export function buildNonCloudBackupJson(params: {
  shopName?: string;
  contacts: ShopContact[];
  dailyTodo: {
    dateKey: string;
    items: DailyTodoItem[];
  };
}): string {
  const payload: NonCloudBackupPayload = {
    type: 'kadai_kanakku_local_backup',
    version: 1,
    exportedAt: Date.now(),
    shopName: params.shopName?.trim().slice(0, 80) || undefined,
    contacts: params.contacts,
    dailyTodo: {
      dateKey: params.dailyTodo.dateKey,
      items: params.dailyTodo.items,
    },
  };
  return JSON.stringify(payload, null, 2);
}

export interface ParsedNonCloudBackupResult {
  ok: true;
  payload: NonCloudBackupPayload;
}

export interface ParsedNonCloudBackupError {
  ok: false;
  errorKey: 'invalid_json' | 'invalid_format' | 'empty_backup';
}

export function parseNonCloudBackupJson(
  rawText: string
): ParsedNonCloudBackupResult | ParsedNonCloudBackupError {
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

  // Validate recognizable backup structure
  const hasContactsKey = Array.isArray(obj.contacts);
  const hasDailyTodoKey =
    Boolean(obj.dailyTodo) &&
    typeof obj.dailyTodo === 'object' &&
    !Array.isArray(obj.dailyTodo) &&
    Array.isArray((obj.dailyTodo as Record<string, unknown>).items);

  if (
    obj.type !== 'kadai_kanakku_local_backup' &&
    !hasContactsKey &&
    !hasDailyTodoKey
  ) {
    return { ok: false, errorKey: 'invalid_format' };
  }

  const now = Date.now();
  const cleanContacts: ShopContact[] = [];

  if (Array.isArray(obj.contacts)) {
    for (const entry of obj.contacts.slice(0, MAX_CONTACTS_IMPORT)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const c = entry as Record<string, unknown>;
      const name = typeof c.name === 'string' ? c.name.trim().slice(0, 80) : '';
      const phone = typeof c.phone === 'string' ? c.phone.trim().slice(0, 24) : '';
      if (!name || !phone) continue;

      const id =
        typeof c.id === 'string' && c.id.trim().length > 0
          ? c.id.trim().slice(0, 80)
          : `contact_${now.toString(36)}_${cleanContacts.length}`;
      const categoryRaw = typeof c.category === 'string' ? c.category : 'other';
      const category: ContactCategory = VALID_CONTACT_CATEGORIES.has(
        categoryRaw as ContactCategory
      )
        ? (categoryRaw as ContactCategory)
        : 'other';

      cleanContacts.push({
        id,
        name,
        phone,
        altPhone: typeof c.altPhone === 'string' ? c.altPhone.trim().slice(0, 24) : '',
        category,
        note: typeof c.note === 'string' ? c.note.trim().slice(0, 200) : '',
        pinned: Boolean(c.pinned),
        createdAt:
          typeof c.createdAt === 'number' && Number.isFinite(c.createdAt) ? c.createdAt : now,
        updatedAt:
          typeof c.updatedAt === 'number' && Number.isFinite(c.updatedAt) ? c.updatedAt : now,
      });
    }
  }

  const cleanTodos: DailyTodoItem[] = [];
  let dateKey = new Date().toISOString().slice(0, 10);

  if (obj.dailyTodo && typeof obj.dailyTodo === 'object' && !Array.isArray(obj.dailyTodo)) {
    const dt = obj.dailyTodo as Record<string, unknown>;
    if (typeof dt.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dt.dateKey)) {
      dateKey = dt.dateKey;
    }
    if (Array.isArray(dt.items)) {
      for (const entry of dt.items.slice(0, MAX_TODOS_IMPORT)) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const item = entry as Record<string, unknown>;
        const text = typeof item.text === 'string' ? item.text.trim().slice(0, 100) : '';
        if (!text) continue;
        const id =
          typeof item.id === 'string' && item.id.trim().length > 0
            ? item.id.trim().slice(0, 80)
            : `todo_${now.toString(36)}_${cleanTodos.length}`;
        const phase =
          item.phase === 'close' || id === 'todo_init_3' ? 'close' : 'open';
        cleanTodos.push({
          id,
          text,
          done: Boolean(item.done),
          phase,
          createdAt:
            typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
              ? item.createdAt
              : now,
        });
      }
    }
  }

  if (cleanContacts.length === 0 && cleanTodos.length === 0) {
    return { ok: false, errorKey: 'empty_backup' };
  }

  const exportedAt =
    typeof obj.exportedAt === 'number' && Number.isFinite(obj.exportedAt)
      ? obj.exportedAt
      : now;

  return {
    ok: true,
    payload: {
      type: 'kadai_kanakku_local_backup',
      version: 1,
      exportedAt,
      shopName: typeof obj.shopName === 'string' ? obj.shopName.trim().slice(0, 80) : undefined,
      contacts: cleanContacts,
      dailyTodo: {
        dateKey,
        items: cleanTodos,
      },
    },
  };
}
