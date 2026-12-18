import type { ClipHistory } from '@shared/clipboard-history'
import { useCallback, useEffect, useState } from 'react'

/** Cronologia degli appunti filtrata per testo: si ricarica a ogni cambiamento segnalato dal main. */
export function useClipboardHistory(query: string) {
  const [history, setHistory] = useState<ClipHistory | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(
    () =>
      window.desktop.clipboardHistory
        .list(query)
        .then((next) => {
          setHistory(next)
          setError(null)
        })
        .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e))),
    [query],
  )

  useEffect(() => {
    void reload()
    return window.desktop.onClipboardChanged(() => void reload())
  }, [reload])

  return { history, error }
}
