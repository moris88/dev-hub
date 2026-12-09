import type { CalendarEvent } from '@shared/planner/scheduler'
import { CalendarDays, Check, Copy } from 'lucide-react'
import { type CSSProperties, useState } from 'react'

/** Tipi in cui si può copiare un evento Google: mai slot di progetto, permessi o ferie. */
export type GoogleCopyType = 'MEETING' | 'EMERGENCY'

const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
  })

/**
 * Evento di Google Calendar nella griglia: solo da vedere (i clic passano alla cella sotto),
 * tranne il pulsante «Copia», che lo porta nel Planner come Meeting o Emergenza.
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
  onCopy: (event: CalendarEvent, type: GoogleCopyType) => void
}) {
  const [choosing, setChoosing] = useState(false)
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
      <span className="schedule-event-title">Google · {event.title}</span>
      {copied ? (
        <span className="schedule-google-copied">
          <Check size={11} aria-hidden /> Nel Planner
        </span>
      ) : (
        !readOnly &&
        (choosing ? (
          <span className="schedule-google-actions">
            <button type="button" onClick={() => onCopy(event, 'MEETING')}>
              Meeting
            </button>
            <button type="button" onClick={() => onCopy(event, 'EMERGENCY')}>
              Emergenza
            </button>
            <button type="button" aria-label="Annulla la copia" onClick={() => setChoosing(false)}>
              ✕
            </button>
          </span>
        ) : (
          <span className="schedule-google-actions">
            <button
              type="button"
              aria-label={`Copia «${event.title}» nel Planner`}
              onClick={() => setChoosing(true)}
            >
              <Copy size={11} aria-hidden /> Copia
            </button>
          </span>
        ))
      )}
    </div>
  )
}
