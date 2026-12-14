import type { CalendarEvent } from '@shared/planner/scheduler'
import { CalendarDays, Check, Copy, Video } from 'lucide-react'
import type { CSSProperties } from 'react'

const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
  })

/**
 * Evento di Google Calendar nella griglia: solo da vedere (i clic passano alla cella sotto),
 * tranne il pulsante «Meeting», che apre il form Meeting precompilato con i dati dell'evento.
 */
export function GoogleEventBlock({
  event,
  style,
  copied,
  readOnly,
  onCopy,
}: {
  event: CalendarEvent
  style: CSSProperties
  /** Esiste già nel Planner un evento con lo stesso titolo e orario. */
  copied: boolean
  readOnly: boolean
  onCopy: (event: CalendarEvent) => void
}) {
  const range = `${timeLabel(event.start)}–${timeLabel(event.end)}`

  return (
    <div
      className="schedule-event schedule-event--google"
      style={style}
      title={`${event.title} · ${range} · Google Calendar`}
    >
      <div className="schedule-event-topline">
        <span className="schedule-event-time">{range}</span>
        <CalendarDays size={11} aria-label="Google Calendar" />
      </div>
      <span className="schedule-event-title">{event.title}</span>
      {(event.meetLink || (!copied && !readOnly) || copied) && (
        <span className="schedule-google-actions">
          {event.meetLink && (
            <a
              href={event.meetLink}
              title={event.meetLink}
              aria-label={`Entra nella call di «${event.title}»`}
            >
              <Video size={11} aria-hidden />
              <span className="schedule-event-label">Entra</span>
            </a>
          )}
          {copied ? (
            <span className="schedule-google-copied">
              <Check size={11} aria-hidden />
              <span className="schedule-event-label">Nel Planner</span>
            </span>
          ) : (
            !readOnly && (
              <button
                type="button"
                aria-label={`Crea un meeting da «${event.title}»`}
                onClick={() => onCopy(event)}
              >
                <Copy size={11} aria-hidden />
                <span className="schedule-event-label">Meeting</span>
              </button>
            )
          )}
        </span>
      )}
    </div>
  )
}
