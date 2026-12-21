import type { KindFilter } from '@shared/planner/scheduler'
import { CalendarDays, Layers3, ListChecks, Users } from 'lucide-react'
import { chip } from '../../components/ui'

const OPTIONS: { id: KindFilter; label: string; icon: typeof Users }[] = [
  { id: 'all', label: 'Tutto', icon: Layers3 },
  { id: 'meetings', label: 'Riunioni', icon: Users },
  { id: 'tasks', label: 'Task', icon: ListChecks },
]

/** Mostra nel calendario tutto, solo le riunioni o solo i task (riunioni e task non si sovrappongono). */
export function PlannerKindFilter({
  value,
  onChange,
  google,
}: {
  value: KindFilter
  onChange: (next: KindFilter) => void
  /** Pulsante Google Calendar, nello stesso gruppo: acceso mostra gli eventi importati. */
  google?: { on: boolean; count: number; onToggle: () => void }
}) {
  return (
    <div role="group" aria-label="Mostra nel calendario" className="flex flex-wrap items-center gap-1">
      {OPTIONS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={chip(value === id, true)}
        >
          <Icon size={13} /> {label}
        </button>
      ))}
      {google && (
        <button
          type="button"
          aria-pressed={google.on}
          onClick={google.onToggle}
          title="Mostra o nasconde gli eventi di Google Calendar (non cambia il Planner)"
          className={chip(google.on, true)}
        >
          <CalendarDays size={13} /> Google ({google.count})
        </button>
      )}
    </div>
  )
}
