import { newId } from '@shared/factories'
import { entryMinutes, formatMinutes, trackedMinutes } from '@shared/time'
import type { Task, TimeEntry } from '@shared/types'
import { Clock, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { btnSecondary, field } from '../../components/ui'
import { useNow } from '../../lib/useNow'

const pad = (n: number) => String(n).padStart(2, '0')
const hhmm = (iso: string) => {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const todayKey = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Tempo registrato sul task: totale contro stima, elenco degli intervalli e aggiunta manuale. */
export function TimeSection({ task, onChange }: { task: Task; onChange: (entries: TimeEntry[]) => void }) {
  const running = task.timeEntries.some((e) => !e.end)
  const now = useNow(1000, running)
  const [day, setDay] = useState(todayKey())
  const [minutes, setMinutes] = useState('')
  const total = trackedMinutes(task, now)
  const entries = [...task.timeEntries].sort((a, b) => b.start.localeCompare(a.start))

  const add = () => {
    const m = Math.round(Number(minutes.replace(',', '.')))
    if (!Number.isFinite(m) || m <= 0) return
    const start = new Date(`${day}T09:00:00`)
    onChange([
      ...task.timeEntries,
      { id: newId(), start: start.toISOString(), end: new Date(start.getTime() + m * 60_000).toISOString() },
    ])
    setMinutes('')
  }

  return (
    <section aria-label="Tempo registrato" className="space-y-2 border border-slate-800 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-medium text-slate-300 text-sm">
          <Clock size={15} /> Tempo registrato: <b>{formatMinutes(total)}</b>
          {task.estimateMinutes !== null && (
            <span className="text-slate-500">su {formatMinutes(task.estimateMinutes)} stimati</span>
          )}
        </h3>
        {running && <span className="text-emerald-300 text-xs">cronometro in corso</span>}
      </div>
      {entries.length > 0 && (
        <ul className="max-h-40 divide-y divide-slate-800 overflow-y-auto border border-slate-800 text-sm">
          {entries.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-3 py-1">
              <span className="w-24 text-slate-400">{new Date(e.start).toLocaleDateString('it-IT')}</span>
              <span className="flex-1 text-slate-300 tabular-nums">
                {hhmm(e.start)}–{e.end ? hhmm(e.end) : 'in corso'}
              </span>
              <span className="w-16 text-right text-slate-300 tabular-nums">
                {formatMinutes(entryMinutes(e, now))}
              </span>
              <button
                type="button"
                aria-label="Elimina intervallo"
                className="p-1 text-slate-500 hover:text-red-300"
                onClick={() => onChange(task.timeEntries.filter((x) => x.id !== e.id))}
              >
                <Trash2 size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-slate-400 text-xs">
          Aggiungi a mano
          <input
            type="date"
            className={`${field} mt-1 w-40`}
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </label>
        <label className="text-slate-400 text-xs">
          Minuti
          <input
            className={`${field} mt-1 w-24`}
            inputMode="numeric"
            placeholder="es. 90"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
        </label>
        <button type="button" className={btnSecondary} disabled={!minutes.trim()} onClick={add}>
          <Plus size={14} /> Aggiungi
        </button>
      </div>
    </section>
  )
}
