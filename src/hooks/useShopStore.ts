import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type {
  BillLineItem,
  Language,
  LedgerEntry,
  MenuItem,
  PaymentMode,
  ShopPresetTemplate,
  ShopProfile,
  ShopType,
  SyncStatusInfo,
} from '../types/shop';
import { createMenuItemsFromPreset, SHOP_PRESETS } from '../data/presets';
import { apiRequest, emitUpstashError, uiLog } from '../utils/api';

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

export interface BackupPayload {
  version: 1;
  exportedAt: number;
  profile: ShopProfile;
  products: MenuItem[];
  entries: LedgerEntry[];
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

  const markDirty = useCallback((id: string) => {
    setDirtyIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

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
        const msg = err instanceof Error ? err.message : 'Upstash auto-sync failed';
        uiLog('error', 'sync', 'Auto-sync to Upstash failed (saved locally)', {
          entryId: entry.id,
          error: msg,
        });
        setSyncMessage(msg);
        emitUpstashError(
          lang === 'ta'
            ? `Upstash சின்க் தோல்வி (சாதனத்தில் சேமிக்கப்பட்டது): ${msg}`
            : `Upstash auto-sync failed (saved locally): ${msg}`,
          { operation: 'auto_sync' }
        );
      }
    },
    [token, syncInfo.configured, profile.autoSync, lang]
  );

  // Add a bill income entry
  const saveBill = useCallback(
    (items: BillLineItem[], paymentMode: PaymentMode, note = ''): LedgerEntry => {
      const total = items.reduce((sum, li) => sum + li.unitPrice * li.qty, 0);
      const now = Date.now();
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
        timestamp: now,
        updatedAt: now,
      };
      setEntries((prev) => [entry, ...prev]);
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
    }): LedgerEntry => {
      const now = Date.now();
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
        timestamp: now,
        updatedAt: now,
      };
      setEntries((prev) => [entry, ...prev]);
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
    (patch: Partial<Pick<ShopProfile, 'shopNameTa' | 'shopNameEn' | 'defaultPaymentMode' | 'autoSync'>>) => {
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

      setProfile((prev) => ({
        ...prev,
        shopType: nextType,
        updatedAt: now,
      }));

      setDirtyIds((prev) =>
        Array.from(new Set([...prev, 'meta:shop', ...presetItems.map((p) => `item:${p.id}`)]))
      );
    },
    [products, presetsMap]
  );

  // =========================================================================
  // UPSTASH VECTOR CLOUD BACKUP & RESTORE (SHOP-SCOPED)
  // =========================================================================

  const backupToCloud = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (!token) return { ok: false, message: 'Sign in required' };
    setSyncBusy(true);
    setSyncMessage(null);
    try {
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
          deletedIds: canManageCatalog
            ? pendingDeletes
            : pendingDeletes.filter((id) => id.startsWith('tx:')),
        },
        adminToken: token,
      });

      if (canManageCatalog) {
        setDirtyIds([]);
        setPendingDeletes([]);
      } else {
        setDirtyIds((prev) => prev.filter((id) => !id.startsWith('tx:')));
        setPendingDeletes((prev) => prev.filter((id) => !id.startsWith('tx:')));
      }
      setLastSyncedAt(res.syncedAt);
      await refreshSyncStatus();

      const msg =
        lang === 'ta'
          ? `${res.pushedCount} பதிவுகள் Upstash மேகத்தில் சேமிக்கப்பட்டன`
          : `Backed up ${res.pushedCount} records to Upstash Vector`;
      uiLog('info', 'sync', 'Manual cloud backup succeeded', {
        pushedCount: res.pushedCount,
        deletedCount: res.deletedCount,
      });
      setSyncMessage(msg);
      return { ok: true, message: msg };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud backup failed';
      uiLog('error', 'sync', 'Manual cloud backup failed', { error: msg });
      setSyncMessage(msg);
      emitUpstashError(
        lang === 'ta' ? `Upstash பேக்கப் தோல்வி: ${msg}` : `Upstash backup failed: ${msg}`,
        { operation: 'backup_push' }
      );
      return { ok: false, message: msg };
    } finally {
      setSyncBusy(false);
    }
  }, [token, canManageCatalog, profile, products, entries, pendingDeletes, refreshSyncStatus, lang]);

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

      setLastSyncedAt(res.pulledAt);
      await refreshSyncStatus();

      const msg =
        lang === 'ta'
          ? `${res.totalRecords} பதிவுகள் மேகத்திலிருந்து மீட்டெடுக்கப்பட்டன`
          : `Restored ${res.totalRecords} records from Upstash Vector`;
      uiLog('info', 'sync', 'Cloud restore succeeded', {
        totalRecords: res.totalRecords,
        itemsCount: res.items.length,
        entriesCount: res.entries.length,
      });
      setSyncMessage(msg);
      return { ok: true, message: msg };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud restore failed';
      uiLog('error', 'sync', 'Cloud restore failed', { error: msg });
      setSyncMessage(msg);
      emitUpstashError(
        lang === 'ta' ? `Upstash மீட்டெடுப்பு தோல்வி: ${msg}` : `Upstash restore failed: ${msg}`,
        { operation: 'restore_pull' }
      );
      return { ok: false, message: msg };
    } finally {
      setSyncBusy(false);
    }
  }, [token, profile.updatedAt, refreshSyncStatus, lang]);

  // Offline JSON Backup & Import
  const exportBackupJson = useCallback((): string => {
    const payload: BackupPayload = {
      version: 1,
      exportedAt: Date.now(),
      profile,
      products,
      entries,
    };
    return JSON.stringify(payload, null, 2);
  }, [profile, products, entries]);

  const importBackupJson = useCallback((rawText: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(rawText) as Partial<BackupPayload>;
      if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.entries)) {
        return { ok: false, error: 'Invalid backup file format.' };
      }
      if (parsed.profile) {
        setProfile(parsed.profile);
      }
      setProducts(parsed.products);
      setEntries(parsed.entries);
      setDirtyIds([
        'meta:shop',
        ...parsed.products.map((p) => `item:${p.id}`),
        ...parsed.entries.map((e) => `tx:${e.id}`),
      ]);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Could not read JSON backup file.' };
    }
  }, []);

  const currentPreset = useMemo(
    () =>
      presetsMap[profile.shopType] ||
      SHOP_PRESETS[profile.shopType] ||
      Object.values(presetsMap)[0] ||
      SHOP_PRESETS.pakoda_soup,
    [profile.shopType, presetsMap]
  );

  const productCategories = useMemo(() => {
    const base = [...currentPreset.categories];
    const known = new Set(base.map((c) => c.id));
    for (const p of products) {
      if (!known.has(p.category)) {
        known.add(p.category);
        base.push({ id: p.category, nameTa: p.category, nameEn: p.category });
      }
    }
    return base;
  }, [currentPreset.categories, products]);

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
    expenseCategories: currentPreset.expenseCategories,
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
  };
}
