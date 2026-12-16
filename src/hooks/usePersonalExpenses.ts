import { useState, useEffect, useCallback } from 'react';
import type {
  PaymentMode,
  PersonalExpenseCategory,
  PersonalExpenseEntry,
} from '../types/shop';

const ENTRIES_KEY_PREFIX = 'kadai_kanakku_personal_exp_v1_';
const CATS_KEY_PREFIX = 'kadai_kanakku_personal_cats_v1_';

export const DEFAULT_PERSONAL_CATEGORIES: PersonalExpenseCategory[] = [
  {
    id: 'pcat_home',
    nameTa: 'வீடு & மளிகை',
    nameEn: 'Home & Groceries',
    isDefault: true,
    createdAt: 0,
  },
  {
    id: 'pcat_medical',
    nameTa: 'மருத்துவம்',
    nameEn: 'Medical',
    isDefault: true,
    createdAt: 0,
  },
  {
    id: 'pcat_travel',
    nameTa: 'பயணம் & பெட்ரோல்',
    nameEn: 'Travel & Fuel',
    isDefault: true,
    createdAt: 0,
  },
  {
    id: 'pcat_food',
    nameTa: 'உணவு & டீ',
    nameEn: 'Food & Tea',
    isDefault: true,
    createdAt: 0,
  },
  {
    id: 'pcat_bills',
    nameTa: 'ரீசார்ஜ் & பில்',
    nameEn: 'Recharge & Bills',
    isDefault: true,
    createdAt: 0,
  },
  {
    id: 'pcat_family',
    nameTa: 'குடும்ப செலவு',
    nameEn: 'Family',
    isDefault: true,
    createdAt: 0,
  },
  {
    id: 'pcat_other',
    nameTa: 'மற்றவை',
    nameEn: 'Other',
    isDefault: true,
    createdAt: 0,
  },
];

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota / storage issues
  }
}

function sanitizeEntries(raw: unknown): PersonalExpenseEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is PersonalExpenseEntry => {
      return (
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as PersonalExpenseEntry).id === 'string' &&
        typeof (item as PersonalExpenseEntry).amount === 'number' &&
        Number.isFinite((item as PersonalExpenseEntry).amount) &&
        (item as PersonalExpenseEntry).amount > 0 &&
        typeof (item as PersonalExpenseEntry).timestamp === 'number'
      );
    })
    .map((item): PersonalExpenseEntry => ({
      id: item.id,
      amount: Math.round(item.amount * 100) / 100,
      categoryId: item.categoryId || 'pcat_other',
      categoryNameTa: item.categoryNameTa || 'மற்றவை',
      categoryNameEn: item.categoryNameEn || 'Other',
      paymentMode: item.paymentMode === 'upi' ? 'upi' : 'cash',
      note: typeof item.note === 'string' ? item.note : '',
      timestamp: item.timestamp,
      updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : item.timestamp,
    }))
    .sort((a, b) => b.timestamp - a.timestamp);
}

function sanitizeCategories(raw: unknown): PersonalExpenseCategory[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [...DEFAULT_PERSONAL_CATEGORIES];
  }
  const clean = raw.filter((item): item is PersonalExpenseCategory => {
    return (
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as PersonalExpenseCategory).id === 'string' &&
      (typeof (item as PersonalExpenseCategory).nameTa === 'string' ||
        typeof (item as PersonalExpenseCategory).nameEn === 'string')
    );
  });
  return clean.length > 0 ? clean : [...DEFAULT_PERSONAL_CATEGORIES];
}

export function usePersonalExpenses(userId: string | null) {
  const [entries, setEntries] = useState<PersonalExpenseEntry[]>(() =>
    userId ? sanitizeEntries(readJson(`${ENTRIES_KEY_PREFIX}${userId}`, [])) : []
  );
  const [categories, setCategories] = useState<PersonalExpenseCategory[]>(() =>
    userId
      ? sanitizeCategories(readJson(`${CATS_KEY_PREFIX}${userId}`, DEFAULT_PERSONAL_CATEGORIES))
      : [...DEFAULT_PERSONAL_CATEGORIES]
  );

  useEffect(() => {
    if (!userId) {
      setEntries([]);
      setCategories([...DEFAULT_PERSONAL_CATEGORIES]);
      return;
    }
    setEntries(sanitizeEntries(readJson(`${ENTRIES_KEY_PREFIX}${userId}`, [])));
    setCategories(
      sanitizeCategories(readJson(`${CATS_KEY_PREFIX}${userId}`, DEFAULT_PERSONAL_CATEGORIES))
    );
  }, [userId]);

  const persistEntries = useCallback(
    (next: PersonalExpenseEntry[]) => {
      const sorted = [...next].sort((a, b) => b.timestamp - a.timestamp);
      setEntries(sorted);
      if (userId) {
        writeJson(`${ENTRIES_KEY_PREFIX}${userId}`, sorted);
      }
      return sorted;
    },
    [userId]
  );

  const persistCategories = useCallback(
    (next: PersonalExpenseCategory[]) => {
      const safe = next.length > 0 ? next : [...DEFAULT_PERSONAL_CATEGORIES];
      setCategories(safe);
      if (userId) {
        writeJson(`${CATS_KEY_PREFIX}${userId}`, safe);
      }
      return safe;
    },
    [userId]
  );

  const addEntry = useCallback(
    (params: {
      amount: number;
      categoryId: string;
      categoryNameTa: string;
      categoryNameEn: string;
      paymentMode: PaymentMode;
      note?: string;
      timestamp?: number;
    }): PersonalExpenseEntry | null => {
      if (!Number.isFinite(params.amount) || params.amount <= 0) return null;
      const now = Date.now();
      const entryTime =
        typeof params.timestamp === 'number' && Number.isFinite(params.timestamp)
          ? params.timestamp
          : now;
      const entry: PersonalExpenseEntry = {
        id: createId('pexp'),
        amount: Math.round(params.amount * 100) / 100,
        categoryId: params.categoryId || 'pcat_other',
        categoryNameTa: params.categoryNameTa || params.categoryNameEn || 'மற்றவை',
        categoryNameEn: params.categoryNameEn || params.categoryNameTa || 'Other',
        paymentMode: params.paymentMode === 'upi' ? 'upi' : 'cash',
        note: (params.note || '').trim(),
        timestamp: entryTime,
        updatedAt: now,
      };
      persistEntries([entry, ...entries]);
      return entry;
    },
    [entries, persistEntries]
  );

  const updateEntry = useCallback(
    (
      entryId: string,
      patch: {
        amount: number;
        categoryId: string;
        categoryNameTa: string;
        categoryNameEn: string;
        paymentMode: PaymentMode;
        note?: string;
        timestamp: number;
      }
    ): PersonalExpenseEntry | null => {
      if (!Number.isFinite(patch.amount) || patch.amount <= 0) return null;
      let updated: PersonalExpenseEntry | null = null;
      const now = Date.now();
      const next = entries.map((item) => {
        if (item.id !== entryId) return item;
        updated = {
          ...item,
          amount: Math.round(patch.amount * 100) / 100,
          categoryId: patch.categoryId || item.categoryId,
          categoryNameTa: patch.categoryNameTa || patch.categoryNameEn || item.categoryNameTa,
          categoryNameEn: patch.categoryNameEn || patch.categoryNameTa || item.categoryNameEn,
          paymentMode: patch.paymentMode === 'upi' ? 'upi' : 'cash',
          note: (patch.note || '').trim(),
          timestamp: Number.isFinite(patch.timestamp) ? patch.timestamp : item.timestamp,
          updatedAt: now,
        };
        return updated;
      });
      if (updated) {
        persistEntries(next);
      }
      return updated;
    },
    [entries, persistEntries]
  );

  const deleteEntry = useCallback(
    (entryId: string) => {
      persistEntries(entries.filter((item) => item.id !== entryId));
    },
    [entries, persistEntries]
  );

  const addCategory = useCallback(
    (input: { nameTa: string; nameEn: string }): PersonalExpenseCategory | null => {
      const ta = input.nameTa.trim();
      const en = input.nameEn.trim();
      if (!ta && !en) return null;
      const created: PersonalExpenseCategory = {
        id: createId('pcat'),
        nameTa: ta || en,
        nameEn: en || ta,
        isDefault: false,
        createdAt: Date.now(),
      };
      persistCategories([...categories, created]);
      return created;
    },
    [categories, persistCategories]
  );

  const deleteCategory = useCallback(
    (catId: string) => {
      const remaining = categories.filter((c) => c.id !== catId);
      if (remaining.length === 0) return;
      persistCategories(remaining);
    },
    [categories, persistCategories]
  );

  const resetCategoriesToDefault = useCallback(() => {
    persistCategories([...DEFAULT_PERSONAL_CATEGORIES]);
  }, [persistCategories]);

  return {
    entries,
    categories,
    addEntry,
    updateEntry,
    deleteEntry,
    addCategory,
    deleteCategory,
    resetCategoriesToDefault,
  };
}
