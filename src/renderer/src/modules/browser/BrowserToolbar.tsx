import type { BrowserTabState, TabAction } from '@shared/browser'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Bug,
  ExternalLink,
  History,
  Loader2,
  Pin,
  RotateCw,
  Sparkles,
  Star,
} from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { iconBtn } from '../../components/ui'
import type { BrowserPage } from '../../store/browser'
import { AddressInput } from './AddressInput'

const control = (tab: BrowserTabState | undefined, action: TabAction) =>
  tab && void window.desktop.browser.control(tab.id, action)

/** Indietro, avanti, ricarica/ferma: comuni alla barra completa e a quella dei siti fissati. */
function NavButtons({ tab }: { tab: BrowserTabState | undefined }) {
  return (
    <>
      <button
        type="button"
        className={iconBtn}
        aria-label="Indietro"
        disabled={!tab?.canGoBack}
        onClick={() => control(tab, 'back')}
      >
        <ArrowLeft size={16} />
      </button>
      <button
        type="button"
        className={iconBtn}
        aria-label="Avanti"
        disabled={!tab?.canGoForward}
        onClick={() => control(tab, 'forward')}
      >
        <ArrowRight size={16} />
      </button>
      <button
        type="button"
        className={iconBtn}
        aria-label={tab?.loading ? 'Ferma' : 'Ricarica'}
        disabled={!tab}
        onClick={() => control(tab, tab?.loading ? 'stop' : 'reload')}
      >
        {tab?.loading ? <Loader2 size={16} className="animate-spin" /> : <RotateCw size={16} />}
      </button>
    </>
  )
}

/** Barra sottile dei siti fissati aperti dalla sidebar: niente campo indirizzo. */
export function SiteBar({
  tab,
  name,
  onOpenInBrowser,
}: {
  tab: BrowserTabState | undefined
  name: string
  onOpenInBrowser: () => void
}) {
  return (
    <div className="flex items-center gap-1 border-slate-800 border-b px-2 py-1">
      <NavButtons tab={tab} />
      <span className="ml-1 min-w-0 flex-1 truncate font-semibold text-slate-200 text-sm" title={tab?.url}>
        {name}
      </span>
      <button
        type="button"
        className={iconBtn}
        aria-label="Apri nel Browser"
        title="Apri questa pagina in una scheda del Browser"
        disabled={!tab}
        onClick={onOpenInBrowser}
      >
        <ExternalLink size={16} />
      </button>
    </div>
  )
}

/** Barra completa della sezione Browser: sempre visibile, anche su cronologia e preferiti. */
export function BrowserToolbar({
  tab,
  page,
  starred,
  onGo,
  onPin,
  onStar,
  onPage,
  aiOpen,
  onAi,
}: {
  tab: BrowserTabState | undefined
  page: BrowserPage
  starred: boolean
  onGo: (text: string) => void
  onPin: () => void
  onStar: () => void
  onPage: (page: BrowserPage) => void
  aiOpen: boolean
  onAi: () => void
}) {
  const [text, setText] = useState(tab?.url ?? '')
  const input = useRef<HTMLInputElement>(null)
  const onTabs = page === 'tabs'
  // L'indirizzo segue la scheda, tranne mentre l'utente lo sta scrivendo.
  useEffect(() => {
    if (document.activeElement !== input.current) setText(onTabs ? (tab?.url ?? '') : '')
    if (!tab && onTabs) input.current?.focus()
  }, [tab, onTabs])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    onGo(text)
    input.current?.blur()
  }
  const current = onTabs ? tab : undefined
  return (
    <form onSubmit={submit} className="flex items-center gap-1 border-slate-800 border-b px-2 py-1.5">
      <NavButtons tab={current} />
      <AddressInput
        inputRef={input}
        value={text}
        onChange={setText}
        onPick={(url) => {
          onGo(url)
          input.current?.blur()
        }}
      />
      <button
        type="button"
        className={iconBtn}
        aria-pressed={starred}
        aria-label={starred ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'}
        title={starred ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'}
        disabled={!current}
        onClick={onStar}
      >
        <Star size={16} className={starred ? 'fill-current text-amber-300' : ''} />
      </button>
      <button
        type="button"
        className={iconBtn}
        aria-label="Fissa nella sidebar"
        title="Fissa nella sidebar"
        disabled={!current}
        onClick={onPin}
      >
        <Pin size={16} />
      </button>
      <button
        type="button"
        className={`${iconBtn} ${aiOpen ? 'text-emerald-300' : ''}`}
        aria-pressed={aiOpen}
        aria-label="AI sulla pagina"
        title="AI sulla pagina: domande e riassunto"
        disabled={!current}
        onClick={onAi}
      >
        <Sparkles size={16} />
      </button>
      <button
        type="button"
        className={iconBtn}
        aria-label="Strumenti per sviluppatori"
        title="Strumenti per sviluppatori"
        disabled={!current}
        onClick={() => control(current, 'devtools')}
      >
        <Bug size={16} />
      </button>
      <span className="mx-1 h-5 border-slate-800 border-l" aria-hidden />
      <button
        type="button"
        className={`${iconBtn} ${page === 'bookmarks' ? 'text-emerald-300' : ''}`}
        aria-pressed={page === 'bookmarks'}
        aria-label="Preferiti"
        title="Preferiti"
        onClick={() => onPage(page === 'bookmarks' ? 'tabs' : 'bookmarks')}
      >
        <Bookmark size={16} />
      </button>
      <button
        type="button"
        className={`${iconBtn} ${page === 'history' ? 'text-emerald-300' : ''}`}
        aria-pressed={page === 'history'}
        aria-label="Cronologia"
        title="Cronologia"
        onClick={() => onPage(page === 'history' ? 'tabs' : 'history')}
      >
        <History size={16} />
      </button>
    </form>
  )
}
