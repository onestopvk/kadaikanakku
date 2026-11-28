import React, { useState, useMemo, useEffect } from 'react';
import {
  Phone,
  Plus,
  Search,
  Star,
  Copy,
  Pencil,
  Trash2,
  HardDrive,
  X,
  BookUser,
} from 'lucide-react';
import type { ContactCategory, Language, ShopContact } from '../types/shop';
import type { ContactInput } from '../hooks/useImportantContacts';
import { getText } from '../data/i18n';
import { sanitizePhoneForTel } from '../utils/localBackup';

interface ContactsViewProps {
  lang: Language;
  contacts: ShopContact[];
  onAddContact: (input: ContactInput) => ShopContact | null;
  onUpdateContact: (id: string, patch: Partial<ContactInput>) => void;
  onTogglePin: (id: string) => void;
  onDeleteContact: (id: string) => void;
  onOpenLocalBackup?: () => void;
  onNotify: (msg: string) => void;
}

const CONTACT_CATEGORIES: ContactCategory[] = [
  'supplier',
  'delivery',
  'service',
  'staff',
  'customer',
  'other',
];

function getCategoryLabel(category: ContactCategory, lang: Language): string {
  const t = getText(lang);
  switch (category) {
    case 'supplier':
      return t.contactCatSupplier;
    case 'delivery':
      return t.contactCatDelivery;
    case 'service':
      return t.contactCatService;
    case 'staff':
      return t.contactCatStaff;
    case 'customer':
      return t.contactCatCustomer;
    default:
      return t.contactCatOther;
  }
}

interface ContactEditorModalProps {
  open: boolean;
  lang: Language;
  contact: ShopContact | null;
  onSave: (input: ContactInput) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
}

function ContactEditorModal({
  open,
  lang,
  contact,
  onSave,
  onDelete,
  onClose,
}: ContactEditorModalProps) {
  const t = getText(lang);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [altPhone, setAltPhone] = useState('');
  const [category, setCategory] = useState<ContactCategory>('supplier');
  const [note, setNote] = useState('');
  const [pinned, setPinned] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(contact?.name || '');
    setPhone(contact?.phone || '');
    setAltPhone(contact?.altPhone || '');
    setCategory(contact?.category || 'supplier');
    setNote(contact?.note || '');
    setPinned(Boolean(contact?.pinned));
    setConfirmDelete(false);
  }, [open, contact]);

  if (!open) return null;

  const canSave = name.trim().length > 0 && phone.trim().length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    onSave({
      name: name.trim(),
      phone: phone.trim(),
      altPhone: altPhone.trim(),
      category,
      note: note.trim(),
      pinned,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-5 pb-safe shadow-xl border border-slate-200 max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden shrink-0" />

        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 shrink-0">
          <h3 className="text-base font-bold text-slate-900">
            {contact ? t.editContact : t.addContact}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 pt-4 space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.contactNameLabel} *
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.contactNamePlaceholder}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.contactPhoneLabel} *
              </label>
              <input
                type="tel"
                inputMode="tel"
                required
                maxLength={24}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t.contactPhonePlaceholder}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.contactAltPhoneLabel}
              </label>
              <input
                type="tel"
                inputMode="tel"
                maxLength={24}
                value={altPhone}
                onChange={(e) => setAltPhone(e.target.value)}
                placeholder={t.contactPhonePlaceholder}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              {t.categoryLabel}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {CONTACT_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                      active
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {getCategoryLabel(cat, lang)}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.contactNoteLabel}
            </label>
            <input
              type="text"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.contactNotePlaceholder}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
            />
          </div>

          <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
            <span className="text-sm font-medium text-slate-700">{t.pinContactLabel}</span>
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="w-5 h-5 accent-[#0D6E52] rounded"
            />
          </label>

          <div className="pt-2 space-y-2">
            <button
              type="submit"
              disabled={!canSave}
              className="w-full min-h-[48px] rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-sm font-semibold disabled:opacity-40 active:scale-[0.99] transition-all"
            >
              {t.save}
            </button>

            {contact && onDelete && (
              <div>
                {confirmDelete ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="min-h-[44px] rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold"
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(contact.id);
                        onClose();
                      }}
                      className="min-h-[44px] rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold"
                    >
                      {t.delete}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="w-full min-h-[42px] rounded-xl text-rose-700 hover:bg-rose-50 text-xs font-semibold"
                  >
                    {t.delete}
                  </button>
                )}
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

export function ContactsView({
  lang,
  contacts,
  onAddContact,
  onUpdateContact,
  onTogglePin,
  onDeleteContact,
  onOpenLocalBackup,
  onNotify,
}: ContactsViewProps) {
  const t = getText(lang);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'pinned' | ContactCategory>('all');
  const [addingContact, setAddingContact] = useState(false);
  const [editingContact, setEditingContact] = useState<ShopContact | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const pinnedCount = useMemo(() => contacts.filter((c) => c.pinned).length, [contacts]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contacts.filter((c) => {
      if (activeFilter === 'pinned' && !c.pinned) return false;
      if (activeFilter !== 'all' && activeFilter !== 'pinned' && c.category !== activeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.altPhone || '').toLowerCase().includes(q) ||
        c.note.toLowerCase().includes(q)
      );
    });
  }, [contacts, searchQuery, activeFilter]);

  const handleCopyNumber = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      onNotify(t.numberCopied);
    } catch {
      onNotify(phone);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Summary & Actions */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#0D6E52] flex items-center justify-center shrink-0">
            <BookUser className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 truncate">{t.contactsTitle}</h2>
            <p className="text-xs text-slate-500 truncate">
              <span className="font-mono tabular-nums font-semibold text-slate-700">
                {contacts.length}
              </span>{' '}
              {t.contactsCountLabel}
              <span aria-hidden="true"> · </span>
              {t.contactsLocalSub}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenLocalBackup && (
            <button
              type="button"
              onClick={onOpenLocalBackup}
              className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition-all"
            >
              <HardDrive className="w-4 h-4 text-slate-600" />
              <span>{t.localBackupShort}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setAddingContact(true)}
            className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addContact}</span>
          </button>
        </div>
      </div>

      {/* Search & Category Filter Row */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchContacts}
            className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/30 focus:border-[#0D6E52]"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.all} ({contacts.length})
          </button>

          {pinnedCount > 0 && (
            <button
              type="button"
              onClick={() => setActiveFilter('pinned')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors ${
                activeFilter === 'pinned'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              <Star className="w-3.5 h-3.5" />
              <span>
                {t.pinnedContacts} ({pinnedCount})
              </span>
            </button>
          )}

          {CONTACT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveFilter(cat)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                activeFilter === cat
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              {getCategoryLabel(cat, lang)}
            </button>
          ))}
        </div>
      </div>

      {/* Contact List */}
      {contacts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-12 px-5 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <BookUser className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-sm mx-auto">
            <p className="text-sm font-semibold text-slate-900">{t.noContactsYet}</p>
            <p className="text-xs text-slate-500 leading-relaxed">{t.noContactsSub}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setAddingContact(true)}
              className="min-h-[44px] px-4 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addContact}</span>
            </button>
            {onOpenLocalBackup && (
              <button
                type="button"
                onClick={onOpenLocalBackup}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center gap-2"
              >
                <HardDrive className="w-4 h-4" />
                <span>{t.localBackupShort}</span>
              </button>
            )}
          </div>
        </div>
      ) : filteredContacts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-10 px-4 text-center">
          <p className="text-sm font-medium text-slate-600">{t.noMatchingContacts}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {filteredContacts.map((contact) => {
            const safeTel = sanitizePhoneForTel(contact.phone);
            const safeAltTel = contact.altPhone ? sanitizePhoneForTel(contact.altPhone) : '';
            const isConfirmingDelete = confirmDeleteId === contact.id;

            return (
              <div
                key={contact.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                        {contact.name}
                      </h3>
                      {contact.pinned && (
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0" />
                      )}
                    </div>

                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      <span>{getCategoryLabel(contact.category, lang)}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums font-semibold text-slate-800">
                        {contact.phone}
                      </span>
                      {contact.altPhone && (
                        <>
                          <span aria-hidden="true"> / </span>
                          {safeAltTel ? (
                            <a
                              href={`tel:${safeAltTel}`}
                              className="font-mono tabular-nums text-slate-600 hover:text-[#0D6E52] underline-offset-2 hover:underline"
                            >
                              {contact.altPhone}
                            </a>
                          ) : (
                            <span className="font-mono tabular-nums">{contact.altPhone}</span>
                          )}
                        </>
                      )}
                    </p>

                    {contact.note && (
                      <p className="text-xs text-slate-600 mt-2 leading-relaxed break-words">
                        {contact.note}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onTogglePin(contact.id)}
                    aria-label={t.pinContactLabel}
                    className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      contact.pinned
                        ? 'text-amber-500 bg-amber-50'
                        : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'
                    }`}
                  >
                    <Star
                      className={`w-4 h-4 ${contact.pinned ? 'fill-amber-400' : ''}`}
                    />
                  </button>
                </div>

                {/* Action Row */}
                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {safeTel ? (
                      <a
                        href={`tel:${safeTel}`}
                        className="min-h-[42px] px-3.5 rounded-xl bg-[#0D6E52] hover:bg-[#09543E] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition-all"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>{t.callNow}</span>
                      </a>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => void handleCopyNumber(contact.phone)}
                      aria-label={t.copyNumber}
                      className="min-h-[42px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t.copyNumber}</span>
                    </button>
                  </div>

                  {isConfirmingDelete ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
                      >
                        {t.cancel}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteContact(contact.id);
                          setConfirmDeleteId(null);
                          onNotify(t.contactDeletedToast);
                        }}
                        className="min-h-[40px] px-3 rounded-lg bg-rose-700 text-white text-xs font-semibold"
                      >
                        {t.delete}
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditingContact(contact)}
                        aria-label={t.editContact}
                        className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(contact.id)}
                        aria-label={t.delete}
                        className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-slate-200 text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Contact Modal */}
      <ContactEditorModal
        open={addingContact || Boolean(editingContact)}
        lang={lang}
        contact={editingContact}
        onSave={(input) => {
          if (editingContact) {
            onUpdateContact(editingContact.id, input);
            onNotify(t.contactUpdatedToast);
          } else {
            onAddContact(input);
            onNotify(t.contactSavedToast);
          }
        }}
        onDelete={
          editingContact
            ? (id) => {
                onDeleteContact(id);
                onNotify(t.contactDeletedToast);
              }
            : undefined
        }
        onClose={() => {
          setAddingContact(false);
          setEditingContact(null);
        }}
      />
    </div>
  );
}
