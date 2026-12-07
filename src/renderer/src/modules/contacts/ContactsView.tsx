import { type ContactBulkOp, cleanContactInput, parseTagList, validateContact } from '@shared/contacts'
import type { Contact } from '@shared/types'
import { useAtomValue } from 'jotai'
import { Pencil } from 'lucide-react'
import { type ReactNode, useMemo, useRef, useState } from 'react'
import {
  askConfirm,
  btnDanger,
  btnPrimary,
  btnSecondary,
  field,
  iconBtn,
  ListRow,
  listBox,
  Modal,
  useToast,
} from '../../components/ui'
import { contactsAtom } from '../../store/atoms'

const message = (error: unknown): string =>
  error instanceof Error ? error.message : 'Operazione non riuscita.'

/** Rubrica: contatti, filtro «da richiamare», modifica ed eliminazione, import da CSV o vCard. */
export function ContactsView() {
  const contacts = useAtomValue(contactsAtom)
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Contact | 'new' | null>(null)
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkTags, setBulkTags] = useState('')

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return contacts
      .filter(
        (c) =>
          !q ||
          [c.name, c.email, c.phone, c.company, c.tags.join(' ')].some((v) => v.toLowerCase().includes(q)),
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'it'))
  }, [contacts, query])

  const knownIds = useMemo(() => new Set(contacts.map((c) => c.id)), [contacts])
  const selectedCount = useMemo(
    () => [...selected].filter((id) => knownIds.has(id)).length,
    [selected, knownIds],
  )
  const allVisibleOn = visible.length > 0 && visible.every((c) => selected.has(c.id))

  const toggleOne = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const toggleAll = () =>
    setSelected((prev) => {
      const next = new Set(prev)
      for (const c of visible) {
        if (allVisibleOn) next.delete(c.id)
        else next.add(c.id)
      }
      return next
    })

  /** Applica un'operazione a tutta la selezione in una sola chiamata. */
  const runBulk = async (op: ContactBulkOp) => {
    const ids = [...selected].filter((id) => knownIds.has(id))
    if (ids.length === 0) return
    setBusy(true)
    try {
      const changed = await window.desktop.contacts.bulk({ ids, op })
      if (op.kind === 'remove') setSelected(new Set())
      if (op.kind === 'addTags' || op.kind === 'removeTags') setBulkTags('')
      toast(
        'info',
        op.kind === 'remove' ? `Eliminati ${changed} contatti.` : `Aggiornati ${changed} contatti.`,
      )
    } catch (error) {
      toast('error', message(error))
    } finally {
      setBusy(false)
    }
  }

  const removeSelected = () => {
    void askConfirm({
      title: `Eliminare ${selectedCount} contatti?`,
      text: 'I contatti selezionati vengono tolti dalla rubrica.',
      confirmLabel: 'Elimina',
      danger: true,
    }).then((ok) => {
      if (ok) void runBulk({ kind: 'remove' })
    })
  }

  const remove = (c: Contact) => {
    void askConfirm({
      title: `Eliminare «${c.name}»?`,
      text: 'Il contatto viene tolto dalla rubrica.',
      confirmLabel: 'Elimina',
      danger: true,
    }).then(async (ok) => {
      if (!ok) return
      try {
        await window.desktop.contacts.remove(c.id)
      } catch (error) {
        toast('error', message(error))
      }
    })
  }

  const importFile = async (file: File) => {
    setBusy(true)
    try {
      const text = await file.text()
      const r = await window.desktop.contacts.importFile(file.name, text)
      if (r.imported === 0 && r.skipped === 0) return toast('info', 'Nel file non ci sono contatti.')
      toast('info', `Importati ${r.imported} contatti (saltati ${r.skipped}: senza nome o già presenti).`)
    } catch (error) {
      toast('error', message(error))
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="h-full space-y-4 overflow-y-auto px-6 py-5">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto font-semibold text-lg text-slate-100">Rubrica</h1>
        <button
          type="button"
          className={btnSecondary}
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        >
          Importa CSV o vCard
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.vcf,.vcard,.txt"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void importFile(file)
          }}
        />
        <button type="button" className={btnPrimary} onClick={() => setEditing('new')}>
          Nuovo contatto
        </button>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <input
          className={`${field} w-72`}
          placeholder="Cerca per nome, email, azienda, tag…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {selectedCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 border border-slate-700 bg-panel p-3">
          <span className="mr-auto text-slate-200 text-sm">{selectedCount} selezionati</span>
          <input
            className={`${field} w-56`}
            placeholder="Tag da aggiungere o togliere"
            aria-label="Tag per la selezione"
            value={bulkTags}
            onChange={(e) => setBulkTags(e.target.value)}
          />
          <button
            type="button"
            className={btnSecondary}
            disabled={busy || parseTagList(bulkTags).length === 0}
            onClick={() => void runBulk({ kind: 'addTags', tags: parseTagList(bulkTags) })}
          >
            Aggiungi tag
          </button>
          <button
            type="button"
            className={btnSecondary}
            disabled={busy || parseTagList(bulkTags).length === 0}
            onClick={() => void runBulk({ kind: 'removeTags', tags: parseTagList(bulkTags) })}
          >
            Togli tag
          </button>
          <button type="button" className={btnDanger} disabled={busy} onClick={removeSelected}>
            Elimina
          </button>
          <button type="button" className={btnSecondary} onClick={() => setSelected(new Set())}>
            Deseleziona
          </button>
        </div>
      )}

      {visible.length > 0 && (
        <label className="flex items-center gap-2 px-3 text-slate-400 text-xs">
          <input
            type="checkbox"
            checked={allVisibleOn}
            onChange={toggleAll}
            aria-label="Seleziona tutti i contatti visibili"
          />
          Seleziona tutti ({visible.length})
        </label>
      )}

      <ul className={listBox}>
        {visible.map((c) => (
          <ListRow
            key={c.id}
            leading={
              <input
                type="checkbox"
                className="ml-3"
                checked={selected.has(c.id)}
                onChange={() => toggleOne(c.id)}
                aria-label={`Seleziona ${c.name || 'contatto'}`}
              />
            }
            title={c.name}
            subtitle={
              [c.email, c.phone, c.company, c.tags.map((t) => `#${t}`).join(' ')]
                .filter(Boolean)
                .join(' · ') || '—'
            }
            actions={
              <button
                type="button"
                className={iconBtn}
                title="Modifica"
                aria-label={`Modifica ${c.name}`}
                onClick={() => setEditing(c)}
              >
                <Pencil size={15} />
              </button>
            }
            onDelete={() => remove(c)}
            deleteLabel="Elimina"
          />
        ))}
        {visible.length === 0 && (
          <li className="px-3 py-4 text-slate-500 text-sm">
            {contacts.length === 0
              ? 'Nessun contatto. Aggiungine uno o importa un CSV o un vCard.'
              : 'Nessun contatto con questi criteri.'}
          </li>
        )}
      </ul>

      {editing && (
        <ContactModal contact={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}

function ContactModal({ contact, onClose }: { contact: Contact | null; onClose: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState({
    name: contact?.name ?? '',
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    company: contact?.company ?? '',
    notes: contact?.notes ?? '',
    tags: contact?.tags.join(', ') ?? '',
    callBack: contact?.callBack ?? false,
  })
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const save = async () => {
    const input = cleanContactInput({ ...form, tags: parseTagList(form.tags) })
    const problem = validateContact(input)
    if (problem) return toast('error', problem)
    setBusy(true)
    try {
      await window.desktop.contacts.save({ ...input, id: contact?.id ?? null })
      toast('info', 'Contatto salvato.')
      onClose()
    } catch (error) {
      toast('error', message(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={contact ? 'Modifica contatto' : 'Nuovo contatto'} onClose={onClose} wide>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nome">
            <input
              className={`${field} w-full`}
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
            />
          </Field>
          <Field label="Email">
            <input
              className={`${field} w-full`}
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
            />
          </Field>
          <Field label="Telefono">
            <input
              className={`${field} w-full`}
              value={form.phone}
              onChange={(e) => set('phone', e.target.value)}
            />
          </Field>
          <Field label="Azienda">
            <input
              className={`${field} w-full`}
              value={form.company}
              onChange={(e) => set('company', e.target.value)}
            />
          </Field>
        </div>
        <Field label="Tag (separati da virgola)">
          <input
            className={`${field} w-full`}
            value={form.tags}
            onChange={(e) => set('tags', e.target.value)}
          />
        </Field>
        <Field label="Note">
          <textarea
            className={`${field} w-full`}
            rows={4}
            value={form.notes}
            onChange={(e) => set('notes', e.target.value)}
          />
        </Field>
        <div className="flex gap-2">
          <button type="button" className={btnPrimary} disabled={busy} onClick={() => void save()}>
            Salva
          </button>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
        </div>
      </div>
    </Modal>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-slate-400 text-xs">
      {label}
      {children}
    </label>
  )
}
