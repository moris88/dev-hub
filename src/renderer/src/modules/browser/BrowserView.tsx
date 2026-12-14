import { type BrowserTabState, nextActiveTab, normalizeUrl, parseBarCommand, tabLabel } from '@shared/browser'
import { bookmarkFor } from '@shared/browser-history'
import { DEFAULT_SITE_ICON } from '@shared/site-icons'
import { useAtom, useSetAtom } from 'jotai'
import { Plus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { askConfirm, iconBtn, useToast } from '../../components/ui'
import { pendingAskAtom, viewAtom } from '../../store/atoms'
import {
  browserActiveTabAtom,
  browserBookmarksAtom,
  browserPageAtom,
  browserSiteAtom,
  browserSitesAtom,
  browserTabsAtom,
} from '../../store/browser'
import { BookmarksPage } from './BookmarksPage'
import { BrowserAiPanel } from './BrowserAiPanel'
import { BrowserToolbar, SiteBar } from './BrowserToolbar'
import { ErrorPage } from './ErrorPage'
import { HistoryPage } from './HistoryPage'
import { StartPage } from './StartPage'
import { useBrowserSurface } from './useBrowserSurface'

const newSite = (name: string, url: string) => {
  const now = new Date().toISOString()
  return {
    id: crypto.randomUUID(),
    name,
    url,
    icon: DEFAULT_SITE_ICON,
    createdAt: now,
    updatedAt: now,
  }
}

/**
 * Browser interno. Con un sito della sidebar mostra la sua scheda (creata alla prima apertura) con una
 * barra sottile senza indirizzo; la sezione Browser ha sempre la barra completa, le schede libere,
 * cronologia e preferiti. Le schede restano vive nel main cambiando sezione.
 */
export function BrowserView() {
  const [siteId, setSiteId] = useAtom(browserSiteAtom)
  const [sites, setSites] = useAtom(browserSitesAtom)
  const [bookmarks, setBookmarks] = useAtom(browserBookmarksAtom)
  const [tabs, setTabs] = useAtom(browserTabsAtom)
  const [activeFree, setActiveFree] = useAtom(browserActiveTabAtom)
  const [page, setPage] = useAtom(browserPageAtom)
  const setView = useSetAtom(viewAtom)
  const setPendingAsk = useSetAtom(pendingAskAtom)
  const toast = useToast()
  const [aiOpen, setAiOpen] = useState(false)
  const site = siteId ? sites.find((s) => s.id === siteId) : undefined
  const freeTabs = tabs.filter((t) => t.siteId === null)
  const tab: BrowserTabState | undefined = site
    ? tabs.find((t) => t.siteId === site.id)
    : (freeTabs.find((t) => t.id === activeFree) ?? (activeFree === null ? undefined : freeTabs[0]))
  const showingPage = !site && page !== 'tabs'

  // Sito fissato senza scheda: la si apre una volta sola.
  const opening = useRef<string | null>(null)
  useEffect(() => {
    if (!site || tab || opening.current === site.id) return
    opening.current = site.id
    void window.desktop.browser.open(site.url, site.id).finally(() => {
      opening.current = null
    })
  }, [site, tab])

  // Pagine di errore HTTP che l'utente ha chiesto di vedere comunque (scheda + indirizzo).
  const [shown, setShown] = useState<string[]>([])
  const errorKey = tab ? `${tab.id} ${tab.url}` : ''
  const error = tab?.error && !shown.includes(errorKey) ? tab.error : null
  const surface = useBrowserSurface(tab && !error && !showingPage ? tab.id : null)

  /** Apre in una nuova scheda libera e la porta in primo piano. */
  const openFree = async (url: string) => {
    const id = await window.desktop.browser.open(url, null)
    if (!id) return
    setSiteId(null)
    setPage('tabs')
    setActiveFree(id)
  }

  const go = async (input: string) => {
    const cmd = parseBarCommand(input)
    if (cmd.kind === 'empty')
      return toast(
        'error',
        cmd.command === 'search' ? 'Scrivi cosa cercare dopo /search.' : 'Scrivi la domanda dopo /ai.',
      )
    if (cmd.kind === 'ai') {
      // Nuova conversazione dell'Assistente AI con la domanda già inviata
      setPendingAsk(cmd.question)
      return setView('chat')
    }
    const url = cmd.kind === 'search' ? cmd.url : normalizeUrl(cmd.text)
    if (!url) return toast('error', 'Indirizzo non valido: scrivi un sito http o https.')
    setPage('tabs')
    if (tab) return void window.desktop.browser.navigate(tab.id, url)
    await openFree(url)
  }

  const close = async (id: string) => {
    await window.desktop.browser.close(id)
    setActiveFree(
      nextActiveTab(
        freeTabs.map((t) => t.id),
        id,
        tab?.id ?? null,
      ),
    )
    setTabs((all) => all.filter((t) => t.id !== id))
  }

  const pin = async () => {
    if (!tab) return
    const name = tabLabel(tab)
    const ok = await askConfirm({
      title: 'Fissa nella sidebar',
      text: `«${name}» diventerà una sezione della barra laterale e si aprirà con l’indirizzo ${tab.url}. Potrai rinominarla o toglierla in Impostazioni → Generale.`,
      confirmLabel: 'Fissa',
    })
    if (!ok) return
    try {
      const saved = await window.desktop.browser.saveSite(newSite(name, tab.url))
      setSites((all) => [saved, ...all])
      toast('success', `«${saved.name}» è ora nella sidebar.`)
    } catch (e) {
      toast('error', e instanceof Error ? e.message : String(e))
    }
  }

  const starred = tab ? bookmarkFor(bookmarks, tab.url) : undefined
  const star = async () => {
    if (!tab) return
    try {
      if (starred) {
        await window.desktop.browser.removeBookmark(starred.id)
        setBookmarks((all) => all.filter((b) => b.id !== starred.id))
        return toast('info', 'Tolto dai preferiti.')
      }
      const saved = await window.desktop.browser.saveBookmark(newSite(tabLabel(tab), tab.url))
      setBookmarks((all) => [saved, ...all])
      toast('success', 'Aggiunto ai preferiti.')
    } catch (e) {
      toast('error', e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="flex h-full flex-col">
      {site ? (
        <SiteBar tab={tab} name={site.name} onOpenInBrowser={() => tab && void openFree(tab.url)} />
      ) : (
        <>
          <FreeTabs
            tabs={freeTabs}
            active={showingPage ? null : (tab?.id ?? null)}
            onSelect={(id) => {
              setPage('tabs')
              setActiveFree(id)
            }}
            onClose={close}
          />
          <BrowserToolbar
            tab={tab}
            page={page}
            starred={Boolean(starred)}
            onGo={go}
            onPin={pin}
            onStar={star}
            onPage={setPage}
            aiOpen={aiOpen}
            onAi={() => setAiOpen((o) => !o)}
          />
        </>
      )}
      <div className="flex min-h-0 flex-1">
        <div ref={surface} className="relative min-w-0 flex-1 bg-canvas">
          {showingPage && page === 'history' && <HistoryPage onOpen={(url) => void openFree(url)} />}
          {showingPage && page === 'bookmarks' && <BookmarksPage onOpen={(url) => void openFree(url)} />}
          {!showingPage && tab && error && (
            <ErrorPage tab={tab} error={error} onShowSite={() => setShown((all) => [...all, errorKey])} />
          )}
          {!showingPage && !tab && site && <p className="p-6 text-slate-400 text-sm">Caricamento…</p>}
          {!showingPage && !tab && !site && <StartPage onOpen={(url) => void openFree(url)} />}
        </div>
        {aiOpen && !site && !showingPage && tab && !error && (
          <BrowserAiPanel tab={tab} onClose={() => setAiOpen(false)} />
        )}
      </div>
    </div>
  )
}

function FreeTabs({
  tabs,
  active,
  onSelect,
  onClose,
}: {
  tabs: BrowserTabState[]
  active: string | null
  onSelect: (id: string | null) => void
  onClose: (id: string) => void
}) {
  return (
    <div
      role="tablist"
      aria-label="Schede del browser"
      className="flex items-stretch overflow-x-auto border-slate-800 border-b"
    >
      {tabs.map((t) => (
        <div
          key={t.id}
          className={`flex max-w-56 items-center gap-1 border-slate-800 border-r px-2 text-sm ${t.id === active ? 'bg-slate-900 text-slate-100' : 'text-slate-400 hover:bg-slate-900/50'}`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={t.id === active}
            title={t.url}
            className="min-w-0 flex-1 truncate py-1.5 text-left"
            onClick={() => onSelect(t.id)}
          >
            {tabLabel(t)}
          </button>
          <button
            type="button"
            className={iconBtn}
            aria-label={`Chiudi ${tabLabel(t)}`}
            onClick={() => onClose(t.id)}
          >
            <X size={12} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className={`${iconBtn} mx-1`}
        aria-label="Nuova scheda"
        title="Nuova scheda"
        onClick={() => onSelect(null)}
      >
        <Plus size={14} />
      </button>
    </div>
  )
}
