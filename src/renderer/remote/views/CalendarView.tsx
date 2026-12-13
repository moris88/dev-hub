import type { CalendarEvent } from '@shared/planner/scheduler'
import { REMOTE_EVENT_TYPES } from '@shared/remote'
import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import { btn, btnDanger, btnPrimary, DetailBar, errorText, field, Label, Message, useLoad } from '../ui'

interface DayData {
  day: string
  events: CalendarEvent[]
  due: { id: string; title: string; priority: string }[]
}

const TYPE_LABEL: Record<string, string> = {
  MEETING: 'Meeting',
  CUSTOM: 'Altro',
  FIXED: 'Obbligatorio',
  EMERGENCY: 'Emergenza',
  LEAVE: 'Permesso',
  VACATION: 'Ferie',
  PROJECT_P1: 'P1',
  PROJECT_P2: 'P2',
  PROJECT_P3: 'P3',
  BREAK: 'Pausa',
  SETUP: 'Setup',
  HOLIDAY: 'Festivo',
}

const pad = (n: number) => String(n).padStart(2, '0')
const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const shift = (key: string, days: number) => {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  return toKey(new Date(y, m - 1, d + days))
}
const mondayOf = (key: string) => {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  const date = new Date(y, m - 1, d)
  return shift(key, -((date.getDay() + 6) % 7))
}
const dayLabel = (key: string, long = true) =>
  new Date(`${key}T12:00:00`).toLocaleDateString('it-IT', {
    weekday: long ? 'long' : 'short',
    day: 'numeric',
    month: long ? 'long' : 'numeric',
  })

/** Su schermi stretti è sempre giornaliero; da 768 px si può vedere la settimana. */
function useWide() {
  const query = '(min-width: 768px)'
  const [wide, setWide] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const mq = matchMedia(query)
    const on = () => setWide(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return wide
}

type Editing = { day: string; event: CalendarEvent | null }

export function CalendarView() {
  const wide = useWide()
  const [day, setDay] = useState(() => toKey(new Date()))
  const [editing, setEditing] = useState<Editing | null>(null)
  const [version, setVersion] = useState(0)
  const days = wide ? Array.from({ length: 7 }, (_, i) => shift(mondayOf(day), i)) : [day]

  if (editing)
    return (
      <EventForm
        {...editing}
        onClose={() => {
          setEditing(null)
          setVersion((v) => v + 1)
        }}
      />
    )

  return (
    <div>
      <div className="flex items-center gap-2 border-slate-800 border-b p-2">
        <button type="button" className={btn} onClick={() => setDay(shift(day, wide ? -7 : -1))}>
          ‹
        </button>
        <button type="button" className={btn} onClick={() => setDay(toKey(new Date()))}>
          Oggi
        </button>
        <button type="button" className={btn} onClick={() => setDay(shift(day, wide ? 7 : 1))}>
          ›
        </button>
        <input
          type="date"
          className={`${field} ml-auto w-auto`}
          value={day}
          onChange={(e) => e.target.value && setDay(e.target.value)}
        />
      </div>
      <div className={wide ? 'grid grid-cols-7 divide-x divide-slate-800' : ''}>
        {days.map((d) => (
          <DayColumn
            key={`${d}-${version}`}
            day={d}
            compact={wide}
            onAdd={() => setEditing({ day: d, event: null })}
            onEdit={(event) => setEditing({ day: d, event })}
          />
        ))}
      </div>
    </div>
  )
}

function DayColumn({
  day,
  compact,
  onAdd,
  onEdit,
}: {
  day: string
  compact: boolean
  onAdd: () => void
  onEdit: (e: CalendarEvent) => void
}) {
  const load = useCallback(() => api.get<DayData>(`calendar?day=${day}`), [day])
  const { data, error } = useLoad(load)
  const today = day === toKey(new Date())
  return (
    <section className="min-w-0">
      <div className="flex items-center justify-between gap-2 border-slate-800 border-b px-3 py-2">
        <h2
          className={`truncate text-sm capitalize ${today ? 'font-semibold text-emerald-400' : 'text-slate-300'}`}
        >
          {dayLabel(day, !compact)}
        </h2>
        <button
          type="button"
          className="px-2 text-emerald-400 text-xl"
          aria-label="Nuovo evento"
          onClick={onAdd}
        >
          +
        </button>
      </div>
      {error && <Message tone="error">{error}</Message>}
      {data && data.events.length === 0 && data.due.length === 0 && !compact && (
        <Message>Nessun evento.</Message>
      )}
      <ul className="space-y-1 p-2">
        {data?.events.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              disabled={e.source !== 'manual'}
              onClick={() => onEdit(e)}
              className="w-full border-emerald-500 border-l-2 bg-slate-900 px-2 py-2 text-left text-sm disabled:border-slate-600"
            >
              <span className="block text-slate-400 text-xs">
                {e.start.slice(11, 16)}–{e.end.slice(11, 16)} · {TYPE_LABEL[e.type] ?? e.type}
              </span>
              <span className="block wrap-break-word">{e.title}</span>
              {e.meetLink && !compact && (
                <a
                  href={e.meetLink}
                  target="_blank"
                  rel="noreferrer"
                  className="text-emerald-400 text-xs underline"
                >
                  Apri la call
                </a>
              )}
            </button>
          </li>
        ))}
        {data?.due.map((t) => (
          <li key={t.id} className="border-amber-500 border-l-2 bg-slate-900 px-2 py-2 text-sm">
            <span className="block text-amber-300 text-xs">Scadenza task</span>
            {t.title}
          </li>
        ))}
      </ul>
    </section>
  )
}

function EventForm({ day, event, onClose }: Editing & { onClose: () => void }) {
  const [title, setTitle] = useState(event?.title ?? '')
  const [start, setStart] = useState(event?.start.slice(11, 16) ?? '09:00')
  const [end, setEnd] = useState(event?.end.slice(11, 16) ?? '10:00')
  const [type, setType] = useState<string>(event?.type ?? 'MEETING')
  const [meetLink, setMeetLink] = useState(event?.meetLink ?? '')
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    const body = {
      title,
      start: `${day}T${start}`,
      end: `${day}T${end}`,
      type,
      meetLink,
    }
    try {
      if (event) await api.patch(`calendar/${event.id}?day=${day}`, body)
      else await api.post(`calendar?day=${day}`, body)
      onClose()
    } catch (e) {
      setError(errorText(e))
    }
  }
  const remove = async () => {
    if (!event || !confirm('Eliminare l’evento?')) return
    await api.del(`calendar/${event.id}?day=${day}`)
    onClose()
  }

  return (
    <div>
      <DetailBar onBack={onClose}>
        {event && (
          <button type="button" className={btnDanger} onClick={() => void remove()}>
            Elimina
          </button>
        )}
        <button type="button" className={btnPrimary} onClick={() => void save()}>
          Salva
        </button>
      </DetailBar>
      {error && <Message tone="error">{error}</Message>}
      <div className="space-y-3 p-3">
        <p className="text-slate-400 text-sm capitalize">{dayLabel(day)}</p>
        <Label text="Titolo">
          <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Label>
        <div className="grid grid-cols-2 gap-3">
          <Label text="Inizio">
            <input type="time" className={field} value={start} onChange={(e) => setStart(e.target.value)} />
          </Label>
          <Label text="Fine">
            <input type="time" className={field} value={end} onChange={(e) => setEnd(e.target.value)} />
          </Label>
        </div>
        <Label text="Tipo">
          <select className={field} value={type} onChange={(e) => setType(e.target.value)}>
            {REMOTE_EVENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </Label>
        <Label text="Link della call (https)">
          <input className={field} value={meetLink} onChange={(e) => setMeetLink(e.target.value)} />
        </Label>
      </div>
    </div>
  )
}
