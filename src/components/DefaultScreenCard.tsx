import React from 'react';
import {
  LayoutGrid,
  Check,
  Receipt,
  Wallet,
  WalletCards,
  BookOpen,
  ShieldCheck,
  User,
  Store,
  Users,
  Layers,
} from 'lucide-react';
import type { Language, UserRole } from '../types/shop';
import type { DefaultScreenId } from '../hooks/useDefaultScreen';
import { getText } from '../data/i18n';

interface DefaultScreenCardProps {
  lang: Language;
  role: UserRole;
  value: DefaultScreenId;
  simpleMode?: boolean;
  onChange: (next: DefaultScreenId) => void;
  onNotify?: (msg: string) => void;
  compact?: boolean;
}

export function DefaultScreenCard({
  lang,
  role,
  value,
  simpleMode = false,
  onChange,
  onNotify,
  compact = false,
}: DefaultScreenCardProps) {
  const t = getText(lang);

  const options: Array<{
    id: DefaultScreenId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> =
    role === 'super_admin'
      ? [
          { id: 'shops', label: t.allShopsTab, icon: Store },
          { id: 'staff', label: t.allStaffTab, icon: Users },
          { id: 'presets', label: t.presetsTab, icon: Layers },
        ]
      : role === 'shop_admin'
      ? [
          ...(!simpleMode ? [{ id: 'billing' as DefaultScreenId, label: t.navBill, icon: Receipt }] : []),
          { id: 'expense' as DefaultScreenId, label: simpleMode ? t.navSimpleEntry : t.navExpense, icon: Wallet },
          { id: 'ledger' as DefaultScreenId, label: t.navLedger, icon: BookOpen },
          { id: 'personal' as DefaultScreenId, label: t.navPersonal, icon: WalletCards },
          { id: 'shop_admin' as DefaultScreenId, label: t.navShopAdmin, icon: ShieldCheck },
        ]
      : [
          ...(!simpleMode ? [{ id: 'billing' as DefaultScreenId, label: t.navBill, icon: Receipt }] : []),
          { id: 'expense' as DefaultScreenId, label: simpleMode ? t.navSimpleEntry : t.navExpense, icon: Wallet },
          { id: 'ledger' as DefaultScreenId, label: t.navLedger, icon: BookOpen },
          { id: 'personal' as DefaultScreenId, label: t.navPersonal, icon: WalletCards },
          { id: 'profile' as DefaultScreenId, label: t.navProfile, icon: User },
        ];

  const effectiveValue = simpleMode && value === 'billing' ? 'expense' : value;

  const handleSelect = (id: DefaultScreenId, label: string) => {
    if (id === value) return;
    onChange(id);
    if (onNotify) {
      onNotify(`${t.defaultScreenSavedToast}: ${label}`);
    }
  };

  if (compact) {
    return (
      <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <LayoutGrid className="w-4 h-4 text-[#0D6E52] shrink-0" />
          <span className="font-semibold text-slate-800">{t.defaultScreenTitle}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl sm:min-w-[340px]">
          {options.map((opt) => {
            const active = value === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelect(opt.id, opt.label)}
                className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold truncate transition-all ${
                  active
                    ? 'bg-white text-[#0D6E52] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3.5">
      <div className="flex items-start gap-2.5">
        <LayoutGrid className="w-4 h-4 text-[#0D6E52] shrink-0 mt-1" />
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-slate-900">{t.defaultScreenTitle}</h3>
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{t.defaultScreenDesc}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {options.map((opt) => {
          const Icon = opt.icon;
          const active = effectiveValue === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleSelect(opt.id, opt.label)}
              aria-pressed={active}
              className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-all active:scale-[0.98] ${
                active
                  ? 'bg-emerald-50/80 border-[#0D6E52] text-[#0D6E52]'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-xs sm:text-sm font-semibold truncate">{opt.label}</span>
              </span>
              {active && <Check className="w-4 h-4 text-[#0D6E52] shrink-0" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
