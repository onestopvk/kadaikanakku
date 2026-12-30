import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  HardDrive,
  Download,
  Copy,
  Upload,
  Check,
  FileText,
  AlertCircle,
} from 'lucide-react';
import type { FullShopBackupPayload, Language } from '../types/shop';
import { getText } from '../data/i18n';
import { parseFullShopBackupJson } from '../utils/localBackup';

interface LocalBackupSheetProps {
  open: boolean;
  lang: Language;
  shopName: string;
  productsCount: number;
  entriesCount: number;
  expenseCategoriesCount: number;
  contactsCount: number;
  dailyChecksCount: number;
  onBuildBackupJson: () => string;
  onRestoreBackup: (payload: FullShopBackupPayload, mode: 'merge' | 'replace') => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export function LocalBackupSheet({
  open,
  lang,
  shopName,
  productsCount,
  entriesCount,
  expenseCategoriesCount,
  contactsCount,
  dailyChecksCount,
  onBuildBackupJson,
  onRestoreBackup,
  onNotify,
  onClose,
}: LocalBackupSheetProps) {
  const t = getText(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingPayload, setPendingPayload] = useState<FullShopBackupPayload | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [copiedRecently, setCopiedRecently] = useState(false);

  useEffect(() => {
    if (open) {
      setShowPasteBox(false);
      setPasteDraft('');
      setErrorMsg(null);
      setPendingPayload(null);
      setRestoreMode('merge');
      setCopiedRecently(false);
    }
  }, [open]);

  if (!open) return null;

  const mapError = (key: 'invalid_json' | 'invalid_format' | 'empty_backup'): string => {
    if (key === 'invalid_json') return t.localRestoreErrJson;
    if (key === 'invalid_format') return t.localRestoreErrFormat;
    return t.localRestoreErrEmpty;
  };

  const handleDownload = () => {
    const json = onBuildBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kadai-kanakku-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(t.localBackupDownloaded);
  };

  const handleCopyJson = async () => {
    const json = onBuildBackupJson();
    try {
      await navigator.clipboard.writeText(json);
      setCopiedRecently(true);
      onNotify(t.localBackupCopied);
      window.setTimeout(() => setCopiedRecently(false), 2200);
    } catch {
      setShowPasteBox(true);
      setPasteDraft(json);
    }
  };

  const inspectBackupText = (rawText: string) => {
    setErrorMsg(null);
    const parsed = parseFullShopBackupJson(rawText);
    if (!parsed.ok) {
      setPendingPayload(null);
      setErrorMsg(mapError(parsed.errorKey));
      return;
    }
    setPendingPayload(parsed.payload);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg(t.localRestoreErrJson);
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      inspectBackupText(text);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmRestore = () => {
    if (!pendingPayload) return;
    onRestoreBackup(pendingPayload, restoreMode);
    onNotify(t.localRestoreSuccess);
    onClose();
  };

  const formatExportDate = (ts: number) =>
    new Date(ts).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-[28px] sm:rounded-3xl p-5 pb-safe-lg shadow-2xl max-h-[88vh] flex flex-col animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden shrink-0" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#0D6E52] flex items-center justify-center shrink-0">
              <HardDrive className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 truncate">
                {t.localBackupTitle}
              </h3>
              <p className="text-xs text-slate-500 truncate">{shopName}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1 py-4 space-y-5">
          <p className="text-xs text-slate-600 leading-relaxed">{t.localBackupDesc}</p>

          {/* Complete Shop Data Summary */}
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 text-center">
              <p className="text-[10px] text-slate-500 truncate">
                {lang === 'ta' ? 'பொருட்கள்' : 'Products'}
              </p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {productsCount}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 text-center">
              <p className="text-[10px] text-slate-500 truncate">
                {lang === 'ta' ? 'கணக்கு' : 'Ledger'}
              </p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {entriesCount}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 text-center">
              <p className="text-[10px] text-slate-500 truncate">
                {lang === 'ta' ? 'வகைகள்' : 'Categories'}
              </p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {expenseCategoriesCount}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 text-center">
              <p className="text-[10px] text-slate-500 truncate">{t.contactsCountLabel}</p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {contactsCount}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 text-center">
              <p className="text-[10px] text-slate-500 truncate">{t.dailyChecksCountLabel}</p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {dailyChecksCount}
              </p>
            </div>
          </div>

          {/* Backup Actions */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={handleDownload}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.99] transition-all"
            >
              <Download className="w-4 h-4" />
              <span>{t.downloadLocalBackup}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyJson()}
              className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.99] transition-all"
            >
              {copiedRecently ? (
                <Check className="w-4 h-4 text-[#0D6E52]" />
              ) : (
                <Copy className="w-4 h-4 text-slate-600" />
              )}
              <span>{t.copyLocalBackup}</span>
            </button>
          </div>

          {/* Restore Section */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <h4 className="text-sm font-semibold text-slate-900">{t.restoreSectionTitle}</h4>

            {!pendingPayload ? (
              <>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full min-h-[46px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <Upload className="w-4 h-4 text-slate-600" />
                  <span>{t.chooseBackupFile}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => {
                    setShowPasteBox((v) => !v);
                    setErrorMsg(null);
                  }}
                  className="w-full min-h-[40px] px-3 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{t.pasteBackupToggle}</span>
                </button>

                {showPasteBox && (
                  <div className="space-y-2">
                    <textarea
                      rows={4}
                      value={pasteDraft}
                      onChange={(e) => setPasteDraft(e.target.value)}
                      placeholder={t.pasteBackupPlaceholder}
                      className="w-full p-3 rounded-xl border border-slate-200 font-mono text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
                    />
                    <button
                      type="button"
                      disabled={!pasteDraft.trim()}
                      onClick={() => inspectBackupText(pasteDraft)}
                      className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold disabled:opacity-40"
                    >
                      {t.validateBackupBtn}
                    </button>
                  </div>
                )}

                {errorMsg && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-xl bg-emerald-50/70 border border-[#0D6E52]/30 p-3.5 space-y-3">
                <div>
                  <p className="text-sm font-bold text-slate-900">{t.restorePreviewTitle}</p>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {pendingPayload.products.length}
                    </span>{' '}
                    {lang === 'ta' ? 'பொருட்கள்' : 'Products'}
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {pendingPayload.entries.length}
                    </span>{' '}
                    {lang === 'ta' ? 'கணக்கு' : 'Ledger'}
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {pendingPayload.expenseCategories.length}
                    </span>{' '}
                    {lang === 'ta' ? 'வகைகள்' : 'Categories'}
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {pendingPayload.contacts.length}
                    </span>{' '}
                    {t.contactsCountLabel}
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {pendingPayload.dailyTodo.items.length}
                    </span>{' '}
                    {t.dailyChecksCountLabel}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {pendingPayload.shopName ? `${pendingPayload.shopName} · ` : ''}
                    {formatExportDate(pendingPayload.exportedAt)}
                  </p>
                </div>

                {/* Merge vs Replace choice */}
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setRestoreMode('merge')}
                    className={`w-full min-h-[42px] px-3 rounded-lg border text-left text-xs font-semibold flex items-center justify-between gap-2 ${
                      restoreMode === 'merge'
                        ? 'bg-white border-[#0D6E52] text-slate-900'
                        : 'bg-white/60 border-slate-200 text-slate-600'
                    }`}
                  >
                    <span>{t.restoreModeMerge}</span>
                    {restoreMode === 'merge' && <Check className="w-4 h-4 text-[#0D6E52] shrink-0" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestoreMode('replace')}
                    className={`w-full min-h-[42px] px-3 rounded-lg border text-left text-xs font-semibold flex items-center justify-between gap-2 ${
                      restoreMode === 'replace'
                        ? 'bg-white border-rose-400 text-rose-800'
                        : 'bg-white/60 border-slate-200 text-slate-600'
                    }`}
                  >
                    <span>{t.restoreModeReplace}</span>
                    {restoreMode === 'replace' && <Check className="w-4 h-4 text-rose-700 shrink-0" />}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingPayload(null);
                      setErrorMsg(null);
                    }}
                    className="min-h-[44px] rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmRestore}
                    className="min-h-[44px] rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-xs font-semibold"
                  >
                    {t.confirmRestoreBtn}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
