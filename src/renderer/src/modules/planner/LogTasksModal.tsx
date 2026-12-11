import type { TaskLogItem } from '@shared/planner/retro-stats'
import { DEFAULT_TASK_MINUTES } from '@shared/taskSlots'
import { formatMinutes, hoursToMinutes } from '@shared/time'
import type { Task } from '@shared/types'
import { X } from 'lucide-react'
import { useState } from 'react'
import { Badge, btnPrimary, btnSecondary, field, iconBtn, Modal } from '../../components/ui'
import { PRIORITY_COLOR, PRIORITY_LABEL } from '../../lib/labels'

interface Row {
  task: Task
  hours: string
  done: boolean
}

/**
 * Fine giornata: per ogni task le ore reali (decimali) e se è terminato. Parte dai task pianificati
 * quel giorno; si possono aggiungere altri task aperti.
 */
export function LogTasksModal({
  dayLabel,
  planned,
  others,
  onSave,
  onClose,
}: {
  dayLabel: string
  /** Task negli slot del giorno. */
  planned: Task[]
  /** Altri task aperti, da aggiungere a mano. */
  others: Task[]
  onSave: (items: TaskLogItem[]) => void
  onClose: () => void
}) {
  const [rows, setRows] = useState<Row[]>(() => planned.map((task) => ({ task, hours: '', done: false })))
  const update = (id: string, patch: Partial<Row>) =>
    setRows((list) => list.map((r) => (r.task.id === id ? { ...r, ...patch } : r)))
  const extra = others.filter((t) => !rows.some((r) => r.task.id === t.id))

  const items: TaskLogItem[] = rows.flatMap((r) => {
    const minutes = r.hours.trim() ? hoursToMinutes(r.hours) : 0
    if (minutes === null || (minutes === 0 && !r.done)) return []
    return [{ taskId: r.task.id, minutes, done: r.done }]
  })
  const invalid = rows.some((r) => r.hours.trim() !== '' && hoursToMinutes(r.hours) === null)

  return (
    <Modal
      title={`Registra task · ${dayLabel}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={items.length === 0 || invalid}
            onClick={() => {
              onSave(items)
              onClose()
            }}
          >
            Registra
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-slate-400 text-sm">
          Scrivi le ore lavorate davvero (es. 1,5 = 1 h 30): si aggiungono al tempo registrato del task in
          questo giorno. «Terminato» completa il task.
        </p>
        {rows.length === 0 && (
          <p className="text-slate-500 text-sm">Nessun task pianificato in questo giorno.</p>
        )}
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.task.id} className="flex items-center gap-2">
              <Badge color={PRIORITY_COLOR[r.task.priority]}>{PRIORITY_LABEL[r.task.priority]}</Badge>
              <span className="min-w-0 flex-1 truncate text-sm" title={r.task.title}>
                {r.task.title}
                <span className="text-slate-500 text-xs">
                  {' '}
                  · stima {formatMinutes(r.task.estimateMinutes ?? DEFAULT_TASK_MINUTES)}
                </span>
              </span>
              <input
                className={`${field} w-20! py-1 text-sm`}
                inputMode="decimal"
                placeholder="ore"
                aria-label={`Ore reali di ${r.task.title}`}
                value={r.hours}
                onChange={(e) => update(r.task.id, { hours: e.target.value })}
              />
              <label className="flex items-center gap-1 text-slate-300 text-xs">
                <input
                  type="checkbox"
                  checked={r.done}
                  onChange={(e) => update(r.task.id, { done: e.target.checked })}
                />
                Terminato
              </label>
              {!planned.some((t) => t.id === r.task.id) && (
                <button
                  type="button"
                  className={iconBtn}
                  aria-label={`Togli ${r.task.title}`}
                  onClick={() => setRows((list) => list.filter((x) => x.task.id !== r.task.id))}
                >
                  <X size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
        {extra.length > 0 && (
          <select
            className={`${field} text-sm`}
            value=""
            aria-label="Aggiungi un altro task aperto"
            onChange={(e) => {
              const task = extra.find((t) => t.id === e.target.value)
              if (task) setRows((list) => [...list, { task, hours: '', done: false }])
            }}
          >
            <option value="">Aggiungi un altro task aperto…</option>
            {extra.map((t) => (
              <option key={t.id} value={t.id}>
                [{PRIORITY_LABEL[t.priority]}] {t.title}
              </option>
            ))}
          </select>
        )}
        {invalid && <p className="text-red-300 text-xs">Ore non valide: usa un numero, es. 1,5.</p>}
      </div>
    </Modal>
  )
}
