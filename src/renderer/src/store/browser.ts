import type { BrowserSite, BrowserTabState } from '@shared/browser'
import { atom, useSetAtom } from 'jotai'
import { useEffect } from 'react'
import { viewAtom } from './atoms'

/** Siti fissati nella sidebar (file `browsersites/<id>.json`). */
export const browserSitesAtom = atom<BrowserSite[]>([])
/** Preferiti: elenco a parte, non nella sidebar (`browserbookmarks/<id>.json`). */
export const browserBookmarksAtom = atom<BrowserSite[]>([])
/** Schede aperte: lo stato arriva dal main a ogni cambio. */
export const browserTabsAtom = atom<BrowserTabState[]>([])
/** Sito aperto dalla sidebar; null = browser con schede libere. */
export const browserSiteAtom = atom<string | null>(null)
/** Scheda libera in primo piano. */
export const browserActiveTabAtom = atom<string | null>(null)
/** Pagina interna della sezione Browser: le schede oppure cronologia e preferiti. */
export type BrowserPage = 'tabs' | 'history' | 'bookmarks'
export const browserPageAtom = atom<BrowserPage>('tabs')

const upsert = (all: BrowserTabState[], tab: BrowserTabState) =>
  all.some((t) => t.id === tab.id) ? all.map((t) => (t.id === tab.id ? tab : t)) : [...all, tab]

function asList<T>(list: T[] | undefined): T[] {
  return Array.isArray(list) ? list : []
}

/** Va montato una volta: carica siti e preferiti e tiene aggiornate le schede. */
export function BrowserSync() {
  const setSites = useSetAtom(browserSitesAtom)
  const setBookmarks = useSetAtom(browserBookmarksAtom)
  const setTabs = useSetAtom(browserTabsAtom)
  const setActive = useSetAtom(browserActiveTabAtom)
  const setPage = useSetAtom(browserPageAtom)
  const setSite = useSetAtom(browserSiteAtom)
  const setView = useSetAtom(viewAtom)
  useEffect(() => {
    const load = () => {
      void window.desktop.browser
        .sites()
        .then((list) => setSites(asList(list)))
        .catch(() => setSites([]))
      void window.desktop.browser
        .bookmarks()
        .then((list) => setBookmarks(asList(list)))
        .catch(() => setBookmarks([]))
    }
    load()
    void window.desktop.browser.tabs().then((list) => setTabs(asList(list)))
    const offData = window.desktop.onDataDirChanged(load)
    const offTab = window.desktop.browser.onTab((tab) => setTabs((all) => upsert(all, tab)))
    // Scheda aperta dal main (link dell'app o github.com): la sezione Browser la mostra subito.
    const offOpened = window.desktop.browser.onOpened((id) => {
      setSite(null)
      setActive(id)
      setPage('tabs')
      setView('browser')
    })
    return () => {
      offData()
      offTab()
      offOpened()
    }
  }, [setSites, setBookmarks, setTabs, setActive, setPage, setSite, setView])
  return null
}
