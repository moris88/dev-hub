import { type Slide, type SlideSessionState, splitSlides } from '@shared/slides'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { cleanError } from '../git/HistoryTab'

export interface SessionDeck {
  /** Sessione (cartella, file, slide corrente); null finché non arriva. */
  state: SlideSessionState | null
  slides: Slide[]
  /** Slide mostrata, da 0. */
  index: number
  error: string | null
  /** Sposta tutte le finestre della sessione su una slide. */
  go: (index: number) => void
}

/**
 * Carica il file di una sessione di presentazione e resta sincronizzato con l'indice comune:
 * pubblico, presentatore e commenti lo cambiano dal main, che lo rimanda a tutte le finestre.
 */
export function useSessionDeck(sessionId: string): SessionDeck {
  const [state, setState] = useState<SlideSessionState | null>(null)
  const [text, setText] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const off = window.desktop.onSlidesSync((next) => {
      if (next.id === sessionId) setState(next)
    })
    window.desktop.slides
      .state(sessionId)
      .then(async (session) => {
        if (cancelled) return
        setState(session)
        const content = await window.desktop.ide.read(session.root, session.rel)
        if (!cancelled) setText(content)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(cleanError(e))
      })
    return () => {
      cancelled = true
      off()
    }
  }, [sessionId])

  const slides = useMemo(() => (text === null ? [] : splitSlides(text)), [text])

  const go = useCallback(
    (index: number) => {
      void window.desktop.slides.go(sessionId, index).catch((e: unknown) => setError(cleanError(e)))
    },
    [sessionId],
  )

  return { state, slides, index: state?.index ?? 0, error, go }
}
