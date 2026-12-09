import type { GcalState } from '@shared/google-calendar'
import type { CalendarEvent } from '@shared/types'
import { useCallback, useEffect, useState } from 'react'

/** Stato ed eventi di Google Calendar (solo importazione), aggiornati a ogni sincronizzazione. */
export function useGcal() {
  const [state, setState] = useState<GcalState | null>(null)
  const [events, setEvents] = useState<CalendarEvent[]>([])

  const reload = useCallback(async () => {
    const [nextState, nextEvents] = await Promise.all([
      window.desktop.gcal.state(),
      window.desktop.gcal.events(),
    ])
    setState(nextState)
    setEvents(nextState.enabled ? nextEvents : [])
  }, [])

  useEffect(() => {
    void reload()
    return window.desktop.onGcalChanged(() => void reload())
  }, [reload])

  return { state, events, reload }
}
