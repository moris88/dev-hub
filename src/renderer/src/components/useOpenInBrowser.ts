import { normalizeUrl } from '@shared/browser'
import { useSetAtom } from 'jotai'
import { viewAtom } from '../store/atoms'
import { browserActiveTabAtom, browserPageAtom, browserSiteAtom } from '../store/browser'

/** Apre un indirizzo in una nuova scheda della sezione Browser; false se l'indirizzo non è valido. */
export function useOpenInBrowser(): (text: string) => Promise<boolean> {
  const setView = useSetAtom(viewAtom)
  const setSite = useSetAtom(browserSiteAtom)
  const setPage = useSetAtom(browserPageAtom)
  const setActive = useSetAtom(browserActiveTabAtom)
  return async (text) => {
    const url = normalizeUrl(text)
    if (!url) return false
    const id = await window.desktop.browser.open(url, null)
    if (!id) return false
    setSite(null)
    setPage('tabs')
    setActive(id)
    setView('browser')
    return true
  }
}
