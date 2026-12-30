import React from 'react';
import { ArrowRight, Download, ShieldCheck, Smartphone } from 'lucide-react';
import type { Language } from '../types/shop';
import type { AvailableAppUpdate } from '../hooks/useAppUpdateCheck';
import { ActionButton, BottomSheet, SurfaceCard } from './ui';

interface AppUpdateModalProps {
  update: AvailableAppUpdate | null;
  lang: Language;
  onDismiss: () => void;
}

function formatBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AppUpdateModal({ update, lang, onDismiss }: AppUpdateModalProps) {
  if (!update) return null;

  const ta = lang === 'ta';
  const sizeLabel = formatBytes(update.sizeBytes);

  const handleUpdateNow = () => {
    try {
      window.open(update.downloadUrl, '_system');
    } catch {
      window.location.href = update.downloadUrl;
    }
    onDismiss();
  };

  return (
    <BottomSheet
      open={Boolean(update)}
      onClose={onDismiss}
      title={ta ? 'புதிய புதுப்பிப்பு உள்ளது' : 'Update Available'}
      subtitle={
        ta
          ? 'சிறந்த வேகம் மற்றும் புதிய வசதிகளுடன் புதிய பதிப்பு தயாராக உள்ளது.'
          : 'A newer version of Kadai Kanakku is ready to install.'
      }
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <ActionButton variant="secondary" size="lg" onClick={onDismiss}>
            {ta ? 'பின்னர்' : 'Later'}
          </ActionButton>
          <ActionButton variant="primary" size="lg" onClick={handleUpdateNow}>
            <Download className="w-4 h-4" />
            <span>{ta ? 'புதுப்பி' : 'Update Now'}</span>
          </ActionButton>
        </div>
      }
    >
      <div className="space-y-4">
        <SurfaceCard muted className="rounded-2xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#E8F5F0] text-[#0D6E52] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">
                {ta ? 'பதிப்பு' : 'Version'}
              </p>
              <div className="flex items-center gap-2 mt-0.5 font-mono text-sm font-bold tabular-nums">
                <span className="text-slate-500">v{update.currentVersion}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#0D6E52] shrink-0" />
                <span className="text-[#0D6E52]">v{update.latestVersion}</span>
              </div>
            </div>
          </div>

          {sizeLabel && (
            <span className="px-2.5 py-1 rounded-full bg-white text-slate-600 text-[11px] font-mono font-semibold shrink-0 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
              {sizeLabel}
            </span>
          )}
        </SurfaceCard>

        <div className="flex items-start gap-2.5 px-1 text-xs text-slate-600 leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-[#0D6E52] shrink-0 mt-0.5" />
          <p>
            {ta
              ? 'உங்கள் பழைய தரவு மற்றும் கணக்கு எதுவும் அழியாது. பதிவிறக்கம் முடிந்ததும் "Update / Install" என்பதைத் தட்டவும்.'
              : 'Your data and login stay safe. Once the download finishes, tap the APK notification and choose Update.'}
          </p>
        </div>
      </div>
    </BottomSheet>
  );
}
