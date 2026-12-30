import React, { useEffect } from 'react';
import { ChevronRight, X } from 'lucide-react';

/* -------------------------------------------------------------------------- */
/* SurfaceCard                                                                 */
/* -------------------------------------------------------------------------- */

interface SurfaceCardProps extends React.HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
  muted?: boolean;
}

export function SurfaceCard({
  padded = true,
  muted = false,
  className = '',
  children,
  ...rest
}: SurfaceCardProps) {
  return (
    <div
      className={`rounded-2xl ${
        muted
          ? 'bg-slate-100/80 border border-slate-900/[0.04]'
          : 'surface-card'
      } ${padded ? 'p-4 sm:p-5' : 'overflow-hidden'} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* ActionButton                                                                */
/* -------------------------------------------------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-[#0D6E52] hover:bg-[#09543E] text-white shadow-[0_2px_8px_rgba(13,110,82,0.22)]',
  secondary:
    'bg-white hover:bg-slate-50 text-slate-900 border border-slate-900/10 shadow-[0_1px_2px_rgba(15,23,42,0.04)]',
  soft:
    'bg-[#E8F5F0] hover:bg-[#D7EEE5] text-[#0D6E52]',
  ghost:
    'bg-transparent hover:bg-slate-900/[0.05] text-slate-700',
  danger:
    'bg-rose-600 hover:bg-rose-700 text-white shadow-[0_2px_8px_rgba(220,38,38,0.18)]',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'min-h-[38px] px-3 text-xs rounded-xl gap-1.5',
  md: 'min-h-[44px] px-4 text-sm rounded-xl gap-2',
  lg: 'min-h-[50px] px-5 text-[15px] rounded-2xl gap-2',
};

export function ActionButton({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  type = 'button',
  className = '',
  children,
  ...rest
}: ActionButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center font-semibold leading-snug whitespace-nowrap transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${
        BUTTON_VARIANTS[variant]
      } ${BUTTON_SIZES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* SegmentedControl                                                            */
/* -------------------------------------------------------------------------- */

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  badge?: string | number;
  icon?: React.ReactNode;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  fullWidth = true,
  className = '',
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      className={`inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`${fullWidth ? 'flex-1' : ''} inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold leading-snug transition-all cursor-pointer ${
              size === 'sm' ? 'min-h-[34px] px-2.5 text-xs' : 'min-h-[40px] px-3 text-[13px]'
            } ${
              active
                ? 'bg-white text-slate-900 shadow-[0_1px_3px_rgba(15,23,42,0.1)]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {opt.icon}
            <span className="whitespace-nowrap">{opt.label}</span>
            {opt.badge !== undefined && (
              <span
                className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-full ${
                  active
                    ? 'bg-[#E8F5F0] text-[#0D6E52]'
                    : 'bg-slate-300/60 text-slate-600'
                }`}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* SectionHeader                                                               */
/* -------------------------------------------------------------------------- */

interface SectionHeaderProps {
  title: string;
  action?: React.ReactNode;
  className?: string;
}

export function SectionHeader({ title, action, className = '' }: SectionHeaderProps) {
  return (
    <div className={`flex items-center justify-between gap-3 px-1 ${className}`}>
      <h2 className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-500">
        {title}
      </h2>
      {action}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* ListRow                                                                     */
/* -------------------------------------------------------------------------- */

interface ListRowProps {
  icon?: React.ReactNode;
  iconTone?: 'brand' | 'neutral' | 'danger' | 'upi' | 'amber';
  title: string;
  subtitle?: string;
  trailing?: React.ReactNode;
  showChevron?: boolean;
  danger?: boolean;
  onClick?: () => void;
  className?: string;
}

const ICON_TONES = {
  brand: 'bg-[#E8F5F0] text-[#0D6E52]',
  neutral: 'bg-slate-100 text-slate-600',
  danger: 'bg-rose-50 text-rose-600',
  upi: 'bg-sky-50 text-sky-600',
  amber: 'bg-amber-50 text-amber-600',
};

export function ListRow({
  icon,
  iconTone = 'neutral',
  title,
  subtitle,
  trailing,
  showChevron = false,
  danger = false,
  onClick,
  className = '',
}: ListRowProps) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3.5 text-left transition-colors ${
        onClick ? 'hover:bg-slate-50 active:bg-slate-100/80 cursor-pointer' : ''
      } ${className}`}
    >
      {icon && (
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            ICON_TONES[danger ? 'danger' : iconTone]
          }`}
        >
          {icon}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p
          className={`text-[15px] font-semibold leading-snug ${
            danger ? 'text-rose-600' : 'text-slate-900'
          }`}
        >
          {title}
        </p>
        {subtitle && (
          <p className="text-xs text-slate-500 mt-0.5 leading-snug truncate">
            {subtitle}
          </p>
        )}
      </div>
      {trailing && <div className="shrink-0 flex items-center gap-2">{trailing}</div>}
      {showChevron && <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />}
    </Tag>
  );
}

/* -------------------------------------------------------------------------- */
/* BottomSheet                                                                 */
/* -------------------------------------------------------------------------- */

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  footer?: React.ReactNode;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  footer,
  maxWidthClass = 'sm:max-w-lg',
  children,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />
      <div
        className={`relative w-full ${maxWidthClass} max-h-[90vh] flex flex-col bg-white rounded-t-[28px] sm:rounded-3xl shadow-2xl animate-sheet-up overflow-hidden`}
      >
        {/* Mobile drag handle */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden shrink-0">
          <span className="w-10 h-1 rounded-full bg-slate-300/80" />
        </div>

        {(title || subtitle) && (
          <div className="flex items-start justify-between gap-3 px-5 pt-3 sm:pt-5 pb-3 border-b border-slate-100 shrink-0">
            <div className="min-w-0">
              {title && (
                <h2 className="text-lg font-bold tracking-tight text-slate-900 leading-snug">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="text-xs text-slate-500 mt-0.5 leading-snug">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200/80 text-slate-600 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-5 py-4 pb-safe-lg">{children}</div>

        {footer && (
          <div className="px-5 pt-3 pb-safe-lg border-t border-slate-100 bg-white shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* StatTile                                                                    */
/* -------------------------------------------------------------------------- */

interface StatTileProps {
  label: string;
  value: string;
  tone?: 'default' | 'income' | 'expense' | 'upi';
  compact?: boolean;
}

const STAT_TONES = {
  default: 'text-slate-900',
  income: 'text-[#0D6E52]',
  expense: 'text-rose-600',
  upi: 'text-sky-600',
};

export function StatTile({ label, value, tone = 'default', compact = false }: StatTileProps) {
  return (
    <div className={compact ? 'space-y-0.5' : 'space-y-1'}>
      <p className="text-[11px] font-medium text-slate-500 leading-snug">{label}</p>
      <p
        className={`font-bold tabular-nums tracking-tight leading-none ${
          compact ? 'text-base' : 'text-xl sm:text-2xl'
        } ${STAT_TONES[tone]}`}
      >
        {value}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* EmptyState                                                                  */
/* -------------------------------------------------------------------------- */

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon, title, subtitle, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center px-6 py-12">
      <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
        {icon}
      </div>
      <p className="text-sm font-semibold text-slate-700 leading-snug">{title}</p>
      {subtitle && (
        <p className="text-xs text-slate-500 mt-1 max-w-[260px] leading-relaxed">{subtitle}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
