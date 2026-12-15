import type { Alarm } from '@shared/alarms'
import { useEffect, useState } from 'react'

const POLL_MS = 3000

/** Numero di sveglie accese (stesso criterio di `countActive`), aggiornato alla modifica e a intervalli. */
export function useActiveAlarmCount(): number {
  const [count, setCount] = useState(0)

  useEffect(() => {
    let alive = true
    const load = () =>
      window.desktop.alarms
        .list()
        .then((alarms: Alarm[]) => {
          if (alive) setCount(alarms.filter((a) => a.enabled).length)
        })
        .catch(() => undefined)
    void load()
    const off = window.desktop.onAlarmsChanged(() => void load())
    const id = window.setInterval(load, POLL_MS)
    return () => {
      alive = false
      off()
      window.clearInterval(id)
    }
  }, [])

  return count
}
