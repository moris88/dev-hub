import type { EngineStatus } from '@shared/transcribe'
import { useCallback, useEffect, useState } from 'react'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Stato del motore di trascrizione (binario e modello) e installazione, con errori in italiano. */
export function useTranscribeEngine() {
  const [status, setStatus] = useState<EngineStatus | null>(null)
  const [installing, setInstalling] = useState(false)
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
    try {
      await window.desktop.transcribe.engineInstall()
    } catch (caught) {
      setError(messageOf(caught))
    } finally {
      setInstalling(false)
      await refresh()
    }
  }, [refresh])

  return { status, installing, error, install }
}
