import { addDays, getMonday } from '@shared/planner/scheduler'
import { ChevronLeft, ChevronRight } from 'lucide-react'

const SHORT = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' })

/** Selettore della settimana uguale a quello della vista Settimana: precedente, «Oggi», successiva. */
export function WeekNav({
  anchor,
  now,
  onNavigate,
}: {
  /** Giorno di riferimento: la settimana mostrata è quella che lo contiene. */
  anchor: Date
  now: Date
  onNavigate: (day: Date) => void
}) {
  const monday = getMonday(anchor)
  const sunday = addDays(monday, 6)
  return (
    <div className="flex flex-wrap items-center gap-1">
      <button
        type="button"
        aria-label="Settimana precedente"
        title="Settimana precedente"
        onClick={() => onNavigate(addDays(anchor, -7))}
        className="schedule-nav-button"
      >
        <ChevronLeft size={18} />
      </button>
      <button type="button" onClick={() => onNavigate(now)} className="schedule-today-button">
        Oggi
      </button>
      <button
        type="button"
        aria-label="Settimana successiva"
        title="Settimana successiva"
        onClick={() => onNavigate(addDays(anchor, 7))}
        className="schedule-nav-button"
      >
        <ChevronRight size={18} />
      </button>
      <span className="ml-3 font-semibold text-slate-200 text-sm">
        {`${SHORT.format(monday)} – ${SHORT.format(sunday)} ${sunday.getFullYear()}`}
      </span>
    </div>
  )
}
