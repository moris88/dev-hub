import { isInvalidMeetLink, normalizeMeetLink } from '@shared/meet-link'
import type { CalendarEvent, FixedEdit } from '@shared/planner/scheduler'
import { type FormEvent, useState } from 'react'
import { btnPrimary, btnSecondary, field } from '../../components/ui'

/** Form di un evento obbligatorio: titolo, orari e link della call. La modifica vale solo per questa occorrenza. */
export function FixedEventForm({
  event,
  readOnly,
  edited,
  declined,
  onSave,
  onReset,
  onToggleDecline,
}: {
  event: CalendarEvent
  readOnly: boolean
  /** Questa occorrenza ha già una modifica salvata. */
  edited: boolean
  declined: boolean
  onSave: (edit: FixedEdit) => void
  onReset: () => void
  onToggleDecline: () => void
}) {
  const [title, setTitle] = useState(event.title)
  const [start, setStart] = useState(event.start.slice(11, 16))
  const [end, setEnd] = useState(event.end.slice(11, 16))
  const [meetLink, setMeetLink] = useState(event.meetLink ?? '')
  const day = event.start.slice(0, 10)
  const valid = title.trim() !== '' && end > start && !isInvalidMeetLink(meetLink)

  const submit = (formEvent: FormEvent) => {
    formEvent.preventDefault()
    if (readOnly || !valid) return
    onSave({
      title: title.trim(),
      start: `${day}T${start}:00`,
      end: `${day}T${end}:00`,
      meetLink: normalizeMeetLink(meetLink),
    })
  }

  return (
    <form onSubmit={submit} className="space-y-4 text-sm">
      <p className="text-slate-400 text-xs">
        {new Date(event.start).toLocaleDateString('it-IT', {
          weekday: 'long',
          day: '2-digit',
          month: 'long',
        })}
        {edited ? ' · modificato solo per questa settimana' : ''}
      </p>
      <fieldset disabled={readOnly} className="space-y-4">
        <label className="block text-slate-300">
          Titolo
          <input
            className={`${field} mt-1`}
            value={title}
            onChange={(inputEvent) => setTitle(inputEvent.target.value)}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-slate-300">
            Dalle
            <input
              type="time"
              step="900"
              className={`${field} mt-1`}
              value={start}
              onChange={(inputEvent) => setStart(inputEvent.target.value)}
            />
          </label>
          <label className="block text-slate-300">
            Alle
            <input
              type="time"
              step="900"
              className={`${field} mt-1`}
              value={end}
              onChange={(inputEvent) => setEnd(inputEvent.target.value)}
            />
          </label>
        </div>
        <label className="block text-slate-300">
          Link della call (facoltativo)
          <input
            type="url"
            className={`${field} mt-1`}
            placeholder="meet.google.com/abc-defg-hij"
            aria-invalid={isInvalidMeetLink(meetLink)}
            value={meetLink}
            onChange={(inputEvent) => setMeetLink(inputEvent.target.value)}
          />
        </label>
        {end <= start && (
          <p className="text-red-300 text-xs">L'ora di fine deve essere dopo quella di inizio.</p>
        )}
      </fieldset>
      <p className="text-slate-400 text-xs">
        Gli eventi obbligatori non si cancellano. Rifiutandolo lo slot resta a calendario (barrato), viene
        escluso dal report e puoi inserire al suo posto un permesso, un giorno di ferie o un meeting
        importante.
      </p>
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className={btnPrimary} disabled={!valid}>
            Salva questa occorrenza
          </button>
          {edited && (
            <button type="button" className={btnSecondary} onClick={onReset}>
              Ripristina l'originale
            </button>
          )}
          <button
            type="button"
            onClick={onToggleDecline}
            className="bg-amber-400 px-4 py-2 font-semibold text-[#020618] text-sm"
          >
            {declined ? 'Annulla rifiuto (partecipo)' : 'Rifiuta (non partecipo)'}
          </button>
        </div>
      )}
    </form>
  )
}
