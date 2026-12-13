import {
  filterPresets,
  PERMISSION_LISTS,
  PERMISSION_PRESETS,
  type PermissionList,
  PRESET_CATEGORIES,
  type PresetCategory,
} from '@shared/claude-presets'
import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { chip, field } from '../../components/ui'

const TONE: Record<PermissionList, string> = {
  allow: 'border-green-500 bg-green-500/10 text-green-200',
  ask: 'border-amber-400 bg-amber-400/10 text-amber-100',
  deny: 'border-red-500 bg-red-500/10 text-red-200',
}

/** Regole pronte con ricerca e categorie: ognuna va in Consenti, Chiedi, Vieta oppure in nessuna lista. */
export function PermissionPicker({
  value,
  onChange,
}: {
  value: Record<string, PermissionList>
  onChange: (value: Record<string, PermissionList>) => void
}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<PresetCategory | ''>('')
  const [onlyActive, setOnlyActive] = useState(false)
  const rows = useMemo(
    () => filterPresets(query, category).filter((p) => !onlyActive || value[p.id]),
    [query, category, onlyActive, value],
  )
  const counts = PERMISSION_LISTS.map((l) => ({
    ...l,
    n: PERMISSION_PRESETS.filter((p) => value[p.id] === l.id).length,
  }))
  const assign = (id: string, list: PermissionList | null) => {
    const next = { ...value }
    if (list) next[id] = list
    else delete next[id]
    onChange(next)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-48 flex-1">
          <span className="sr-only">Cerca una regola</span>
          <Search size={14} className="-translate-y-1/2 absolute top-1/2 left-2.5 text-slate-500" />
          <input
            className={`${field} pl-8`}
            placeholder="Cerca: push, .env, docker, test…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-1.5 text-slate-300 text-xs">
          <Checkbox checked={onlyActive} onChange={(v) => setOnlyActive(v)} />
          Solo quelle scelte
        </label>
      </div>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Categoria">
        <button type="button" className={chip(category === '', true)} onClick={() => setCategory('')}>
          Tutte
        </button>
        {PRESET_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            className={chip(category === c.id, true)}
            aria-pressed={category === c.id}
            onClick={() => setCategory(c.id)}
          >
            {c.label}
          </button>
        ))}
      </div>
      <p className="text-slate-500 text-xs">
        {counts.map((c) => `${c.label}: ${c.n}`).join(' · ')}. Il pallino indica la scelta consigliata.
      </p>
      <ul className="max-h-96 divide-y divide-slate-800 overflow-y-auto border border-slate-800">
        {rows.length === 0 && <li className="p-3 text-slate-500 text-sm">Nessuna regola trovata.</li>}
        {rows.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="text-sm">{p.label}</p>
              <p className="text-slate-500 text-xs">
                <span className="font-mono">{p.rule}</span> · {p.help}
              </p>
            </div>
            <div className="flex shrink-0 gap-1" role="group" aria-label={`Lista per ${p.label}`}>
              <button
                type="button"
                aria-pressed={!value[p.id]}
                className={chip(!value[p.id], true)}
                onClick={() => assign(p.id, null)}
              >
                —
              </button>
              {PERMISSION_LISTS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  title={l.help}
                  aria-pressed={value[p.id] === l.id}
                  className={
                    value[p.id] === l.id ? `border px-2 py-0.5 text-xs ${TONE[l.id]}` : chip(false, true)
                  }
                  onClick={() => assign(p.id, l.id)}
                >
                  {l.label}
                  {p.suggested === l.id && (
                    <span title="Consigliata">
                      {' '}
                      •<span className="sr-only">consigliata</span>
                    </span>
                  )}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
