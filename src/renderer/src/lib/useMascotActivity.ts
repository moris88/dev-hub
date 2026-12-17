import { MASCOT_ACTIVITIES, MASCOT_ACTIVITY_EVERY_MS, type MascotActivity, pickOther } from '@shared/mascot'
import { useSetAtom } from 'jotai'
import { useEffect, useRef } from 'react'
import { mascotActivityAtom } from '../store/mascot'
import { useMusic } from './useMusic'

/**
 * Il robottino cambia attività ogni MASCOT_ACTIVITY_EVERY_MS, sempre diversa dalla precedente.
 * Mentre un brano suona ha la posa «music» (cuffie e ballo) per tutta la durata; poi riprende la rotazione.
 * Fermo se `enabled` è falso.
 */
export function useMascotActivity(enabled: boolean): void {
  const setActivity = useSetAtom(mascotActivityAtom)
  const music = useMusic()
  const listening = enabled && music.playing && music.index >= 0
  const listeningRef = useRef(false)
  const lastRef = useRef<MascotActivity | null>(null)

  useEffect(() => {
    if (!enabled) {
      setActivity('idle')
      return
    }
    const next = () => {
      if (listeningRef.current) return
      lastRef.current = pickOther(MASCOT_ACTIVITIES, lastRef.current) ?? null
      if (lastRef.current) setActivity(lastRef.current)
    }
    next()
    const timer = window.setInterval(next, MASCOT_ACTIVITY_EVERY_MS)
    return () => window.clearInterval(timer)
  }, [enabled, setActivity])

  useEffect(() => {
    listeningRef.current = listening
    if (!enabled) return
    if (listening) setActivity('music')
    else if (lastRef.current) setActivity(lastRef.current)
  }, [listening, enabled, setActivity])
}
