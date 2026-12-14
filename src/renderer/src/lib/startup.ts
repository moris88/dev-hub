import { useEffect, useState } from 'react'

/** Durata minima della presentazione all'avvio: anche se i dati arrivano prima, l'animazione finisce. */
export const INTRO_MS = 3600

/** Dopo che dati e presentazione sono pronti, le viste si aprono con un secondo di «Pronto». */
export const VIEWS_DELAY_MS = 1000

const STARTED_AT = Date.now()

/** Vero quando la presentazione all'avvio è finita (conta dal caricamento del modulo). */
export function useIntroDone(): boolean {
  const [done, setDone] = useState(() => Date.now() - STARTED_AT >= INTRO_MS)
  useEffect(() => {
    if (done) return
    const timer = setTimeout(() => setDone(true), Math.max(0, STARTED_AT + INTRO_MS - Date.now()))
    return () => clearTimeout(timer)
  }, [done])
  return done
}
