import { techStacks } from '@shared/techStacks'
import type { Scope } from '@shared/types'
import { Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { field, Label } from '../../components/ui'

/** Selezione dello stack: elenco proposto in base all'ambito, più voci libere. */
export function TechStackSelector({
  scope,
  value,
  onChange,
}: {
  scope: Scope
  value: string
  onChange: (v: string) => void
}) {
  const [query, setQuery] = useState('')
  const selected = useMemo(
    () =>
      value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [value],
  )
  const q = query.trim().toLowerCase()
  const suggestions = useMemo(
    () =>
      techStacks
        .filter((t) => (scope === 'Full-stack' ? true : t.type === scope))
        .filter((t) => !selected.includes(t.value))
        .filter((t) => !q || `${t.name} ${t.description}`.toLowerCase().includes(q))
        .slice(0, 12),
    [scope, selected, q],
  )
  const write = (list: string[]) => onChange(list.join(', '))
  const add = (item: string) => {
    const clean = item.trim()
    if (clean && !selected.some((s) => s.toLowerCase() === clean.toLowerCase())) write([...selected, clean])
    setQuery('')
  }

  return (
    <Label text="Stack tecnologico">
      <div className="space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {selected.map((s) => (
            <span
              key={s}
              className="inline-flex items-center gap-1 border border-emerald-400/50 bg-emerald-400/10 px-2 py-1 text-emerald-200 text-xs"
            >
              {s}
              <button
                type="button"
                aria-label={`Rimuovi ${s}`}
                onClick={() => write(selected.filter((x) => x !== s))}
              >
                <X size={12} />
              </button>
            </span>
          ))}
          {selected.length === 0 && (
            <span className="text-slate-600 text-xs">Nessuna tecnologia selezionata</span>
          )}
        </div>
        <div className="flex gap-2">
          <input
            className={field}
            value={query}
            placeholder="Cerca o scrivi una tecnologia e premi Invio"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                add(query)
              }
            }}
          />
          <button
            type="button"
            className="border border-slate-700 px-3 text-slate-300 hover:border-slate-500"
            aria-label="Aggiungi"
            onClick={() => add(query)}
          >
            <Plus size={15} />
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {suggestions.map((t) => (
            <button
              key={t.value}
              type="button"
              title={t.description}
              onClick={() => add(t.value)}
              className="border border-slate-700 px-2 py-1 text-slate-300 text-xs hover:border-emerald-400"
            >
              + {t.name}
            </button>
          ))}
        </div>
      </div>
    </Label>
  )
}
