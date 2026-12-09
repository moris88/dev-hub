import type { BrowserError, BrowserTabState } from '@shared/browser'
import { ArrowLeft, Eye, RotateCw, WifiOff } from 'lucide-react'
import { btnPrimary, btnSecondary } from '../../components/ui'

/** Pagina di errore dell'app mostrata al posto del sito (rete assente, dominio sbagliato, 404, 500…). */
export function ErrorPage({
  tab,
  error,
  onShowSite,
}: {
  tab: BrowserTabState
  error: BrowserError
  /** Solo per gli errori HTTP: mostra comunque la pagina inviata dal sito. */
  onShowSite: () => void
}) {
  const control = (action: 'back' | 'reload') => void window.desktop.browser.control(tab.id, action)
  return (
    <div role="alert" className="grid h-full place-items-center p-6">
      <div className="max-w-lg space-y-4 text-center">
        {error.kind === 'http' ? (
          <p className="font-semibold text-6xl text-slate-600 tabular-nums">{error.code}</p>
        ) : (
          <WifiOff size={56} className="mx-auto text-slate-600" aria-hidden />
        )}
        <h2 className="font-semibold text-slate-100 text-xl">{error.title}</h2>
        <p className="text-slate-300 text-sm">{error.message}</p>
        <p className="break-all text-slate-500 text-xs">{tab.url}</p>
        {error.kind === 'network' && <p className="text-slate-600 text-xs">Codice di rete {error.code}</p>}
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className={btnPrimary} onClick={() => control('reload')}>
            <RotateCw size={14} className="mr-1 inline" /> Riprova
          </button>
          {tab.canGoBack && (
            <button type="button" className={btnSecondary} onClick={() => control('back')}>
              <ArrowLeft size={14} className="mr-1 inline" /> Indietro
            </button>
          )}
          {error.kind === 'http' && (
            <button type="button" className={btnSecondary} onClick={onShowSite}>
              <Eye size={14} className="mr-1 inline" /> Mostra la pagina del sito
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
