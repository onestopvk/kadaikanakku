import React, { useState, useEffect, useCallback } from 'react';
import {
  Database,
  RefreshCw,
  Table2,
  Store,
  Search,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  X,
  AlertTriangle,
  HardDrive,
  Layers,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import type {
  Language,
  UpstashInspectedRecord,
  UpstashMetricsResponse,
  UpstashOrphanDeleteResponse,
  UpstashRecordsResponse,
  UpstashTableName,
} from '../types/shop';
import { apiRequest } from '../utils/api';

interface SuperAdminUpstashPanelProps {
  lang: Language;
  token: string | null;
  onNotify: (msg: string) => void;
}

type ConfirmDeleteAction =
  | { kind: 'ledger_only' }
  | { kind: 'all_orphans' }
  | { kind: 'shop_orphan'; shopId: string; shopName: string; count: number }
  | null;

function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatTimestamp(ts: number | null, lang: Language): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const TABLE_LABELS: Record<UpstashTableName, { en: string; ta: string }> = {
  user_account: { en: 'Users & Staff', ta: 'பயனர்கள் & பணியாளர்கள்' },
  shop_preset: { en: 'Shop Presets', ta: 'கடை முன்-அமைப்புகள்' },
  shop_profile: { en: 'Shop Profiles', ta: 'கடை விவரங்கள்' },
  menu_item: { en: 'Menu Products', ta: 'பொருட்கள் பட்டியல்' },
  ledger_entry: { en: 'Ledger Entries', ta: 'கணக்கு & பில் பதிவுகள்' },
  shop_generic: { en: 'Generic (Todos, Categories, Contacts)', ta: 'பொது (Todo, வகைகள், தொடர்புகள்)' },
  other: { en: 'Other Records', ta: 'மற்ற பதிவுகள்' },
};

export function SuperAdminUpstashPanel({
  lang,
  token,
  onNotify,
}: SuperAdminUpstashPanelProps) {
  const [metrics, setMetrics] = useState<UpstashMetricsResponse | null>(null);
  const [selectedNamespace, setSelectedNamespace] = useState<string | undefined>(undefined);
  const [metricsLoading, setMetricsLoading] = useState(false);
  const [metricsError, setMetricsError] = useState<string | null>(null);

  // Orphan cleanup state (two-step confirmation)
  const [confirmDelete, setConfirmDelete] = useState<ConfirmDeleteAction>(null);
  const [deletingOrphans, setDeletingOrphans] = useState(false);

  // On-demand record inspector state (stays closed until Super Admin requests records)
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [filterTable, setFilterTable] = useState<UpstashTableName | 'all'>('all');
  const [filterShopId, setFilterShopId] = useState<string | null>(null);
  const [filterShopName, setFilterShopName] = useState<string | null>(null);
  const [filterOrphanOnly, setFilterOrphanOnly] = useState(false);
  const [searchDraft, setSearchDraft] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');

  const [records, setRecords] = useState<UpstashInspectedRecord[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [recordsLoadingMore, setRecordsLoadingMore] = useState(false);
  const [recordsError, setRecordsError] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const loadMetrics = useCallback(
    async (nsOverride?: string) => {
      if (!token) return;
      setMetricsLoading(true);
      setMetricsError(null);
      try {
        const params = new URLSearchParams();
        if (nsOverride !== undefined) {
          params.set('namespace', nsOverride);
        }
        const qs = params.toString();
        const res = await apiRequest<UpstashMetricsResponse>(
          `/api/superadmin/upstash/metrics${qs ? `?${qs}` : ''}`,
          { adminToken: token }
        );
        setMetrics(res);
        setSelectedNamespace(res.selectedNamespace);
      } catch (err) {
        setMetricsError(err instanceof Error ? err.message : 'Unable to load Upstash metrics');
      } finally {
        setMetricsLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  const fetchRecords = useCallback(
    async (opts: {
      namespace?: string;
      table: UpstashTableName | 'all';
      shopId: string | null;
      orphanOnly: boolean;
      q: string;
      cursor?: string;
      append?: boolean;
    }) => {
      if (!token) return;
      if (opts.append) {
        setRecordsLoadingMore(true);
      } else {
        setRecordsLoading(true);
        setExpandedIds({});
      }
      setRecordsError(null);

      try {
        const params = new URLSearchParams();
        if (opts.namespace !== undefined) params.set('namespace', opts.namespace);
        params.set('table', opts.table);
        if (opts.shopId) params.set('shopId', opts.shopId);
        if (opts.orphanOnly) params.set('orphanOnly', 'true');
        if (opts.q.trim()) params.set('q', opts.q.trim());
        params.set('limit', '25');
        if (opts.cursor) params.set('cursor', opts.cursor);

        const res = await apiRequest<UpstashRecordsResponse>(
          `/api/superadmin/upstash/records?${params.toString()}`,
          { adminToken: token }
        );

        setRecords((prev) => (opts.append ? [...prev, ...res.records] : res.records));
        setNextCursor(res.nextCursor);
        setHasMore(res.hasMore);
      } catch (err) {
        setRecordsError(err instanceof Error ? err.message : 'Failed to load Upstash records');
      } finally {
        setRecordsLoading(false);
        setRecordsLoadingMore(false);
      }
    },
    [token]
  );

  const openInspector = (opts: {
    table: UpstashTableName | 'all';
    shopId?: string | null;
    shopName?: string | null;
    orphanOnly?: boolean;
    q?: string;
  }) => {
    const nextShopId = opts.shopId ?? null;
    const nextShopName = opts.shopName ?? null;
    const nextOrphanOnly = Boolean(opts.orphanOnly);
    const nextQuery = opts.q ?? '';
    setInspectorOpen(true);
    setFilterTable(opts.table);
    setFilterShopId(nextShopId);
    setFilterShopName(nextShopName);
    setFilterOrphanOnly(nextOrphanOnly);
    setSearchDraft(nextQuery);
    setAppliedQuery(nextQuery);
    void fetchRecords({
      namespace: selectedNamespace,
      table: opts.table,
      shopId: nextShopId,
      orphanOnly: nextOrphanOnly,
      q: nextQuery,
      append: false,
    });
  };

  const handleNamespaceChange = (nextNs: string) => {
    setSelectedNamespace(nextNs);
    setConfirmDelete(null);
    setInspectorOpen(false);
    setRecords([]);
    setNextCursor(null);
    setHasMore(false);
    void loadMetrics(nextNs);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchDraft.trim();
    setAppliedQuery(q);
    void fetchRecords({
      namespace: selectedNamespace,
      table: filterTable,
      shopId: filterShopId,
      orphanOnly: filterOrphanOnly,
      q,
      append: false,
    });
  };

  const handleDeleteOrphans = async (action: NonNullable<ConfirmDeleteAction>) => {
    if (!token) return;
    setDeletingOrphans(true);
    try {
      const payload: {
        namespace?: string;
        scope: 'ledger_only' | 'all_orphans';
        shopId?: string;
      } = {
        namespace: selectedNamespace,
        scope: action.kind === 'ledger_only' ? 'ledger_only' : 'all_orphans',
      };
      if (action.kind === 'shop_orphan') {
        payload.shopId = action.shopId;
      }

      const res = await apiRequest<UpstashOrphanDeleteResponse>(
        '/api/superadmin/upstash/orphans/delete',
        {
          method: 'POST',
          body: payload,
          adminToken: token,
        }
      );

      setConfirmDelete(null);
      onNotify(
        lang === 'ta'
          ? `${res.deletedCount} அனாதை பதிவுகள் நீக்கப்பட்டன`
          : `Deleted ${res.deletedCount} orphan record${res.deletedCount === 1 ? '' : 's'}`
      );

      await loadMetrics(selectedNamespace);
      if (inspectorOpen) {
        void fetchRecords({
          namespace: selectedNamespace,
          table: filterTable,
          shopId: filterShopId,
          orphanOnly: filterOrphanOnly,
          q: appliedQuery,
          append: false,
        });
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete orphan data');
    } finally {
      setDeletingOrphans(false);
    }
  };

  const handleCopyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onNotify(label);
    } catch {
      onNotify(label);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const orphans = metrics?.orphans;

  return (
    <div className="space-y-4">
      {/* Index Overview & Namespace Selector */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#0D6E52] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900">
                {lang === 'ta' ? 'Upstash Vector தரவுத்தள அளவீடுகள்' : 'Upstash Vector Metrics'}
              </h3>
              <p className="text-xs text-slate-500 truncate">
                {metrics?.configured
                  ? `${metrics.host || 'Upstash Vector'} · ${
                      lang === 'ta' ? 'பெயர்வெளி' : 'Namespace'
                    }: ${metrics.selectedNamespace || '(default)'}`
                  : lang === 'ta'
                    ? 'Upstash Vector கட்டமைப்பு நிலை'
                    : 'Upstash Vector connection status'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {metrics && metrics.namespaces.length > 0 && (
              <select
                value={selectedNamespace ?? metrics.activeNamespace}
                onChange={(e) => handleNamespaceChange(e.target.value)}
                aria-label="Select Upstash namespace"
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30"
              >
                {metrics.namespaces.map((ns) => (
                  <option key={ns.name || '__default__'} value={ns.name}>
                    {ns.name || '(default)'} ({ns.vectorCount})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => void loadMetrics(selectedNamespace)}
              disabled={metricsLoading}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${metricsLoading ? 'animate-spin' : ''}`} />
              <span>{lang === 'ta' ? 'புதுப்பி' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {metricsError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-3 text-xs font-medium text-rose-800 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{metricsError}</span>
          </div>
        )}

        {metrics && !metrics.configured && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900">
            {lang === 'ta'
              ? 'UPSTASH_VECTOR_REST_URL மற்றும் UPSTASH_VECTOR_REST_TOKEN சர்வரில் அமைக்கப்படவில்லை.'
              : 'UPSTASH_VECTOR_REST_URL and UPSTASH_VECTOR_REST_TOKEN are not configured on the server.'}
          </div>
        )}

        {/* Index KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="text-[11px] text-slate-500">
              {lang === 'ta' ? 'பெயர்வெளி பதிவுகள்' : 'Namespace Vectors'}
            </p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {metricsLoading && !metrics
                ? '—'
                : (metrics?.namespaceVectorCount ?? 0).toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="text-[11px] text-slate-500">
              {lang === 'ta' ? 'மொத்த Index பதிவுகள்' : 'Total Index Vectors'}
            </p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#0D6E52] mt-0.5">
              {metricsLoading && !metrics
                ? '—'
                : (metrics?.totalVectorCount ?? 0).toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="text-[11px] text-slate-500 flex items-center gap-1">
              <HardDrive className="w-3 h-3 text-slate-400" />
              <span>{lang === 'ta' ? 'தரவு அளவு' : 'Index Size'}</span>
            </p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {metricsLoading && !metrics ? '—' : formatBytes(metrics?.indexSizeBytes ?? null)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="text-[11px] text-slate-500 flex items-center gap-1">
              <Layers className="w-3 h-3 text-slate-400" />
              <span>{lang === 'ta' ? 'பரிமாணம் / மாடல்' : 'Dim / Similarity'}</span>
            </p>
            <p className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1.5 truncate">
              {metrics && metrics.configured
                ? `${metrics.dimension || 'Auto'} · ${metrics.similarityFunction || 'COSINE'}`
                : '—'}
            </p>
            {metrics?.embeddingModel && (
              <p className="text-[10px] font-mono text-slate-500 truncate mt-0.5">
                {metrics.embeddingModel}
              </p>
            )}
          </div>
        </div>

        {metrics && metrics.configured && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1 border-t border-slate-100">
            <span>
              {lang === 'ta' ? 'கடைசி புதுப்பிப்பு' : 'Last scanned'}:{' '}
              <span className="font-mono">{formatTimestamp(metrics.fetchedAt, lang)}</span>
              {' · '}
              <span className="font-mono tabular-nums">
                {metrics.scannedCount.toLocaleString('en-IN')}{' '}
                {lang === 'ta' ? 'பதிவுகள் கணக்கிடப்பட்டன' : 'records counted'}
              </span>
              {metrics.pendingVectorCount > 0 && (
                <>
                  {' · '}
                  <span className="text-amber-700 font-semibold">
                    {metrics.pendingVectorCount} pending
                  </span>
                </>
              )}
              {metrics.truncated && (
                <>
                  {' · '}
                  <span className="text-amber-700 font-semibold">
                    {lang === 'ta' ? 'முதல் 4,000 பதிவுகள் மட்டும்' : 'capped at 4,000 scan limit'}
                  </span>
                </>
              )}
            </span>

            <button
              type="button"
              onClick={() => openInspector({ table: 'all' })}
              className="text-xs font-semibold text-[#0D6E52] hover:text-[#09543E] flex items-center gap-1"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{lang === 'ta' ? 'அனைத்து பதிவுகளையும் பார்' : 'Browse All Records'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Orphan Data Detection & Cleanup Card */}
      {metrics && metrics.configured && orphans && (
        <div
          className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
            orphans.totalCount > 0
              ? 'bg-rose-50/40 border-rose-200'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              {orphans.totalCount > 0 ? (
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-[#0D6E52] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-slate-900">
                  {lang === 'ta'
                    ? 'அனாதை தரவு & கடை இல்லாத கணக்கு பதிவுகள்'
                    : 'Orphan Data Cleanup (Missing Shop ID)'}
                </h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  {orphans.totalCount === 0
                    ? lang === 'ta'
                      ? 'அனாதை பதிவுகள் எதுவும் இல்லை — அனைத்து கணக்கு மற்றும் பொருள் பதிவுகளும் செயலில் உள்ள கடைகளுடன் இணைக்கப்பட்டுள்ளன.'
                      : 'No orphan records found — all ledger entries, products, and profiles belong to existing shops.'
                    : lang === 'ta'
                      ? `செயலில் இல்லாத கடைகளுக்குச் சொந்தமான ${orphans.totalCount} பதிவுகள் கண்டறியப்பட்டன (கணக்கு பதிவுகள்: ${orphans.ledgerEntryCount}, பொருட்கள்: ${orphans.menuItemCount}, கடை விவரம்: ${orphans.shopProfileCount}, பொது: ${orphans.shopGenericCount || 0}).`
                      : `Found ${orphans.totalCount} orphan record${orphans.totalCount === 1 ? '' : 's'} without an existing shop (Ledger entries: ${orphans.ledgerEntryCount}, Products: ${orphans.menuItemCount}, Profiles: ${orphans.shopProfileCount}, Generic: ${orphans.shopGenericCount || 0}${orphans.otherCount > 0 ? `, Other: ${orphans.otherCount}` : ''}).`}
                </p>
              </div>
            </div>

            {orphans.totalCount > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    openInspector({
                      table: orphans.ledgerEntryCount > 0 ? 'ledger_entry' : 'all',
                      orphanOnly: true,
                    })
                  }
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5 text-[#0D6E52]" />
                  <span>{lang === 'ta' ? 'முன்னோட்டம்' : 'Preview Orphans'}</span>
                </button>

                {orphans.ledgerEntryCount > 0 && (
                  <button
                    type="button"
                    disabled={deletingOrphans}
                    onClick={() => setConfirmDelete({ kind: 'ledger_only' })}
                    className="min-h-[38px] px-3 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'ta'
                        ? `கணக்கு பதிவுகள் மட்டும் நீக்கு (${orphans.ledgerEntryCount})`
                        : `Delete Orphan Ledger (${orphans.ledgerEntryCount})`}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={deletingOrphans}
                  onClick={() => setConfirmDelete({ kind: 'all_orphans' })}
                  className="min-h-[38px] px-3.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'ta'
                      ? `அனைத்து அனாதை தரவும் நீக்கு (${orphans.totalCount})`
                      : `Delete All Orphans (${orphans.totalCount})`}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Two-step inline confirmation banner */}
          {confirmDelete && (
            <div className="rounded-xl bg-white border border-rose-300 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-medium text-slate-800">
                {confirmDelete.kind === 'ledger_only'
                  ? lang === 'ta'
                    ? `கடை இல்லாத ${orphans.ledgerEntryCount} கணக்கு (ledger) பதிவுகளை Upstash-இலிருந்து நிரந்தரமாக நீக்கவா?`
                    : `Permanently delete ${orphans.ledgerEntryCount} orphan ledger entries without an existing shop from Upstash?`
                  : confirmDelete.kind === 'all_orphans'
                    ? lang === 'ta'
                      ? `கடை இல்லாத அனைத்து ${orphans.totalCount} அனாதை பதிவுகளையும் Upstash-இலிருந்து நிரந்தரமாக நீக்கவா? செயலில் உள்ள கடை தரவுகள் எதுவும் பாதிக்கப்படாது.`
                      : `Permanently delete all ${orphans.totalCount} orphan records from Upstash? Active shop data will not be touched.`
                    : lang === 'ta'
                      ? `அனாதை கடை "${confirmDelete.shopName}" (${confirmDelete.shopId})-இன் ${confirmDelete.count} பதிவுகளையும் நிரந்தரமாக நீக்கவா?`
                      : `Permanently delete all ${confirmDelete.count} orphan records for "${confirmDelete.shopName}" (${confirmDelete.shopId})?`}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={deletingOrphans}
                  onClick={() => setConfirmDelete(null)}
                  className="min-h-[36px] px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  {lang === 'ta' ? 'ரத்து' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={deletingOrphans}
                  onClick={() => void handleDeleteOrphans(confirmDelete)}
                  className="min-h-[36px] px-3.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {deletingOrphans
                    ? lang === 'ta'
                      ? 'நீக்கப்படுகிறது...'
                      : 'Deleting...'
                    : lang === 'ta'
                      ? 'உறுதியாக நீக்கு'
                      : 'Confirm Delete'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Logical Tables & Record Counts */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Table2 className="w-4 h-4 text-[#0D6E52]" />
            <h4 className="text-sm font-bold text-slate-900">
              {lang === 'ta' ? 'தரவு அட்டவணைகள் & எண்ணிக்கை' : 'Tables & Record Counts'}
            </h4>
          </div>
          <span className="text-[11px] text-slate-500">
            {lang === 'ta'
              ? 'பதிவுகளைக் காண அட்டவணையைத் தட்டவும்'
              : 'Tap any table to load records on demand'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                <th className="py-2.5 px-4">{lang === 'ta' ? 'அட்டவணை' : 'Table'}</th>
                <th className="py-2.5 px-3 hidden sm:table-cell">
                  {lang === 'ta' ? 'விசை அமைப்பு' : 'Key Prefix'}
                </th>
                <th className="py-2.5 px-3 text-right">{lang === 'ta' ? 'எண்ணிக்கை' : 'Records'}</th>
                <th className="py-2.5 px-3 hidden md:table-cell text-right">
                  {lang === 'ta' ? 'கடைசி மாற்றம்' : 'Last Updated'}
                </th>
                <th className="py-2.5 px-4 text-right">{lang === 'ta' ? 'செயல்' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {(metrics?.tables || []).map((row) => {
                const isSelected =
                  inspectorOpen && filterTable === row.table && !filterShopId && !filterOrphanOnly;
                return (
                  <tr
                    key={row.table}
                    className={`transition-colors ${
                      isSelected ? 'bg-emerald-50/60' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">
                        {lang === 'ta' ? row.labelTa : row.labelEn}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400">
                        {row.table}
                        <span className="sm:hidden"> · {row.prefixPattern}</span>
                      </p>
                    </td>
                    <td className="py-3 px-3 hidden sm:table-cell font-mono text-xs text-slate-500">
                      {row.prefixPattern}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                      {row.count.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-3 hidden md:table-cell text-right text-xs text-slate-500 font-mono tabular-nums">
                      {formatTimestamp(row.latestUpdatedAt, lang)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        disabled={!metrics?.configured || row.count === 0}
                        onClick={() => openInspector({ table: row.table })}
                        className="min-h-[36px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#0D6E52]" />
                        <span>{lang === 'ta' ? 'பதிவுகள்' : 'View'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!metrics && metricsLoading && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                    {lang === 'ta'
                      ? 'Upstash அளவீடுகள் ஏற்றப்படுகின்றன...'
                      : 'Loading Upstash metrics...'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Per-Shop Storage Breakdown */}
      {metrics && metrics.shopsBreakdown.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Store className="w-4 h-4 text-[#0D6E52]" />
              <h4 className="text-sm font-bold text-slate-900">
                {lang === 'ta' ? 'கடை வாரியான பதிவுகள்' : 'Records by Shop'}
              </h4>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {metrics.shopsBreakdown.length} {lang === 'ta' ? 'கடைகள்' : 'shops'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  <th className="py-2.5 px-4">{lang === 'ta' ? 'கடை' : 'Shop'}</th>
                  <th className="py-2.5 px-2.5 text-right">{lang === 'ta' ? 'பொருட்கள்' : 'Products'}</th>
                  <th className="py-2.5 px-2.5 text-right">{lang === 'ta' ? 'கணக்கு' : 'Ledger'}</th>
                  <th className="py-2.5 px-2.5 text-right hidden sm:table-cell">{lang === 'ta' ? 'பொது' : 'Generic'}</th>
                  <th className="py-2.5 px-2.5 text-right">{lang === 'ta' ? 'மொத்தம்' : 'Total'}</th>
                  <th className="py-2.5 px-4 text-right">{lang === 'ta' ? 'செயல்' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {metrics.shopsBreakdown.map((shop) => {
                  const isSelected = inspectorOpen && filterShopId === shop.shopId;
                  return (
                    <tr
                      key={shop.shopId}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-emerald-50/60'
                          : shop.isOrphan
                            ? 'bg-rose-50/30 hover:bg-rose-50/60'
                            : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{shop.shopName}</p>
                        <p className="text-[11px] font-mono text-slate-400">
                          {shop.shopId}
                          {shop.isOrphan && (
                            <span className="ml-1.5 font-sans font-semibold text-rose-700">
                              · {lang === 'ta' ? 'கடை இல்லை (அனாதை)' : 'Orphan · No active shop'}
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-700">
                        {shop.menuItemCount}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-700">
                        {shop.ledgerEntryCount}
                      </td>
                      <td className="py-3 px-2.5 text-right hidden sm:table-cell font-mono tabular-nums text-slate-700">
                        {shop.genericCount || 0}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                        {shop.totalRecords}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              openInspector({
                                table: 'all',
                                shopId: shop.shopId,
                                shopName: shop.shopName,
                                orphanOnly: shop.isOrphan,
                              })
                            }
                            className="min-h-[36px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#0D6E52]" />
                            <span>{lang === 'ta' ? 'பார்' : 'Inspect'}</span>
                          </button>

                          {shop.isOrphan && (
                            <button
                              type="button"
                              disabled={deletingOrphans}
                              onClick={() =>
                                setConfirmDelete({
                                  kind: 'shop_orphan',
                                  shopId: shop.shopId,
                                  shopName: shop.shopName,
                                  count: shop.totalRecords,
                                })
                              }
                              aria-label={`Delete orphan records for ${shop.shopName}`}
                              className="min-h-[36px] px-2.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">
                                {lang === 'ta' ? 'நீக்கு' : 'Delete'}
                              </span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ON-DEMAND RECORD INSPECTOR */}
      {inspectorOpen && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
            <div className="min-w-0">
              <h4 className="text-sm font-bold text-slate-900 truncate">
                {lang === 'ta' ? 'Upstash பதிவுகள் பார்வை' : 'On-Demand Records'}
                {' · '}
                <span className="text-[#0D6E52]">
                  {filterTable === 'all'
                    ? lang === 'ta'
                      ? 'அனைத்து அட்டவணைகள்'
                      : 'All Tables'
                    : lang === 'ta'
                      ? TABLE_LABELS[filterTable].ta
                      : TABLE_LABELS[filterTable].en}
                </span>
                {filterOrphanOnly && (
                  <span className="text-rose-700 font-semibold">
                    {' · '}
                    {lang === 'ta' ? 'அனாதை மட்டும்' : 'Orphans Only'}
                  </span>
                )}
                {filterShopId && (
                  <span className="text-slate-600 font-normal">
                    {' · '}
                    {filterShopName || filterShopId}
                  </span>
                )}
              </h4>
              <p className="text-[11px] text-slate-500">
                {lang === 'ta'
                  ? 'கடவுச்சொல் மற்றும் OTP ஹாஷ்கள் பாதுகாப்பாக மறைக்கப்பட்டுள்ளன.'
                  : 'Password & OTP hashes are stripped server-side for security.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setInspectorOpen(false)}
              aria-label="Close records inspector"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Filter & Search Toolbar */}
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
            <select
              value={filterTable}
              onChange={(e) => {
                const nextTable = e.target.value as UpstashTableName | 'all';
                setFilterTable(nextTable);
                void fetchRecords({
                  namespace: selectedNamespace,
                  table: nextTable,
                  shopId: filterShopId,
                  orphanOnly: filterOrphanOnly,
                  q: appliedQuery,
                  append: false,
                });
              }}
              aria-label="Filter by table"
              className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
            >
              <option value="all">{lang === 'ta' ? 'அனைத்து அட்டவணைகள்' : 'All Tables'}</option>
              {(Object.keys(TABLE_LABELS) as UpstashTableName[]).map((tbl) => (
                <option key={tbl} value={tbl}>
                  {lang === 'ta' ? TABLE_LABELS[tbl].ta : TABLE_LABELS[tbl].en}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                const nextOrphan = !filterOrphanOnly;
                setFilterOrphanOnly(nextOrphan);
                void fetchRecords({
                  namespace: selectedNamespace,
                  table: filterTable,
                  shopId: filterShopId,
                  orphanOnly: nextOrphan,
                  q: appliedQuery,
                  append: false,
                });
              }}
              className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                filterOrphanOnly
                  ? 'border-rose-300 bg-rose-50 text-rose-800'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <span>{lang === 'ta' ? 'அனாதை மட்டும்' : 'Orphans Only'}</span>
              {filterOrphanOnly && <X className="w-3.5 h-3.5" />}
            </button>

            {filterShopId && (
              <button
                type="button"
                onClick={() => {
                  setFilterShopId(null);
                  setFilterShopName(null);
                  void fetchRecords({
                    namespace: selectedNamespace,
                    table: filterTable,
                    shopId: null,
                    orphanOnly: filterOrphanOnly,
                    q: appliedQuery,
                    append: false,
                  });
                }}
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <span className="truncate max-w-[140px]">{filterShopName || filterShopId}</span>
                <X className="w-3.5 h-3.5 text-slate-500" />
              </button>
            )}

            <form onSubmit={handleSearchSubmit} className="flex-1 min-w-[200px] flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchDraft}
                  onChange={(e) => setSearchDraft(e.target.value)}
                  placeholder={
                    lang === 'ta'
                      ? 'ID, பெயர், மின்னஞ்சல், குறிப்பு தேடு...'
                      : 'Search ID, email, product, note...'
                  }
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                />
              </div>
              <button
                type="submit"
                disabled={recordsLoading}
                className="min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
              >
                {lang === 'ta' ? 'தேடு' : 'Fetch'}
              </button>
            </form>
          </div>

          {recordsError && (
            <div className="m-4 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-3 text-xs font-medium text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{recordsError}</span>
            </div>
          )}

          {/* Records List */}
          {recordsLoading ? (
            <div className="py-10 text-center text-xs text-slate-500">
              {lang === 'ta' ? 'பதிவுகள் ஏற்றப்படுகின்றன...' : 'Fetching records from Upstash...'}
            </div>
          ) : records.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              {lang === 'ta'
                ? 'இந்த வடிகட்டிக்கு பொருந்தும் பதிவுகள் எதுவும் இல்லை.'
                : 'No records matched this filter.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {records.map((rec) => {
                const isExpanded = Boolean(expandedIds[rec.id]);
                return (
                  <div key={rec.id} className="p-3.5 sm:px-5 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleExpand(rec.id)}
                        className="flex-1 min-w-0 flex items-start gap-2 text-left group"
                      >
                        <span className="mt-0.5 text-slate-400 group-hover:text-slate-700 shrink-0">
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-semibold text-slate-900 break-words">
                            {rec.summary}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 break-all mt-0.5">
                            {rec.id}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            <span className="font-semibold text-[#0D6E52]">
                              {lang === 'ta'
                                ? TABLE_LABELS[rec.table].ta
                                : TABLE_LABELS[rec.table].en}
                            </span>
                            {rec.isOrphan && (
                              <>
                                {' · '}
                                <span className="font-semibold text-rose-700">
                                  {lang === 'ta' ? 'அனாதை தரவு' : 'Orphan'}
                                </span>
                              </>
                            )}
                            {rec.shopName && (
                              <>
                                {' · '}
                                <span>{rec.shopName}</span>
                              </>
                            )}
                            {rec.updatedAt && (
                              <>
                                {' · '}
                                <span className="font-mono tabular-nums">
                                  {formatTimestamp(rec.updatedAt, lang)}
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(
                            rec.id,
                            lang === 'ta' ? 'பதிவு ID நகலெடுக்கப்பட்டது' : 'Record ID copied'
                          )
                        }
                        aria-label="Copy record ID"
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 shrink-0"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="ml-6 rounded-xl bg-slate-950 text-slate-100 p-3 space-y-2 overflow-hidden">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                          <span className="font-mono">metadata JSON</span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyText(
                                JSON.stringify({ id: rec.id, metadata: rec.metadata }, null, 2),
                                lang === 'ta' ? 'JSON நகலெடுக்கப்பட்டது' : 'Record JSON copied'
                              )
                            }
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" />
                            <span>{lang === 'ta' ? 'நகலெடு' : 'Copy JSON'}</span>
                          </button>
                        </div>
                        <pre className="text-[11px] leading-relaxed font-mono overflow-x-auto max-h-72 text-emerald-200/95">
                          {JSON.stringify(rec.metadata, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Footer & Load More */}
          {!recordsLoading && records.length > 0 && (
            <div className="px-4 sm:px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {records.length} {lang === 'ta' ? 'பதிவுகள் காட்டப்படுகின்றன' : 'records loaded'}
              </span>
              {hasMore && nextCursor && (
                <button
                  type="button"
                  disabled={recordsLoadingMore}
                  onClick={() =>
                    void fetchRecords({
                      namespace: selectedNamespace,
                      table: filterTable,
                      shopId: filterShopId,
                      orphanOnly: filterOrphanOnly,
                      q: appliedQuery,
                      cursor: nextCursor,
                      append: true,
                    })
                  }
                  className="min-h-[38px] px-4 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {recordsLoadingMore
                    ? '...'
                    : lang === 'ta'
                      ? 'மேலும் ஏற்று'
                      : 'Load More'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
