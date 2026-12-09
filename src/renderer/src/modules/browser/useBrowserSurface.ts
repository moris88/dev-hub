import { useEffect, useRef, useState } from 'react'

/** Vero se è aperto un popup dell'app (Modal, ricerca, suggerimenti dell'indirizzo): il sito, che sta sopra, va nascosto. */
function useOverlayOpen(): boolean {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const check = () =>
      setOpen(document.querySelector('[aria-modal="true"], [data-browser-overlay]') !== null)
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])
  return open
}

/**
 * Area in cui il main mostra la scheda (WebContentsView nativa, sopra il DOM): ne manda i bordi
 * a ogni ridimensionamento e la nasconde quando la vista si smonta o c'è un popup dell'app aperto.
 */
export function useBrowserSurface(tabId: string | null) {
  const ref = useRef<HTMLDivElement>(null)
  const overlay = useOverlayOpen()
  useEffect(() => {
    const el = ref.current
    const send = () => {
      if (!el || !tabId || overlay) return void window.desktop.browser.show(null, null)
      const r = el.getBoundingClientRect()
      void window.desktop.browser.show(tabId, {
        x: r.x,
        y: r.y,
        width: r.width,
        height: r.height,
      })
    }
    send()
    const resize = new ResizeObserver(send)
    if (el) resize.observe(el)
    window.addEventListener('resize', send)
    return () => {
      resize.disconnect()
      window.removeEventListener('resize', send)
      void window.desktop.browser.show(null, null)
    }
  }, [tabId, overlay])
  return ref
}
