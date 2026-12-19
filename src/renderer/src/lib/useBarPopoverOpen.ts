import { useEffect, useRef } from 'react'

/** Chiama `onOpen` ogni volta che il menu della barra si riapre, così rilegge i dati freschi. */
export function useBarPopoverOpen(onOpen: () => void): void {
  const latest = useRef(onOpen)
  latest.current = onOpen
  useEffect(() => window.desktop.barEvents.onOpen(() => latest.current()), [])
}
