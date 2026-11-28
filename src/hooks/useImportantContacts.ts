import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { ContactCategory, ShopContact } from '../types/shop';

function buildContactsStorageKey(shopId: string): string {
  const safe = shopId.replace(/[^a-zA-Z0-9_-]/g, '') || 'default';
  return `kadai_kanakku_${safe}_contacts_v1`;
}

const VALID_CATEGORIES = new Set<ContactCategory>([
  'supplier',
  'delivery',
  'service',
  'staff',
  'customer',
  'other',
]);

export function normalizeContactCategory(raw: unknown): ContactCategory {
  if (typeof raw === 'string' && VALID_CATEGORIES.has(raw as ContactCategory)) {
    return raw as ContactCategory;
  }
  return 'other';
}

function loadShopContacts(shopId: string): ShopContact[] {
  const key = buildContactsStorageKey(shopId);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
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
  } catch {
    return [];
  }
}

function saveShopContacts(shopId: string, contacts: ShopContact[]): void {
  try {
    localStorage.setItem(buildContactsStorageKey(shopId), JSON.stringify(contacts));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export interface ContactInput {
  name: string;
  phone: string;
  altPhone?: string;
  category: ContactCategory;
  note?: string;
  pinned?: boolean;
}

/**
 * Strictly localStorage-backed per-shop important contacts directory.
 * Intentionally excluded from Upstash cloud sync.
 */
export function useImportantContacts(shopId: string) {
  const loadedShopRef = useRef<string>(shopId);
  const [contacts, setContacts] = useState<ShopContact[]>(() => loadShopContacts(shopId));

  useEffect(() => {
    if (loadedShopRef.current === shopId) return;
    loadedShopRef.current = shopId;
    setContacts(loadShopContacts(shopId));
  }, [shopId]);

  useEffect(() => {
    if (!shopId || shopId === 'guest') return;
    saveShopContacts(shopId, contacts);
  }, [shopId, contacts]);

  const addContact = useCallback((input: ContactInput): ShopContact | null => {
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
    setContacts((prev) => [created, ...prev]);
    return created;
  }, []);

  const updateContact = useCallback((id: string, patch: Partial<ContactInput>) => {
    const now = Date.now();
    setContacts((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const nextName = patch.name !== undefined ? patch.name.trim().slice(0, 80) : c.name;
        const nextPhone = patch.phone !== undefined ? patch.phone.trim().slice(0, 24) : c.phone;
        if (!nextName || !nextPhone) return c;
        return {
          ...c,
          name: nextName,
          phone: nextPhone,
          altPhone:
            patch.altPhone !== undefined ? patch.altPhone.trim().slice(0, 24) : c.altPhone,
          category:
            patch.category !== undefined ? normalizeContactCategory(patch.category) : c.category,
          note: patch.note !== undefined ? patch.note.trim().slice(0, 200) : c.note,
          pinned: patch.pinned !== undefined ? Boolean(patch.pinned) : c.pinned,
          updatedAt: now,
        };
      })
    );
  }, []);

  const togglePin = useCallback((id: string) => {
    setContacts((prev) =>
      prev.map((c) => (c.id === id ? { ...c, pinned: !c.pinned, updatedAt: Date.now() } : c))
    );
  }, []);

  const deleteContact = useCallback((id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const importContacts = useCallback(
    (incoming: ShopContact[], mode: 'merge' | 'replace') => {
      if (mode === 'replace') {
        setContacts(incoming);
        return;
      }
      setContacts((prev) => {
        const byId = new Map<string, ShopContact>();
        const phoneKeys = new Set<string>();
        for (const existing of prev) {
          byId.set(existing.id, existing);
          phoneKeys.add(`${existing.name.toLowerCase()}::${existing.phone.replace(/\D/g, '')}`);
        }
        for (const item of incoming) {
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
        return Array.from(byId.values());
      });
    },
    []
  );

  const sortedContacts = useMemo(() => {
    return [...contacts].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
  }, [contacts]);

  return {
    contacts: sortedContacts,
    rawContacts: contacts,
    addContact,
    updateContact,
    togglePin,
    deleteContact,
    importContacts,
  };
}
