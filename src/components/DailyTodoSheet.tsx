import React, { useState, useEffect, useMemo } from 'react';
import { X, Plus, Check, Trash2, RotateCcw, ListChecks, Sunrise, Moon } from 'lucide-react';
import type { DailyTodoItem, DailyTodoPhase, Language } from '../types/shop';
import { getText } from '../data/i18n';

interface DailyTodoSheetProps {
  open: boolean;
  lang: Language;
  shopName: string;
  items: DailyTodoItem[];
  doneCount: number;
  totalCount: number;
  onEnsureCurrentDay: () => void;
  onAdd: (text: string, phase: DailyTodoPhase) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onResetToday: (phase?: DailyTodoPhase) => void;
  onClose: () => void;
}

export function DailyTodoSheet({
  open,
  lang,
  shopName,
  items,
  doneCount,
  totalCount,
  onEnsureCurrentDay,
  onAdd,
  onToggle,
  onDelete,
  onResetToday,
  onClose,
}: DailyTodoSheetProps) {
  const t = getText(lang);
  const [activePhase, setActivePhase] = useState<DailyTodoPhase>('open');
  const [draft, setDraft] = useState('');

  const openItems = useMemo(
    () => items.filter((item) => item.phase !== 'close'),
    [items]
  );
  const closeItems = useMemo(
    () => items.filter((item) => item.phase === 'close'),
    [items]
  );

  const openDone = useMemo(() => openItems.filter((i) => i.done).length, [openItems]);
  const closeDone = useMemo(() => closeItems.filter((i) => i.done).length, [closeItems]);

  useEffect(() => {
    if (open) {
      onEnsureCurrentDay();
      setDraft('');
      // Default to Shop Close when all Shop Open tasks are done and closing tasks remain
      const allOpenFinished = openItems.length > 0 && openDone === openItems.length;
      const hasRemainingClose = closeItems.length > 0 && closeDone < closeItems.length;
      setActivePhase(allOpenFinished && hasRemainingClose ? 'close' : 'open');
    }
    // Only evaluate initial tab when sheet transitions to open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, onEnsureCurrentDay]);

  if (!open) return null;

  const todayLabel = new Date().toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    weekday: 'short',
  });

  const activeItems = activePhase === 'open' ? openItems : closeItems;
  const activeDone = activePhase === 'open' ? openDone : closeDone;
  const activeTotal = activeItems.length;
  const activeProgressPct = activeTotal > 0 ? Math.round((activeDone / activeTotal) * 100) : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onAdd(draft, activePhase);
    setDraft('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-5 pb-safe shadow-xl border border-slate-200 max-h-[86vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden shrink-0" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#0D6E52] flex items-center justify-center shrink-0">
              <ListChecks className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 truncate">{t.dailyTodoTitle}</h3>
              <p className="text-xs text-slate-500 truncate">
                {shopName} · {todayLabel}
                {totalCount > 0 && (
                  <>
                    {' · '}
                    <span className="font-mono tabular-nums font-semibold text-[#0D6E52]">
                      {doneCount}/{totalCount}
                    </span>
                  </>
                )}
              </p>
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

        {/* Shop Open / Shop Close Segmented Tabs */}
        <div
          role="tablist"
          aria-label={t.dailyTodoTitle}
          className="grid grid-cols-2 gap-1 p-1 mt-3 rounded-xl bg-slate-100 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activePhase === 'open'}
            onClick={() => setActivePhase('open')}
            className={`min-h-[44px] px-3 rounded-lg flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold transition-all ${
              activePhase === 'open'
                ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sunrise
              className={`w-4 h-4 shrink-0 ${
                activePhase === 'open' ? 'text-amber-600' : 'text-slate-400'
              }`}
            />
            <span className="truncate">{t.todoTabOpen}</span>
            <span
              className={`font-mono tabular-nums text-[11px] font-bold shrink-0 ${
                openItems.length > 0 && openDone === openItems.length
                  ? 'text-[#0D6E52]'
                  : activePhase === 'open'
                    ? 'text-slate-700'
                    : 'text-slate-500'
              }`}
            >
              {openDone}/{openItems.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activePhase === 'close'}
            onClick={() => setActivePhase('close')}
            className={`min-h-[44px] px-3 rounded-lg flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold transition-all ${
              activePhase === 'close'
                ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Moon
              className={`w-4 h-4 shrink-0 ${
                activePhase === 'close' ? 'text-indigo-600' : 'text-slate-400'
              }`}
            />
            <span className="truncate">{t.todoTabClose}</span>
            <span
              className={`font-mono tabular-nums text-[11px] font-bold shrink-0 ${
                closeItems.length > 0 && closeDone === closeItems.length
                  ? 'text-[#0D6E52]'
                  : activePhase === 'close'
                    ? 'text-slate-700'
                    : 'text-slate-500'
              }`}
            >
              {closeDone}/{closeItems.length}
            </span>
          </button>
        </div>

        {/* Active Tab Progress Track */}
        {activeTotal > 0 && (
          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden mt-3 shrink-0">
            <div
              className="h-full bg-[#0D6E52] transition-all duration-200"
              style={{ width: `${activeProgressPct}%` }}
            />
          </div>
        )}

        {/* Quick Add Form (adds into active tab) */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2 mt-3 mb-2 shrink-0">
          <input
            type="text"
            maxLength={100}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              activePhase === 'open' ? t.todoAddOpenPlaceholder : t.todoAddClosePlaceholder
            }
            className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label={t.apply}
            className="min-h-[44px] min-w-[44px] px-3.5 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white font-semibold text-sm flex items-center justify-center gap-1 disabled:opacity-40 active:scale-[0.98] transition-all shrink-0"
          >
            <Plus className="w-4 h-4" />
          </button>
        </form>

        {/* Active Tab Checklist Items */}
        <div role="tabpanel" className="overflow-y-auto divide-y divide-slate-100 flex-1 my-1">
          {activeItems.length === 0 ? (
            <p className="py-8 text-center text-xs sm:text-sm text-slate-500">
              {activePhase === 'open' ? t.todoEmptyOpen : t.todoEmptyClose}
            </p>
          ) : (
            activeItems.map((item) => (
              <div key={item.id} className="flex items-center gap-2 py-1.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={item.done}
                  onClick={() => onToggle(item.id)}
                  className="flex-1 min-h-[46px] px-1.5 rounded-xl hover:bg-slate-50 flex items-center gap-3 text-left transition-colors"
                >
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      item.done
                        ? 'bg-[#0D6E52] border-[#0D6E52] text-white'
                        : 'bg-white border-slate-300 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                  </span>
                  <span
                    className={`text-sm leading-snug break-words ${
                      item.done ? 'line-through text-slate-400' : 'text-slate-900 font-medium'
                    }`}
                  >
                    {item.text}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  aria-label={t.delete}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-700 hover:bg-rose-50 shrink-0 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Quiet Footer: Local-only note + Uncheck active tab */}
        <div className="pt-3 mt-1 border-t border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-slate-500 leading-snug">{t.dailyTodoLocalNote}</p>
          {activeDone > 0 && (
            <button
              type="button"
              onClick={() => onResetToday(activePhase)}
              className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.dailyTodoReset}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
