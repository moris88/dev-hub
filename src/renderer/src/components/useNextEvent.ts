import { type NextEvent, nextEventAfter, type TodayEvent } from '@shared/bar-events'
import { useEffect, useState } from 'react'

/** Ogni quanto si rilegge l'orario: il minuto cambia con al più questo ritardo. */
const TICK_MS = 15_000
/** Ogni quanto si rileggono gli eventi di oggi, anche senza modifiche al calendario. */
const EVENTS_MS = 60_000

/**
 * Il prossimo evento di oggi (senza ferie, permessi ed eventi Google), con i minuti che mancano.
 * Si aggiorna al passare dei minuti e quando cambiano i dati; `null` se non ce n'è.
 */
export function useNextEvent(): NextEvent | null {
  const [events, setEvents] = useState<TodayEvent[]>([])
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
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
    const off = window.desktop.onDataDirChanged(load)
    const id = window.setInterval(load, EVENTS_MS)
    return () => {
      alive = false
      off()
      window.clearInterval(id)
    }
  }, [])

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), TICK_MS)
    return () => window.clearInterval(id)
  }, [])

  return nextEventAfter(events, now.getHours() * 60 + now.getMinutes())
}
