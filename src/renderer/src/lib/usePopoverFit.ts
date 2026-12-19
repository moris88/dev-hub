import { type RefObject, useEffect, useRef } from 'react'

/** Bordo della finestra del menu (un pixel per lato). */
const BORDER_PX = 2

/**
 * Misura il contenuto naturale del menu (senza scorrimento) e lo manda al processo principale,
 * che adatta l'altezza della finestra. Si ripete a ogni cambio di dimensione del contenuto.
 */
export function usePopoverFit(): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let last = -1
    const fitWindow = () => {
      const height = Math.ceil(el.getBoundingClientRect().height) + BORDER_PX
      if (height === last) return
      last = height
      void window.desktop.barEvents.fit(height).catch(() => undefined)
    }
    fitWindow()
    const observer = new ResizeObserver(fitWindow)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return ref
}
