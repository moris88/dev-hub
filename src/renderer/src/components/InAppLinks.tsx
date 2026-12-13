import { useEffect, useRef } from 'react'
import { useOpenInBrowser } from './useOpenInBrowser'

/**
 * Ogni link http(s) dell'app (Markdown, testi, pulsanti-link) si apre nel browser interno, in una nuova scheda.
 * Un solo ascoltatore sul documento: copre anche i link aggiunti dopo.
 * Va montato una volta, dentro l'app. Non tocca i link con `download`.
 */
export function InAppLinks() {
  const openInBrowser = useOpenInBrowser()
  const latest = useRef(openInBrowser)
  latest.current = openInBrowser

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.defaultPrevented) return
      const target = event.target instanceof Element ? event.target : null
      const link = target?.closest('a[href]')
      if (!(link instanceof HTMLAnchorElement) || link.hasAttribute('download')) return
      if (!/^https?:\/\//.test(link.href)) return
      event.preventDefault()
      void latest.current(link.href)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  return null
}
