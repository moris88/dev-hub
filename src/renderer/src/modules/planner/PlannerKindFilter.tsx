import type { KindFilter } from '@shared/planner/scheduler'
import { Layers3, ListChecks, Users } from 'lucide-react'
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
}: {
  value: KindFilter
  onChange: (next: KindFilter) => void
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
    </div>
  )
}
