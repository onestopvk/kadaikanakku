import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type {
  BillLineItem,
  FullShopBackupPayload,
  Language,
  LedgerEntry,
  MenuItem,
  PaymentMode,
  ShopGenericRecord,
  ShopPresetTemplate,
  ShopProfile,
  ShopType,
  SyncStatusInfo,
} from '../types/shop';
import { createMenuItemsFromPreset, SHOP_PRESETS } from '../data/presets';
import { apiRequest, emitUpstashError, uiLog } from '../utils/api';
import { buildFullShopBackupJson, parseFullShopBackupJson } from '../utils/localBackup';
import { useShopGenericTable } from './useShopGenericTable';

const LANG_STORAGE_KEY = 'kadai_kanakku_lang_v1';

function buildShopKeys(shopId: string) {
  const safe = shopId.replace(/[^a-zA-Z0-9_-]/g, '') || 'default';
  return {
    profile: `kadai_kanakku_${safe}_profile_v2`,
    products: `kadai_kanakku_${safe}_products_v2`,
    entries: `kadai_kanakku_${safe}_entries_v2`,
    pendingDeletes: `kadai_kanakku_${safe}_pending_deletes_v2`,
    dirtyIds: `kadai_kanakku_${safe}_dirty_ids_v2`,
    lastSyncedAt: `kadai_kanakku_${safe}_last_synced_v2`,
  };
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors cleanly
  }
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function resolveShopType(
  raw: string | undefined,
  presetsMap: Record<string, ShopPresetTemplate>
): ShopType {
  if (raw && presetsMap[raw]) return raw;
  if (raw && SHOP_PRESETS[raw]) return raw;
  return Object.keys(presetsMap)[0] || 'pakoda_soup';
}

function createInitialProfile(
  shopName: string | undefined,
  shopTypeRaw: string | undefined,
  presetsMap: Record<string, ShopPresetTemplate>
): ShopProfile {
  const shopType = resolveShopType(shopTypeRaw, presetsMap);
  const preset = presetsMap[shopType] || SHOP_PRESETS[shopType] || SHOP_PRESETS.pakoda_soup;
  const cleanName = shopName?.trim();
  return {
    shopType,
    shopNameTa: cleanName || preset.defaultShopNameTa,
    shopNameEn: cleanName || preset.defaultShopNameEn,
    defaultPaymentMode: 'cash',
    autoSync: true,
    updatedAt: Date.now(),
  };
}

export interface ShopStoreOptions {
  token: string | null;
  shopId: string;
  shopName?: string;
  shopType?: string;
  canManageCatalog: boolean;
  presetsMap?: Record<string, ShopPresetTemplate>;
}

export function useShopStore({
  token,
  shopId,
  shopName,
  shopType,
  canManageCatalog,
  presetsMap = SHOP_PRESETS,
}: ShopStoreOptions) {
  const keys = useMemo(() => buildShopKeys(shopId), [shopId]);
  const loadedShopRef = useRef<string>(shopId);

  const [lang, setLang] = useState<Language>(() => readStorage<Language>(LANG_STORAGE_KEY, 'ta'));

  const [profile, setProfile] = useState<ShopProfile>(() =>
    readStorage<ShopProfile>(keys.profile, createInitialProfile(shopName, shopType, presetsMap))
  );

  const [products, setProducts] = useState<MenuItem[]>(() => {
    const saved = readStorage<MenuItem[] | null>(keys.products, null);
    if (saved && Array.isArray(saved)) return saved;
    return createMenuItemsFromPreset(resolveShopType(shopType, presetsMap), presetsMap);
  });

  const [entries, setEntries] = useState<LedgerEntry[]>(() =>
    readStorage<LedgerEntry[]>(keys.entries, [])
  );

  const [pendingDeletes, setPendingDeletes] = useState<string[]>(() =>
    readStorage<string[]>(keys.pendingDeletes, [])
  );

  const [dirtyIds, setDirtyIds] = useState<string[]>(() =>
    readStorage<string[]>(keys.dirtyIds, [])
  );

  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(() =>
    readStorage<number | null>(keys.lastSyncedAt, null)
  );

  const [syncInfo, setSyncInfo] = useState<SyncStatusInfo>({
    configured: false,
    namespace: 'kadai-kanakku',
    vectorCount: 0,
    dimension: 0,
    embeddingModel: null,
    similarityFunction: null,
  });

  const [syncBusy, setSyncBusy] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const currentPreset = useMemo(
    () =>
      presetsMap[profile.shopType] ||
      SHOP_PRESETS[profile.shopType] ||
      Object.values(presetsMap)[0] ||
      SHOP_PRESETS.pakoda_soup,
    [profile.shopType, presetsMap]
  );

  const markDirty = useCallback((id: string) => {
    setDirtyIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  // Quiet background sync for generic table records (todos, expense categories, contacts)
  const handleGenericRecordUpsert = useCallback(
    (record: ShopGenericRecord) => {
      const dirtyKey = `gen:${record.kind}:${record.id}`;
      markDirty(dirtyKey);
      setPendingDeletes((prev) => prev.filter((id) => id !== dirtyKey));

      if (!token || !syncInfo.configured || !profile.autoSync) return;
      if (
        (record.kind === 'contact' || record.kind === 'product_category') &&
        !canManageCatalog
      ) return;

      void apiRequest('/api/sync/push', {
        method: 'POST',
        body: { genericRecords: [record] },
        adminToken: token,
      })
        .then(() => {
          setDirtyIds((prev) => prev.filter((id) => id !== dirtyKey));
          setLastSyncedAt(Date.now());
        })
        .catch(() => {
          // Remains queued in dirtyIds for next manual/auto sync
        });
    },
    [token, syncInfo.configured, profile.autoSync, canManageCatalog, markDirty]
  );

  const handleGenericRecordDelete = useCallback(
    (deleteKey: string) => {
      setDirtyIds((prev) => prev.filter((id) => id !== deleteKey));
      setPendingDeletes((prev) => (prev.includes(deleteKey) ? prev : [...prev, deleteKey]));

      if (!token || !syncInfo.configured || !profile.autoSync) return;
      if (!canManageCatalog && !deleteKey.startsWith('gen:todo:')) return;

      void apiRequest('/api/sync/push', {
        method: 'POST',
        body: { deletedIds: [deleteKey] },
        adminToken: token,
      })
        .then(() => {
          setPendingDeletes((prev) => prev.filter((id) => id !== deleteKey));
          setLastSyncedAt(Date.now());
        })
        .catch(() => {
          // Remains queued in pendingDeletes for next sync
        });
    },
    [token, syncInfo.configured, profile.autoSync, canManageCatalog]
  );

  // Single unified generic table for expense categories, daily todos, and contacts
  const genericTable = useShopGenericTable({
    shopId,
    lang,
    defaultExpenseCategories: currentPreset.expenseCategories,
    defaultProductCategories: currentPreset.categories,
    onRecordUpsert: handleGenericRecordUpsert,
    onRecordDelete: handleGenericRecordDelete,
  });

  // Reload isolated shop state whenever authenticated shopId switches
  useEffect(() => {
    if (loadedShopRef.current === shopId) return;
    loadedShopRef.current = shopId;

    const nextKeys = buildShopKeys(shopId);
    const nextProfile = readStorage<ShopProfile>(
      nextKeys.profile,
      createInitialProfile(shopName, shopType, presetsMap)
    );
    const nextProducts = readStorage<MenuItem[] | null>(nextKeys.products, null);
    setProfile(nextProfile);
    setProducts(
      nextProducts && Array.isArray(nextProducts)
        ? nextProducts
        : createMenuItemsFromPreset(resolveShopType(shopType, presetsMap), presetsMap)
    );
    setEntries(readStorage<LedgerEntry[]>(nextKeys.entries, []));
    setPendingDeletes(readStorage<string[]>(nextKeys.pendingDeletes, []));
    setDirtyIds(readStorage<string[]>(nextKeys.dirtyIds, []));
    setLastSyncedAt(readStorage<number | null>(nextKeys.lastSyncedAt, null));
    setSyncMessage(null);
  }, [shopId, shopName, shopType, presetsMap]);

  // Persist every change immediately to shop-scoped localStorage
  useEffect(() => writeStorage(LANG_STORAGE_KEY, lang), [lang]);
  useEffect(() => writeStorage(keys.profile, profile), [keys.profile, profile]);
  useEffect(() => writeStorage(keys.products, products), [keys.products, products]);
  useEffect(() => writeStorage(keys.entries, entries), [keys.entries, entries]);
  useEffect(() => writeStorage(keys.pendingDeletes, pendingDeletes), [keys.pendingDeletes, pendingDeletes]);
  useEffect(() => writeStorage(keys.dirtyIds, dirtyIds), [keys.dirtyIds, dirtyIds]);
  useEffect(() => writeStorage(keys.lastSyncedAt, lastSyncedAt), [keys.lastSyncedAt, lastSyncedAt]);

  const refreshSyncStatus = useCallback(async () => {
    try {
      const info = await apiRequest<SyncStatusInfo>('/api/sync/status');
      setSyncInfo(info);
      uiLog('info', 'sync', 'Upstash status refreshed', {
        configured: info.configured,
        namespace: info.namespace,
        vectorCount: info.vectorCount,
        dimension: info.dimension,
      });
      return info;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Upstash Vector';
      uiLog('error', 'sync', 'Upstash status check failed', { error: msg });
      setSyncInfo((prev) => ({
        ...prev,
        error: msg,
      }));
      return null;
    }
  }, []);

  useEffect(() => {
    void refreshSyncStatus();
  }, [refreshSyncStatus]);

  // Quick background push for individual counter entries when autoSync is active
  const pushEntryQuietly = useCallback(
    async (entry: LedgerEntry) => {
      if (!token || !syncInfo.configured || !profile.autoSync) return;
      try {
        uiLog('info', 'sync', 'Auto-syncing entry to Upstash', {
          entryId: entry.id,
          type: entry.type,
          amount: entry.amount,
        });
        await apiRequest('/api/sync/push', {
          method: 'POST',
          body: { entries: [entry] },
          adminToken: token,
        });
        setDirtyIds((prev) => prev.filter((id) => id !== `tx:${entry.id}`));
        setLastSyncedAt(Date.now());
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Cloud sync failed';
        uiLog('error', 'sync', 'Auto-sync to Upstash failed (saved locally)', {
          entryId: entry.id,
          error: msg,
        });
        const userMsg =
          lang === 'ta'
            ? 'தானியங்கி சின்க் தோல்வி (தரவு சாதனத்தில் சேமிக்கப்பட்டது)'
            : 'Auto-sync failed (saved safely on this device)';
        setSyncMessage(userMsg);
        emitUpstashError(userMsg, { operation: 'auto_sync' });
      }
    },
    [token, syncInfo.configured, profile.autoSync, lang]
  );

  // Add a bill income entry
  const saveBill = useCallback(
    (
      items: BillLineItem[],
      paymentMode: PaymentMode,
      note = '',
      timestamp?: number
    ): LedgerEntry => {
      const total = items.reduce((sum, li) => sum + li.unitPrice * li.qty, 0);
      const now = Date.now();
      const entryTs =
        typeof timestamp === 'number' && Number.isFinite(timestamp) && timestamp > 0
          ? Math.min(timestamp, now)
          : now;
      const entry: LedgerEntry = {
        id: makeId('bill'),
        type: 'income',
        source: 'bill',
        amount: total,
        paymentMode,
        categoryId: 'bill_sale',
        categoryNameTa: 'பில் விற்பனை',
        categoryNameEn: 'Bill Sale',
        items,
        note: note.trim(),
        timestamp: entryTs,
        updatedAt: now,
      };
      setEntries((prev) => [entry, ...prev].sort((a, b) => b.timestamp - a.timestamp));
      markDirty(`tx:${entry.id}`);
      void pushEntryQuietly(entry);
      return entry;
    },
    [markDirty, pushEntryQuietly]
  );

  // Add a quick expense or misc income entry
  const addLedgerEntry = useCallback(
    (params: {
      type: 'income' | 'expense';
      amount: number;
      paymentMode: PaymentMode;
      categoryId: string;
      categoryNameTa: string;
      categoryNameEn: string;
      note?: string;
      timestamp?: number;
    }): LedgerEntry => {
      const now = Date.now();
      const entryTs =
        typeof params.timestamp === 'number' &&
        Number.isFinite(params.timestamp) &&
        params.timestamp > 0
          ? Math.min(params.timestamp, now)
          : now;
      const entry: LedgerEntry = {
        id: makeId(params.type === 'income' ? 'inc' : 'exp'),
        type: params.type,
        source: params.type === 'income' ? 'quick_income' : 'expense',
        amount: params.amount,
        paymentMode: params.paymentMode,
        categoryId: params.categoryId,
        categoryNameTa: params.categoryNameTa,
        categoryNameEn: params.categoryNameEn,
        note: (params.note || '').trim(),
        timestamp: entryTs,
        updatedAt: now,
      };
      setEntries((prev) => [entry, ...prev].sort((a, b) => b.timestamp - a.timestamp));
      markDirty(`tx:${entry.id}`);
      void pushEntryQuietly(entry);
      return entry;
    },
    [markDirty, pushEntryQuietly]
  );

  const deleteEntry = useCallback(
    (entryId: string) => {
      setEntries((prev) => prev.filter((e) => e.id !== entryId));
      setDirtyIds((prev) => prev.filter((id) => id !== `tx:${entryId}`));
      setPendingDeletes((prev) =>
        prev.includes(`tx:${entryId}`) ? prev : [...prev, `tx:${entryId}`]
      );
      if (token && syncInfo.configured && profile.autoSync) {
        void apiRequest('/api/sync/push', {
          method: 'POST',
          body: { deletedIds: [`tx:${entryId}`] },
          adminToken: token,
        })
          .then(() => {
            setPendingDeletes((prev) => prev.filter((id) => id !== `tx:${entryId}`));
          })
          .catch(() => {});
      }
    },
    [token, syncInfo.configured, profile.autoSync]
  );

  // =========================================================================
  // SHOP ADMIN PRODUCT & PRESET MUTATIONS
  // =========================================================================

  const addProduct = useCallback(
    (input: { nameTa: string; nameEn: string; price: number; category: string }): MenuItem => {
      const now = Date.now();
      const cleanTa = input.nameTa.trim();
      const cleanEn = input.nameEn.trim() || cleanTa;
      const item: MenuItem = {
        id: makeId('prod'),
        nameTa: cleanTa,
        nameEn: cleanEn,
        price: Math.max(0, Math.round(input.price)),
        category: input.category,
        active: true,
        sortOrder: products.length,
        updatedAt: now,
      };
      setProducts((prev) => [...prev, item]);
      markDirty(`item:${item.id}`);
      return item;
    },
    [products.length, markDirty]
  );

  const updateProduct = useCallback(
    (
      productId: string,
      patch: Partial<Pick<MenuItem, 'nameTa' | 'nameEn' | 'price' | 'category' | 'active'>>
    ) => {
      const now = Date.now();
      setProducts((prev) =>
        prev.map((item) => {
          if (item.id !== productId) return item;
          const nextTa = patch.nameTa !== undefined ? patch.nameTa.trim() : item.nameTa;
          const nextEn = patch.nameEn !== undefined ? patch.nameEn.trim() || nextTa : item.nameEn;
          return {
            ...item,
            ...patch,
            nameTa: nextTa,
            nameEn: nextEn,
            price: patch.price !== undefined ? Math.max(0, Math.round(patch.price)) : item.price,
            updatedAt: now,
          };
        })
      );
      markDirty(`item:${productId}`);
    },
    [markDirty]
  );

  const deleteProduct = useCallback((productId: string) => {
    setProducts((prev) => prev.filter((item) => item.id !== productId));
    setDirtyIds((prev) => prev.filter((id) => id !== `item:${productId}`));
    setPendingDeletes((prev) =>
      prev.includes(`item:${productId}`) ? prev : [...prev, `item:${productId}`]
    );
  }, []);

  const updateProfile = useCallback(
    (
      patch: Partial<
        Pick<
          ShopProfile,
          | 'shopNameTa'
          | 'shopNameEn'
          | 'defaultPaymentMode'
          | 'autoSync'
          | 'logoDataUrl'
          | 'iconPreset'
          | 'iconColor'
          | 'mobileAppIcon'
        >
      >
    ) => {
      setProfile((prev) => ({
        ...prev,
        ...patch,
        updatedAt: Date.now(),
      }));
      markDirty('meta:shop');
    },
    [markDirty]
  );

  const applyShopPreset = useCallback(
    (nextType: ShopType, mode: 'replace' | 'append') => {
      const presetItems = createMenuItemsFromPreset(nextType, presetsMap);
      const targetPreset = presetsMap[nextType] || SHOP_PRESETS[nextType] || currentPreset;
      const now = Date.now();

      if (mode === 'replace') {
        const oldIds = products.map((p) => `item:${p.id}`);
        const newIds = new Set(presetItems.map((p) => `item:${p.id}`));
        const toDelete = oldIds.filter((id) => !newIds.has(id));
        if (toDelete.length > 0) {
          setPendingDeletes((prev) => Array.from(new Set([...prev, ...toDelete])));
        }
        setProducts(presetItems);
      } else {
        setProducts((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const toAdd = presetItems
            .filter((p) => !existingIds.has(p.id))
            .map((p, i) => ({ ...p, sortOrder: prev.length + i }));
          return [...prev, ...toAdd];
        });
      }

      if (targetPreset?.expenseCategories) {
        genericTable.applyPresetExpenseCategories(targetPreset.expenseCategories, mode);
      }

      setProfile((prev) => ({
        ...prev,
        shopType: nextType,
        updatedAt: now,
      }));

      setDirtyIds((prev) =>
        Array.from(new Set([...prev, 'meta:shop', ...presetItems.map((p) => `item:${p.id}`)]))
      );
    },
    [products, presetsMap, currentPreset, genericTable]
  );

  const resetExpenseCategoriesToPreset = useCallback(() => {
    genericTable.applyPresetExpenseCategories(currentPreset.expenseCategories, 'replace');
  }, [currentPreset.expenseCategories, genericTable]);

  // =========================================================================
  // UPSTASH VECTOR CLOUD BACKUP & RESTORE (INCLUDES GENERIC TABLE)
  // =========================================================================

  const backupToCloud = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (!token) return { ok: false, message: 'Sign in required' };
    setSyncBusy(true);
    setSyncMessage(null);
    try {
      const genericPayload = canManageCatalog
        ? genericTable.allGenericRecords
        : genericTable.allGenericRecords.filter((r) => r.kind !== 'contact');

      const allowedDeletes = canManageCatalog
        ? pendingDeletes
        : pendingDeletes.filter((id) => id.startsWith('tx:') || id.startsWith('gen:todo:'));

      const res = await apiRequest<{
        ok: boolean;
        pushedCount: number;
        deletedCount: number;
        syncedAt: number;
      }>('/api/sync/push', {
        method: 'POST',
        body: {
          shopProfile: canManageCatalog ? profile : undefined,
          items: canManageCatalog ? products : [],
          entries,
          genericRecords: genericPayload,
          deletedIds: allowedDeletes,
        },
        adminToken: token,
      });

      if (canManageCatalog) {
        setDirtyIds([]);
        setPendingDeletes([]);
      } else {
        setDirtyIds((prev) =>
          prev.filter(
            (id) =>
              !id.startsWith('tx:') &&
              !id.startsWith('gen:todo:') &&
              !id.startsWith('gen:expense_category:')
          )
        );
        setPendingDeletes((prev) =>
          prev.filter((id) => !id.startsWith('tx:') && !id.startsWith('gen:todo:'))
        );
      }
      setLastSyncedAt(res.syncedAt);
      await refreshSyncStatus();

      const msg =
        lang === 'ta'
          ? `${res.pushedCount} பதிவுகள் மேகத்தில் சேமிக்கப்பட்டன`
          : `Backed up ${res.pushedCount} records to cloud`;
      uiLog('info', 'sync', 'Manual cloud backup succeeded', {
        pushedCount: res.pushedCount,
        deletedCount: res.deletedCount,
      });
      setSyncMessage(msg);
      return { ok: true, message: msg };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud backup failed';
      uiLog('error', 'sync', 'Manual cloud backup failed', { error: msg });
      const userMsg =
        lang === 'ta'
          ? 'மேக சேமிப்பு தோல்வி. சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும்.'
          : 'Cloud backup failed. Please try again later.';
      setSyncMessage(userMsg);
      emitUpstashError(userMsg, { operation: 'backup_push' });
      return { ok: false, message: userMsg };
    } finally {
      setSyncBusy(false);
    }
  }, [
    token,
    canManageCatalog,
    profile,
    products,
    entries,
    genericTable.allGenericRecords,
    pendingDeletes,
    refreshSyncStatus,
    lang,
  ]);

  const restoreFromCloud = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (!token) return { ok: false, message: 'Sign in required' };
    setSyncBusy(true);
    setSyncMessage(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        shopProfile: ShopProfile | null;
        items: MenuItem[];
        entries: LedgerEntry[];
        genericRecords?: ShopGenericRecord[];
        totalRecords: number;
        pulledAt: number;
      }>('/api/sync/pull', { adminToken: token });

      if (res.shopProfile && res.shopProfile.updatedAt >= profile.updatedAt) {
        setProfile(res.shopProfile);
      }

      if (res.items.length > 0) {
        setProducts((localItems) => {
          const map = new Map<string, MenuItem>();
          for (const item of localItems) map.set(item.id, item);
          for (const remote of res.items) {
            const existing = map.get(remote.id);
            if (!existing || remote.updatedAt >= existing.updatedAt) {
              map.set(remote.id, remote);
            }
          }
          return Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder);
        });
      }

      if (res.entries.length > 0) {
        setEntries((localEntries) => {
          const map = new Map<string, LedgerEntry>();
          for (const e of localEntries) map.set(e.id, e);
          for (const remote of res.entries) {
            const existing = map.get(remote.id);
            if (!existing || remote.updatedAt >= existing.updatedAt) {
              map.set(remote.id, remote);
            }
          }
          return Array.from(map.values()).sort((a, b) => b.timestamp - a.timestamp);
        });
      }

      if (Array.isArray(res.genericRecords) && res.genericRecords.length > 0) {
        genericTable.mergeRemoteGenericRecords(res.genericRecords);
      }

      setLastSyncedAt(res.pulledAt);
      await refreshSyncStatus();

      const msg =
        lang === 'ta'
          ? `${res.totalRecords} பதிவுகள் மேகத்திலிருந்து மீட்டெடுக்கப்பட்டன`
          : `Restored ${res.totalRecords} records from cloud`;
      uiLog('info', 'sync', 'Cloud restore succeeded', {
        totalRecords: res.totalRecords,
        itemsCount: res.items.length,
        entriesCount: res.entries.length,
        genericCount: res.genericRecords?.length || 0,
      });
      setSyncMessage(msg);
      return { ok: true, message: msg };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud restore failed';
      uiLog('error', 'sync', 'Cloud restore failed', { error: msg });
      const userMsg =
        lang === 'ta'
          ? 'மேகத்திலிருந்து மீட்டெடுக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
          : 'Cloud restore failed. Please try again later.';
      setSyncMessage(userMsg);
      emitUpstashError(userMsg, { operation: 'restore_pull' });
      return { ok: false, message: userMsg };
    } finally {
      setSyncBusy(false);
    }
  }, [token, profile.updatedAt, genericTable, refreshSyncStatus, lang]);

  // =========================================================================
  // UNIFIED FULL BACKUP EXPORT & IMPORT (HANDLES EVERYTHING)
  // =========================================================================

  const exportBackupJson = useCallback((): string => {
    return buildFullShopBackupJson({
      shopName: lang === 'ta' ? profile.shopNameTa : profile.shopNameEn,
      profile,
      products,
      entries,
      expenseCategories: genericTable.expenseCategories,
      contacts: genericTable.rawContacts,
      dailyTodo: {
        dateKey: genericTable.todoDateKey,
        items: genericTable.todoItems,
      },
      genericRecords: genericTable.allGenericRecords,
    });
  }, [
    lang,
    profile,
    products,
    entries,
    genericTable.expenseCategories,
    genericTable.rawContacts,
    genericTable.todoDateKey,
    genericTable.todoItems,
    genericTable.allGenericRecords,
  ]);

  const applyFullBackupPayload = useCallback(
    (payload: FullShopBackupPayload, mode: 'merge' | 'replace' = 'replace') => {
      const newDirty: string[] = [];

      if (payload.profile) {
        if (mode === 'replace' || payload.profile.updatedAt >= profile.updatedAt) {
          setProfile(payload.profile);
          newDirty.push('meta:shop');
        }
      }

      if (payload.products.length > 0) {
        if (mode === 'replace') {
          setProducts(payload.products);
        } else {
          setProducts((prev) => {
            const map = new Map<string, MenuItem>();
            for (const item of prev) map.set(item.id, item);
            for (const item of payload.products) {
              const existing = map.get(item.id);
              if (!existing || item.updatedAt >= existing.updatedAt) {
                map.set(item.id, item);
              }
            }
            return Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder);
          });
        }
        for (const p of payload.products) newDirty.push(`item:${p.id}`);
      }

      if (payload.entries.length > 0) {
        if (mode === 'replace') {
          setEntries(payload.entries);
        } else {
          setEntries((prev) => {
            const map = new Map<string, LedgerEntry>();
            for (const e of prev) map.set(e.id, e);
            for (const e of payload.entries) {
              const existing = map.get(e.id);
              if (!existing || e.updatedAt >= existing.updatedAt) {
                map.set(e.id, e);
              }
            }
            return Array.from(map.values()).sort((a, b) => b.timestamp - a.timestamp);
          });
        }
        for (const e of payload.entries) newDirty.push(`tx:${e.id}`);
      }

      genericTable.importGenericBackup(
        {
          expenseCategories: payload.expenseCategories,
          contacts: payload.contacts,
          dailyTodo: payload.dailyTodo,
        },
        mode
      );

      for (const c of payload.expenseCategories) {
        newDirty.push(`gen:expense_category:${c.id}`);
      }
      for (const t of payload.dailyTodo.items) {
        newDirty.push(`gen:todo:${t.id}`);
      }
      for (const c of payload.contacts) {
        newDirty.push(`gen:contact:${c.id}`);
      }

      if (newDirty.length > 0) {
        setDirtyIds((prev) => Array.from(new Set([...prev, ...newDirty])));
      }
    },
    [profile.updatedAt, genericTable]
  );

  const importBackupJson = useCallback(
    (
      rawText: string,
      mode: 'merge' | 'replace' = 'replace'
    ): { ok: boolean; error?: string } => {
      const parsed = parseFullShopBackupJson(rawText);
      if (!parsed.ok) {
        return {
          ok: false,
          error:
            parsed.errorKey === 'invalid_json'
              ? 'Could not read JSON backup file.'
              : parsed.errorKey === 'empty_backup'
                ? 'Backup file contains no records.'
                : 'Invalid backup file format.',
        };
      }
      applyFullBackupPayload(parsed.payload, mode);
      return { ok: true };
    },
    [applyFullBackupPayload]
  );

  const productCategories = useMemo(() => {
    const base =
      genericTable.productCategories.length > 0
        ? [...genericTable.productCategories]
        : [...currentPreset.categories];
    const known = new Set(base.map((c) => c.id));
    for (const p of products) {
      if (!known.has(p.category)) {
        known.add(p.category);
        base.push({ id: p.category, nameTa: p.category, nameEn: p.category });
      }
    }
    return base;
  }, [genericTable.productCategories, currentPreset.categories, products]);

  const resetProductCategoriesToPreset = useCallback(() => {
    genericTable.applyPresetProductCategories(currentPreset.categories, 'replace');
  }, [genericTable, currentPreset.categories]);

  const recentBills = useMemo(
    () => entries.filter((e) => e.source === 'bill' && e.items && e.items.length > 0).slice(0, 3),
    [entries]
  );

  const pendingSyncCount = dirtyIds.length + pendingDeletes.length;

  return {
    lang,
    setLang,
    toggleLang: () => setLang((prev) => (prev === 'ta' ? 'en' : 'ta')),
    profile,
    currentPreset,
    products,
    productCategories,
    addProductCategory: genericTable.addProductCategory,
    updateProductCategory: genericTable.updateProductCategory,
    deleteProductCategory: genericTable.deleteProductCategory,
    resetProductCategoriesToPreset,
    expenseCategories: genericTable.expenseCategories,
    addExpenseCategory: genericTable.addExpenseCategory,
    updateExpenseCategory: genericTable.updateExpenseCategory,
    deleteExpenseCategory: genericTable.deleteExpenseCategory,
    resetExpenseCategoriesToPreset,
    // Daily todos (from unified generic table)
    dailyTodo: {
      dateKey: genericTable.todoDateKey,
      items: genericTable.todoItems,
      doneCount: genericTable.todoDoneCount,
      totalCount: genericTable.todoTotalCount,
      allDone: genericTable.todoAllDone,
      ensureCurrentDay: genericTable.ensureTodoCurrentDay,
      addItem: genericTable.addTodoItem,
      toggleItem: genericTable.toggleTodoItem,
      updateItem: genericTable.updateTodoItem,
      deleteItem: genericTable.deleteTodoItem,
      resetToday: genericTable.resetTodosToday,
    },
    // Important contacts (from unified generic table)
    importantContacts: {
      contacts: genericTable.contacts,
      rawContacts: genericTable.rawContacts,
      addContact: genericTable.addContact,
      updateContact: genericTable.updateContact,
      togglePin: genericTable.toggleContactPin,
      deleteContact: genericTable.deleteContact,
    },
    entries,
    recentBills,
    syncInfo,
    syncBusy,
    syncMessage,
    lastSyncedAt,
    pendingSyncCount,
    saveBill,
    addLedgerEntry,
    deleteEntry,
    addProduct,
    updateProduct,
    deleteProduct,
    updateProfile,
    applyShopPreset,
    refreshSyncStatus,
    backupToCloud,
    restoreFromCloud,
    exportBackupJson,
    importBackupJson,
    applyFullBackupPayload,
  };
}
