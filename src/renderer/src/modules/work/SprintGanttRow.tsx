import type { GanttBar } from '@shared/sprint-gantt'
import { SPRINT_STATUS_LABEL } from '../../lib/labels'

/** Una riga del Gantt: nome dello sprint a sinistra, barra sul tracciato a destra. */
export function SprintGanttRow({ bar, todayPct }: { bar: GanttBar; todayPct: number }) {
  const { sprint } = bar
  const done = Math.round(bar.progress * bar.taskCount)
  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <div className="w-56 shrink-0 min-w-0">
        <p className="truncate font-medium text-sm">{sprint.name}</p>
        <p className="truncate text-slate-500 text-xs">
          {SPRINT_STATUS_LABEL[sprint.status]} · {done}/{bar.taskCount} task
          {bar.overdue ? ' · scaduto' : ''}
        </p>
      </div>
      <div className="relative h-6 min-w-0 flex-1 bg-slate-900">
        <div
          className={`absolute top-0 h-full ${bar.overdue ? 'border border-red-400' : ''}`}
          style={{
            left: `${bar.left}%`,
            width: `${bar.width}%`,
            background: `${sprint.color}55`,
          }}
          title={`${sprint.name}: ${done}/${bar.taskCount} task completati`}
        >
          <div
            className="h-full"
            style={{
              width: `${bar.progress * 100}%`,
              background: sprint.color,
            }}
          />
        </div>
        <div className="absolute top-0 h-full w-px bg-slate-300/70" style={{ left: `${todayPct}%` }} />
      </div>
    </li>
  )
}
