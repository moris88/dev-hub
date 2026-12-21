import { type CalendarEvent, dateKey, type KindFilter, type Settings } from '@shared/planner/scheduler'
import { daySummary, monthGrid } from '@shared/planner/views'
import { formatDuration } from './duration'

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']

/** Vista mese: per ogni giorno ore occupate, riunioni e task. Un clic apre quel giorno. */
export function MonthView({
  anchor,
  events,
  kind,
  settings,
  now,
  onDayClick,
}: {
  anchor: Date
  events: CalendarEvent[]
  kind: KindFilter
  settings: Settings
  now: Date
  onDayClick: (day: Date) => void
}) {
  const days = monthGrid(anchor)
  const today = dateKey(now)
  return (
    <div>
      <div className="grid grid-cols-7 text-center text-slate-500 text-xs">
        {WEEKDAYS.map((name) => (
          <span key={name} className="py-1">
            {name}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-px border border-slate-800 bg-slate-800">
        {days.map((day) => {
          const summary = daySummary(events, kind, settings, day)
          const inMonth = day.getMonth() === anchor.getMonth()
          const isToday = dateKey(day) === today
          return (
            <button
              key={dateKey(day)}
              type="button"
              onClick={() => onDayClick(day)}
              aria-label={`${day.getDate()} ${day.toLocaleDateString('it-IT', { month: 'long' })}: ${formatDuration(summary.minutes)} occupate, ${summary.meetings} riunioni, ${summary.tasks} task`}
              className={`flex min-h-24 flex-col gap-1 bg-canvas p-2 text-left hover:bg-slate-900 ${inMonth ? '' : 'opacity-40'}`}
            >
              <span
                className={`font-medium text-sm ${isToday ? 'text-on-accent bg-emerald-400 px-1.5' : 'text-slate-300'}`}
              >
                {day.getDate()}
              </span>
              {summary.minutes > 0 && (
                <span className="text-slate-300 text-xs">{formatDuration(summary.minutes)} occupate</span>
              )}
              {summary.meetings > 0 && (
                <span className="text-slate-500 text-xs">
                  {summary.meetings} {summary.meetings === 1 ? 'riunione' : 'riunioni'}
                </span>
              )}
              {summary.tasks > 0 && <span className="text-slate-500 text-xs">{summary.tasks} task</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
