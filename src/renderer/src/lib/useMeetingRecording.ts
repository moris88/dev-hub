import { useCallback, useEffect, useRef, useState } from 'react'
import { type AudioCapture, startAudioCapture } from './audio-capture'

export type RecordPhase = 'idle' | 'recording' | 'transcribing'

/** Registrazione ferma e conservata, in attesa del click su «Trascrivi». */
export interface PendingRecording {
  pendingId: string
  durationMs: number
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

interface Session {
  id: string
  capture: AudioCapture
}

/**
 * Registrazione di una riunione: microfono e audio di sistema. Fermarla la conserva soltanto:
 * la trascrizione parte solo con un'azione esplicita, così la riunione non si trascrive da sola.
 */
export function useMeetingRecording(microphoneId: string) {
  const [phase, setPhase] = useState<RecordPhase>('idle')
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [warnings, setWarnings] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingRecording | null>(null)
  const session = useRef<Session | null>(null)

  useEffect(() => {
    if (phase !== 'recording') return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [phase])

  /** Ferma la cattura e annulla la registrazione nel main, senza conservarla. */
  const abortSession = useCallback((message: string | null) => {
    const current = session.current
    session.current = null
    if (current) {
      current.capture.stop()
      void window.desktop.transcribe.recordingCancel(current.id).catch(() => undefined)
    }
    setPhase('idle')
    setStartedAt(null)
    if (message) setError(message)
  }, [])

  const begin = useCallback(async () => {
    setError(null)
    setWarnings([])
    let id: string
    try {
      id = await window.desktop.transcribe.recordingStart()
    } catch (caught) {
      setError(messageOf(caught))
      return
    }
    try {
      const capture = await startAudioCapture((pcm) => {
        // Se un blocco non viene salvato (per esempio oltre il limite) la registrazione si ferma con l'errore.
        window.desktop.transcribe.recordingAppend(id, pcm).catch((caught: unknown) => {
          abortSession(messageOf(caught))
        })
      }, microphoneId)
      session.current = { id, capture }
      setWarnings(capture.warnings)
      setNow(Date.now())
      setStartedAt(Date.now())
      setPhase('recording')
    } catch (caught) {
      void window.desktop.transcribe.recordingCancel(id).catch(() => undefined)
      setError(messageOf(caught))
    }
  }, [abortSession, microphoneId])

  /** Ferma la cattura e conserva la registrazione: resta in attesa di «Trascrivi». */
  const stop = useCallback(async () => {
    const current = session.current
    if (!current) return
    session.current = null
    current.capture.stop()
    setStartedAt(null)
    setPhase('idle')
    try {
      const saved = await window.desktop.transcribe.recordingStop(current.id)
      setPending(saved)
    } catch (caught) {
      setError(messageOf(caught))
    }
  }, [])

  /** Trascrive la registrazione in attesa; se fallisce resta in attesa e si può riprovare. */
  const transcribe = useCallback(
    async (finish: (pendingId: string) => Promise<unknown>) => {
      if (!pending) return
      setError(null)
      setPhase('transcribing')
      try {
        await finish(pending.pendingId)
        setPending(null)
      } catch (caught) {
        setError(messageOf(caught))
      } finally {
        setPhase('idle')
      }
    },
    [pending],
  )

  const discard = useCallback(async () => {
    if (!pending) return
    const { pendingId } = pending
    setPending(null)
    await window.desktop.transcribe.recordingDiscard(pendingId).catch(() => undefined)
  }, [pending])

  // Chiudere la riunione mentre si registra non deve lasciare il microfono acceso.
  useEffect(() => () => abortSession(null), [abortSession])

  return {
    phase,
    elapsedMs: startedAt === null ? 0 : now - startedAt,
    warnings,
    error,
    pending,
    begin,
    stop,
    transcribe,
    discard,
    abort: () => abortSession(null),
  }
}
