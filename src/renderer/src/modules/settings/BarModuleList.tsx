import { type BarModuleId, barModuleLabel } from '@shared/bar'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { iconBtn, ListRow, listBox } from '../../components/ui'

/** Moduli della barra nell'ordine scelto: spostali su e giù, o togline uno. */
export function BarModuleList({
  modules,
  busy,
  onChange,
}: {
  modules: BarModuleId[]
  busy: boolean
  onChange: (next: BarModuleId[]) => void
}) {
  const move = (index: number, by: -1 | 1) => {
    const target = index + by
    if (target < 0 || target >= modules.length) return
    const next = [...modules]
    ;[next[index], next[target]] = [next[target] as BarModuleId, next[index] as BarModuleId]
    onChange(next)
  }

  if (modules.length === 0)
    return (
      <p className="border border-slate-800 border-dashed p-3 text-slate-500 text-sm">La barra è vuota.</p>
    )

  return (
    <ul className={listBox}>
      {modules.map((id, i) => {
        const label = barModuleLabel(id)
        return (
          <ListRow
            key={id}
            title={label}
            actions={
              <>
                <button
                  type="button"
                  className={iconBtn}
                  aria-label={`Sposta su: ${label}`}
                  disabled={busy || i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp size={14} />
                </button>
                <button
                  type="button"
                  className={iconBtn}
                  aria-label={`Sposta giù: ${label}`}
                  disabled={busy || i === modules.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown size={14} />
                </button>
              </>
            }
            onDelete={() => onChange(modules.filter((x) => x !== id))}
            deleteLabel="Togli dalla barra"
          />
        )
      })}
    </ul>
  )
}
