import { newId } from '@shared/factories'
import type { KeyValue } from '@shared/types'
import { Plus, Trash2 } from 'lucide-react'
import { fieldFixed, iconBtnDanger } from '../../components/ui'

/** Tabella chiave/valore (parametri, header, campi form): ogni riga si può spegnere senza cancellarla. */
export function KeyValueEditor({
  label,
  items,
  onChange,
  keyPlaceholder = 'Chiave',
  valuePlaceholder = 'Valore',
  keyList,
}: {
  label: string
  items: KeyValue[]
  onChange: (items: KeyValue[]) => void
  keyPlaceholder?: string
  valuePlaceholder?: string
  /** Id di un <datalist> con suggerimenti per la chiave. */
  keyList?: string
}) {
  const set = (id: string, patch: Partial<KeyValue>) =>
    onChange(items.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  return (
    <div className="space-y-2" role="group" aria-label={label}>
      {items.length === 0 && <p className="text-slate-500 text-sm">Nessuna riga.</p>}
      {items.map((i, n) => (
        <div key={i.id} className="flex min-w-0 items-center gap-2">
          <input
            type="checkbox"
            className="shrink-0 accent-emerald-600"
            aria-label={`${label}: riga ${n + 1} attiva`}
            checked={i.enabled}
            onChange={(e) => set(i.id, { enabled: e.target.checked })}
          />
          <input
            aria-label={`${label}: chiave ${n + 1}`}
            className={`${fieldFixed} min-w-0 flex-1`}
            placeholder={keyPlaceholder}
            list={keyList}
            value={i.key}
            onChange={(e) => set(i.id, { key: e.target.value })}
          />
          <input
            aria-label={`${label}: valore ${n + 1}`}
            className={`${fieldFixed} min-w-0 flex-[2]`}
            placeholder={valuePlaceholder}
            value={i.value}
            onChange={(e) => set(i.id, { value: e.target.value })}
          />
          <button
            type="button"
            aria-label={`${label}: elimina riga ${n + 1}`}
            title="Elimina riga"
            className={`${iconBtnDanger} shrink-0`}
            onClick={() => onChange(items.filter((x) => x.id !== i.id))}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="flex items-center gap-1 text-emerald-400 text-sm hover:underline"
        onClick={() => onChange([...items, { id: newId(), key: '', value: '', enabled: true }])}
      >
        <Plus size={14} /> Aggiungi riga
      </button>
    </div>
  )
}
