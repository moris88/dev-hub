import { minutesByType } from '@shared/planner/scheduleEngine'
import { type CalendarEvent, type Settings, TYPE_LABELS } from '@shared/planner/scheduler'
import { formatDuration } from './duration'

/** Ore occupate per tipo di slot nel periodo mostrato, come barre. */
export function HoursView({
  events,
  settings,
  label,
}: {
  events: CalendarEvent[]
  settings: Settings
  label: string
}) {
  const totals = Object.entries(minutesByType(events, settings))
    .filter(([, minutes]) => minutes > 0)
    .sort((a, b) => b[1] - a[1])
  const max = totals[0]?.[1] ?? 0
  if (totals.length === 0)
    return <p className="py-6 text-slate-500 text-sm">Nessuna ora occupata in {label}.</p>
  return (
    <div className="space-y-3">
      <p className="text-slate-400 text-sm">Ore occupate per tipo di slot · {label}</p>
      <ul className="space-y-2">
        {totals.map(([type, minutes]) => (
          <li key={type} className="grid grid-cols-[10rem_1fr_6rem] items-center gap-3 text-sm">
            <span className="text-slate-300">{TYPE_LABELS[type as CalendarEvent['type']] ?? type}</span>
            <span className="h-3 bg-slate-800" aria-hidden>
              <span className="block h-3 bg-emerald-400" style={{ width: `${(minutes / max) * 100}%` }} />
            </span>
            <span className="text-right font-mono text-slate-300 text-xs">{formatDuration(minutes)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
