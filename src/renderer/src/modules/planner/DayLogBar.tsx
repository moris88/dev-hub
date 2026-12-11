import type { TaskLogItem } from '@shared/planner/retro-stats'
import type { Task } from '@shared/types'
import { ClipboardCheck } from 'lucide-react'
import { useState } from 'react'
import { btnSecondary } from '../../components/ui'
import { LogTasksModal } from './LogTasksModal'

interface Day {
  key: string
  name: string
  date: Date
}

/** Sotto il calendario: un «Registra» per giorno lavorativo (non per i giorni futuri). */
export function DayLogBar({
  days,
  now,
  plannedOn,
  openTasks,
  onLog,
}: {
  days: Day[]
  now: Date
  plannedOn: (dayKey: string) => Task[]
  openTasks: Task[]
  onLog: (dayKey: string, items: TaskLogItem[]) => void
}) {
  const [day, setDay] = useState<Day | null>(null)
  const label = (d: Day) =>
    `${d.name} ${d.date.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}`
  const planned = day ? plannedOn(day.key) : []

  return (
    <section
      aria-label="Registra i task del giorno"
      className="flex flex-wrap items-center gap-2 border-slate-800 border-t pt-3"
    >
      <span className="text-slate-400 text-xs">Fine giornata:</span>
      {days.map((d) => {
        const future = d.date.getTime() > now.getTime()
        return (
          <button
            key={d.key}
            type="button"
            className={btnSecondary}
            disabled={future}
            title={future ? 'Giorno non ancora iniziato' : `Registra le ore reali dei task di ${label(d)}`}
            onClick={() => setDay(d)}
          >
            <ClipboardCheck size={14} /> Registra {label(d)}
          </button>
        )
      })}
      {day && (
        <LogTasksModal
          dayLabel={label(day)}
          planned={planned}
          others={openTasks.filter((t) => !planned.some((p) => p.id === t.id))}
          onSave={(items) => onLog(day.key, items)}
          onClose={() => setDay(null)}
        />
      )}
    </section>
  )
}
