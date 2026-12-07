import { useAtomValue } from 'jotai'
import { useState } from 'react'
import { field } from '../../components/ui'
import { contactsAtom } from '../../store/atoms'

/** Ultimo indirizzo digitato dopo le virgole: è quello da completare dalla rubrica. */
function currentToken(value: string): string {
  return value.split(',').pop()?.trim() ?? ''
}

/**
 * Campo indirizzi (A, Cc) con suggerimenti dalla rubrica.
 * Digitando un nome o un indirizzo compare l'elenco; scegliendo un contatto
 * ne viene inserito l'indirizzo email al posto dell'ultimo testo digitato.
 */
export function ContactPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const contacts = useAtomValue(contactsAtom)
  const [focused, setFocused] = useState(false)
  const query = currentToken(value).toLowerCase()

  const matches =
    query.length === 0
      ? []
      : contacts
          .filter(
            (c) => c.email && (c.name.toLowerCase().includes(query) || c.email.toLowerCase().includes(query)),
          )
          .slice(0, 6)

  const pick = (email: string) => {
    const parts = value.split(',')
    parts.pop()
    const head = parts.map((p) => p.trim()).filter(Boolean)
    onChange(`${[...head, email].join(', ')}, `)
  }

  return (
    <div className="relative">
      <input
        className={`${field} w-full`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoComplete="off"
      />
      {focused && matches.length > 0 && (
        <ul className="absolute left-0 right-0 z-10 mt-1 max-h-56 overflow-auto border border-slate-700 bg-panel text-sm">
          {matches.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="flex w-full justify-between gap-3 px-3 py-2 text-left hover:bg-slate-800"
                onMouseDown={(e) => {
                  e.preventDefault()
                  pick(c.email)
                }}
              >
                <span className="text-slate-200">{c.name}</span>
                <span className="text-slate-500 text-xs">{c.email}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
