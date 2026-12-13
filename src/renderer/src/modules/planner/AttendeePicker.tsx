import type { Contact } from '@shared/types'
import { Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { field, iconBtn, ListRow, listBox } from '../../components/ui'

const MAX_RESULTS = 8

/** Colleghi invitati, scelti dalla rubrica con la ricerca: più persone per meeting. */
export function AttendeePicker({
  value,
  onChange,
  contacts,
}: {
  value: string[]
  onChange: (next: string[]) => void
  contacts: Contact[]
}) {
  const [query, setQuery] = useState('')
  const people = useMemo(
    () => contacts.map((c) => ({ ...c, email: c.email.trim().toLowerCase() })).filter((c) => c.email),
    [contacts],
  )
  const nameOf = (email: string): string => people.find((c) => c.email === email)?.name || email
  const q = query.trim().toLowerCase()
  const results = q
    ? people
        .filter(
          (c) =>
            !value.includes(c.email) && [c.name, c.email, c.company].some((f) => f.toLowerCase().includes(q)),
        )
        .slice(0, MAX_RESULTS)
    : []

  const add = (email: string) => {
    onChange([...value, email])
    setQuery('')
  }

  return (
    <div className="space-y-2">
      <input
        type="search"
        className={field}
        aria-labelledby="meeting-attendees-label"
        placeholder="Cerca un collega per nome, email o azienda…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Colleghi invitati">
          {value.map((email) => (
            <li
              key={email}
              className="inline-flex items-center gap-1 border border-slate-700 bg-slate-900 py-1 pl-2.5 text-sm text-slate-200"
            >
              <span>{nameOf(email)}</span>
              <button
                type="button"
                className={iconBtn}
                aria-label={`Togli ${email}`}
                onClick={() => onChange(value.filter((e) => e !== email))}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {q &&
        (results.length === 0 ? (
          <p className="text-slate-500 text-sm">Nessun contatto trovato nella rubrica.</p>
        ) : (
          <ul className={listBox}>
            {results.map((c) => (
              <ListRow
                key={c.id}
                title={c.name || c.email}
                subtitle={c.email}
                onSelect={() => add(c.email)}
                actions={
                  <button
                    type="button"
                    className={iconBtn}
                    aria-label={`Aggiungi ${c.name || c.email}`}
                    onClick={() => add(c.email)}
                  >
                    <Plus size={14} aria-hidden="true" />
                  </button>
                }
              />
            ))}
          </ul>
        ))}
      {people.length === 0 && (
        <p className="text-slate-500 text-sm">La rubrica non ha contatti con email: aggiungili in Rubrica.</p>
      )}
    </div>
  )
}
