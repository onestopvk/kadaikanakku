import React, { useMemo, useState } from 'react';
import {
  Check,
  ListChecks,
  Moon,
  Pencil,
  Plus,
  RotateCcw,
  Sunrise,
  Trash2,
  X,
} from 'lucide-react';
import type { DailyTodoItem, DailyTodoPhase, Language } from '../types/shop';
import { getText } from '../data/i18n';
import { SegmentedControl, SurfaceCard } from './ui';

interface ChecklistSettingsPanelProps {
  lang: Language;
  items: DailyTodoItem[];
  onAdd: (text: string, phase: DailyTodoPhase) => void;
  onUpdate: (id: string, patch: { text?: string; phase?: DailyTodoPhase }) => void;
  onDelete: (id: string) => void;
  onResetToday: (phase?: DailyTodoPhase) => void;
  onNotify?: (msg: string) => void;
}

export function ChecklistSettingsPanel({
  lang,
  items,
  onAdd,
  onUpdate,
  onDelete,
  onResetToday,
  onNotify,
}: ChecklistSettingsPanelProps) {
  const t = getText(lang);
  const ta = lang === 'ta';

  const [phase, setPhase] = useState<DailyTodoPhase>('open');
  const [editMode, setEditMode] = useState(false);
  const [newText, setNewText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editPhase, setEditPhase] = useState<DailyTodoPhase>('open');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openItems = useMemo(() => items.filter((i) => i.phase !== 'close'), [items]);
  const closeItems = useMemo(() => items.filter((i) => i.phase === 'close'), [items]);
  const visibleItems = phase === 'open' ? openItems : closeItems;
  const doneInPhase = visibleItems.filter((i) => i.done).length;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newText.trim();
    if (!cleaned) return;
    onAdd(cleaned, phase);
    setNewText('');
    onNotify?.(ta ? 'புதிய பணி சேர்க்கப்பட்டது' : 'Checklist item added');
  };

  const startEdit = (item: DailyTodoItem) => {
    setConfirmDeleteId(null);
    setEditingId(item.id);
    setEditText(item.text);
    setEditPhase(item.phase === 'close' ? 'close' : 'open');
  };

  const saveEdit = () => {
    if (!editingId) return;
    const cleaned = editText.trim();
    if (!cleaned) return;
    onUpdate(editingId, { text: cleaned, phase: editPhase });
    setEditingId(null);
    setEditText('');
    onNotify?.(ta ? 'பணி புதுப்பிக்கப்பட்டது' : 'Checklist item updated');
  };

  return (
    <div className="space-y-4">
      {/* Header + Edit Mode Toggle */}
      <SurfaceCard className="rounded-3xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-[#0D6E52] shrink-0" />
              <h3 className="text-base font-bold text-slate-900">
                {ta ? 'தினசரி பட்டியல் நிர்வாகம்' : 'Manage Daily Checklist'}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-1 leading-snug">
              {editMode
                ? ta
                  ? 'திருத்த முறை இயக்கப்பட்டுள்ளது — சேர்க்க, மாற்ற அல்லது நீக்கலாம்.'
                  : 'Edit mode is ON — you can add, modify, or delete tasks.'
                : ta
                ? 'பணிகளைச் சேர்க்க, மாற்ற அல்லது நீக்க திருத்த பொத்தானை இயக்கவும்.'
                : 'Turn on Edit to add, modify, or delete checklist tasks.'}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={editMode}
            aria-label={ta ? 'திருத்த முறை' : 'Edit checklist mode'}
            onClick={() => {
              setEditMode((v) => {
                const next = !v;
                if (!next) {
                  setEditingId(null);
                  setConfirmDeleteId(null);
                }
                return next;
              });
            }}
            className="flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <span
              className={`text-xs font-semibold ${
                editMode ? 'text-[#0D6E52]' : 'text-slate-500'
              }`}
            >
              {ta ? 'திருத்து' : 'Edit'}
            </span>
            <span
              className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                editMode ? 'bg-[#0D6E52]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                  editMode ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </span>
          </button>
        </div>

        <SegmentedControl<DailyTodoPhase>
          value={phase}
          onChange={(next) => {
            setPhase(next);
            setEditingId(null);
            setConfirmDeleteId(null);
          }}
          options={[
            {
              value: 'open',
              label: t.todoTabOpen,
              badge: openItems.length,
              icon: <Sunrise className="w-4 h-4 text-amber-500" />,
            },
            {
              value: 'close',
              label: t.todoTabClose,
              badge: closeItems.length,
              icon: <Moon className="w-4 h-4 text-indigo-500" />,
            },
          ]}
        />

        {editMode && (
          <form onSubmit={handleAdd} className="flex items-center gap-2">
            <input
              type="text"
              maxLength={100}
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder={
                phase === 'open'
                  ? ta
                    ? 'புதிய திறப்பு பணி சேர்...'
                    : 'Add shop open task...'
                  : ta
                  ? 'புதிய மூடல் பணி சேர்...'
                  : 'Add shop close task...'
              }
              className="flex-1 min-w-0 min-h-[46px] px-4 rounded-2xl bg-slate-100/80 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30"
            />
            <button
              type="submit"
              disabled={!newText.trim()}
              className="min-h-[46px] px-4 rounded-2xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 active:scale-[0.97] transition-all shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{ta ? 'சேர்' : 'Add'}</span>
            </button>
          </form>
        )}
      </SurfaceCard>

      {/* Checklist Items List (Edit / Move Phase / Delete only when Edit toggle is ON) */}
      <SurfaceCard padded={false} className="rounded-3xl">
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-100">
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-slate-500">
            {phase === 'open' ? t.todoTabOpen : t.todoTabClose} · {visibleItems.length}
          </p>
          {editMode && doneInPhase > 0 && (
            <button
              type="button"
              onClick={() => {
                onResetToday(phase);
                onNotify?.(ta ? 'இன்றைய டிக் அழிக்கப்பட்டது' : "Today's checks reset");
              }}
              className="min-h-[32px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/70 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{t.dailyTodoReset}</span>
            </button>
          )}
        </div>

        {visibleItems.length === 0 ? (
          <div className="py-10 px-4 text-center">
            <p className="text-sm font-semibold text-slate-600">{t.dailyTodoEmpty}</p>
            <p className="text-xs text-slate-500 mt-1">
              {ta
                ? 'மேலே புதிய பணியைத் தட்டச்சு செய்து சேர்க்கவும்.'
                : 'Use the field above to add your first task.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleItems.map((item) => {
              const isEditing = editingId === item.id;
              const confirmingDelete = confirmDeleteId === item.id;

              if (isEditing) {
                return (
                  <div key={item.id} className="p-4 bg-slate-50/80 space-y-3">
                    <input
                      type="text"
                      maxLength={100}
                      value={editText}
                      autoFocus
                      onChange={(e) => setEditText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          saveEdit();
                        } else if (e.key === 'Escape') {
                          setEditingId(null);
                        }
                      }}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-900/10 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70">
                        <button
                          type="button"
                          onClick={() => setEditPhase('open')}
                          className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                            editPhase === 'open'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          <Sunrise className="w-3.5 h-3.5 text-amber-500" />
                          <span>{t.todoTabOpen}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditPhase('close')}
                          className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                            editPhase === 'close'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          <Moon className="w-3.5 h-3.5 text-indigo-500" />
                          <span>{t.todoTabClose}</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-h-[36px] px-3 rounded-xl bg-white border border-slate-900/10 text-xs font-semibold text-slate-600 cursor-pointer"
                        >
                          {t.cancel}
                        </button>
                        <button
                          type="button"
                          disabled={!editText.trim()}
                          onClick={saveEdit}
                          className="min-h-[36px] px-3.5 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{t.save}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={item.id}
                  className="px-4 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 flex items-center gap-2.5">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        item.done ? 'bg-[#0D6E52]' : 'bg-slate-300'
                      }`}
                    />
                    <p
                      className={`text-sm font-medium leading-snug break-words ${
                        item.done ? 'text-slate-500 line-through' : 'text-slate-900'
                      }`}
                    >
                      {item.text}
                    </p>
                  </div>

                  {editMode && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        aria-label={t.backToEdit}
                        className="min-h-[36px] min-w-[36px] rounded-xl text-slate-500 hover:text-[#0D6E52] hover:bg-[#E8F5F0] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>

                      {confirmingDelete ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDelete(item.id);
                              setConfirmDeleteId(null);
                              onNotify?.(ta ? 'பணி நீக்கப்பட்டது' : 'Checklist item deleted');
                            }}
                            className="min-h-[34px] px-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            {t.delete}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[34px] min-w-[32px] rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={t.delete}
                          className="min-h-[36px] min-w-[36px] rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
