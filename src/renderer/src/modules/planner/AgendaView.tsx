import { type CalendarEvent, type KindFilter, TYPE_LABELS } from '@shared/planner/scheduler'
import { agendaDays, viewOf } from '@shared/planner/views'
import { Video } from 'lucide-react'
import { listBox } from '../../components/ui'
import { OpenMeetingLink } from './OpenMeetingLink'

/** Elenco cronologico degli slot dei prossimi giorni, senza griglia: adatto anche a schermi piccoli. */
export function AgendaView({
  from,
  count,
  events,
  kind,
  taskTitles,
  onEventClick,
  onOpenMeeting,
}: {
  from: Date
  count: number
  events: CalendarEvent[]
  kind: KindFilter
  taskTitles: Record<string, string>
  onEventClick: (event: CalendarEvent) => void
  onOpenMeeting?: (event: CalendarEvent) => void
}) {
  const days = agendaDays(events, kind, from, count).filter((item) => item.items.length > 0)
  if (days.length === 0) return <p className="py-6 text-slate-500 text-sm">Nessuno slot in questo periodo.</p>
  return (
    <div className="space-y-5">
      {days.map(({ day, key, items }) => (
        <section
          key={key}
          aria-label={day.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}
        >
          <h4 className="mb-2 font-semibold text-slate-300 text-sm capitalize">
            {day.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}
          </h4>
          <ul className={listBox}>
            {items.map((event) => {
              const occupied = viewOf(kind, event) === 'occupied'
              return (
                <li key={event.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span className="w-24 shrink-0 font-mono text-slate-400 text-xs">
                    {event.start.slice(11, 16)}–{event.end.slice(11, 16)}
                  </span>
                  {occupied ? (
                    <span className="text-slate-500">Occupato</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onEventClick(event)}
                      className="min-w-0 flex-1 truncate text-left hover:underline"
                    >
                      {TYPE_LABELS[event.type]} · {event.title}
                      {taskTitles[event.id] ? ` → ${taskTitles[event.id]}` : ''}
                    </button>
                  )}
                  {event.meetLink && !occupied && (
                    <span
                      role="link"
                      tabIndex={0}
                      aria-label={`Entra nella call di «${event.title}»`}
                      className="inline-flex items-center gap-1 text-emerald-300 text-xs"
                      onClick={() => window.open(event.meetLink, '_blank')}
                      onKeyDown={(key) => {
                        if (key.key === 'Enter') window.open(event.meetLink, '_blank')
                      }}
                    >
                      <Video size={11} aria-hidden /> Entra
                    </span>
                  )}
                  {event.type === 'MEETING' && !occupied && onOpenMeeting && (
                    <OpenMeetingLink
                      title={event.title}
                      onOpen={() => onOpenMeeting(event)}
                      className="text-emerald-300 text-xs"
                    />
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
