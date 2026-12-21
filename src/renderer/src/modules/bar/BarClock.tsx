import { nextEventAfter, type TodayEvent } from '@shared/bar-events'
import { CalendarClock } from 'lucide-react'
import { useEffect, useState } from 'react'

/** Ogni quanto si rilegge l'orario: il minuto cambia con al più questo ritardo. */
const TICK_MS = 15_000
/** Ogni quanto si rileggono gli eventi di oggi per il prossimo appuntamento. */
const EVENTS_MS = 60_000

/** L'orario dentro la barra: «14:05», con il prossimo evento di oggi; su quelle verticali solo ore e minuti. */
export function BarClock({ vertical }: { vertical: boolean }) {
  const [now, setNow] = useState(() => new Date())
  const [events, setEvents] = useState<TodayEvent[]>([])

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), TICK_MS)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (vertical) return
    let alive = true
    const load = () => {
      window.desktop.barEvents
        .today()
        .then((list) => {
          if (alive) setEvents(list)
        })
        .catch(() => undefined)
    }
    load()
    const id = window.setInterval(load, EVENTS_MS)
    return () => {
      alive = false
      window.clearInterval(id)
    }
  }, [vertical])

  const hours = String(now.getHours()).padStart(2, '0')
  const minutes = String(now.getMinutes()).padStart(2, '0')

  if (vertical) {
    return (
      <span className="flex flex-col items-center font-medium text-xs leading-tight tabular-nums">
        <span>{hours}</span>
        <span>{minutes}</span>
      </span>
    )
  }

  const next = nextEventAfter(events, now.getHours() * 60 + now.getMinutes())
  return (
    <span className="flex min-w-0 items-center gap-2 font-medium text-xs tabular-nums">
      <span className="shrink-0">{`${hours}:${minutes}`}</span>
      {next && (
        <span
          className="flex shrink-0 items-center gap-1 text-slate-400"
          title={`Prossimo evento: ${next.title}`}
        >
          <CalendarClock size={12} aria-hidden="true" />
          <span>{next.minutes === 0 ? 'ora' : `${next.minutes} m`}</span>
        </span>
      )}
    </span>
  )
}
