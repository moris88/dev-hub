import { cleanContactInput, parseTagList, validateContact } from '@shared/contacts'
import type { Contact } from '@shared/types'
import { useAtomValue } from 'jotai'
import { type ReactNode, useMemo, useRef, useState } from 'react'
import { askConfirm, btnPrimary, btnSecondary, field, Modal, useToast } from '../../components/ui'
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
    <div className="space-y-4 px-6 py-5">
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

      <ul className="divide-y divide-slate-800 border border-slate-800">
        {visible.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-slate-100 text-sm">{c.name}</p>
              <p className="truncate text-slate-500 text-xs">
                {[c.email, c.phone, c.company].filter(Boolean).join(' · ') || '—'}
              </p>
              {c.tags.length > 0 && (
                <p className="text-slate-500 text-xs">{c.tags.map((t) => `#${t}`).join(' ')}</p>
              )}
            </div>
            <button type="button" className={btnSecondary} onClick={() => setEditing(c)}>
              Modifica
            </button>
            <button type="button" className={btnSecondary} onClick={() => remove(c)}>
              Elimina
            </button>
          </li>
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
