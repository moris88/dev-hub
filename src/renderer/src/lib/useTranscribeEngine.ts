import type { EngineProgress, EngineStatus } from '@shared/transcribe'
import { useCallback, useEffect, useState } from 'react'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Stato del motore di trascrizione (binario e modello) e installazione, con errori in italiano. */
export function useTranscribeEngine() {
  const [status, setStatus] = useState<EngineStatus | null>(null)
  const [installing, setInstalling] = useState(false)
  const [progress, setProgress] = useState<EngineProgress | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      setStatus(await window.desktop.transcribe.engineStatus())
    } catch (caught) {
      setError(messageOf(caught))
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const install = useCallback(async () => {
    setInstalling(true)
    setError(null)
    setProgress(null)
    const stopListening = window.desktop.transcribe.onEngineProgress(setProgress)
    try {
      await window.desktop.transcribe.engineInstall()
    } catch (caught) {
      setError(messageOf(caught))
    } finally {
      stopListening()
      setProgress(null)
      setInstalling(false)
      await refresh()
    }
  }, [refresh])

  return { status, installing, progress, error, install }
}
