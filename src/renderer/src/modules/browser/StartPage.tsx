import { googleSearchUrl } from '@shared/browser'
import { START_LINKS } from '@shared/browser-links'
import { Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { btnPrimary, field, SectionTitle } from '../../components/ui'

/** Ritardo (ms) tra un blocco e il successivo nell'apertura della home: i link appaiono come post-it sulla bacheca. */
const STEP_MS = 70
/** Durata (ms) della ricerca che «vola» verso la barra degli indirizzi prima che Google si apra. */
const LAUNCH_MS = 900

/** Pagina iniziale del browser (nessuna scheda aperta): ricerca Google e link consigliati, centrati. */
export function StartPage({ onOpen }: { onOpen: (url: string) => void }) {
  const [query, setQuery] = useState('')
  /** Testo della ricerca in partenza: durante l'animazione la home si vela e la ricerca sale verso l'indirizzo. */
  const [launching, setLaunching] = useState<string | null>(null)
  const timer = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    },
    [],
  )

  const search = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const url = googleSearchUrl(query)
    if (!url || launching !== null) return
    setLaunching(query.trim())
    timer.current = window.setTimeout(() => {
      timer.current = null
      onOpen(url)
      setQuery('')
      setLaunching(null)
    }, LAUNCH_MS)
  }

  return (
    <div className="relative h-full overflow-y-auto px-6 py-5">
      <div className="mx-auto max-w-5xl space-y-6 text-center">
        <h2 className="start-rise pt-8 font-semibold text-2xl text-slate-100" style={delay(0)}>
          <span className="start-type">Cosa cerchi?</span>
        </h2>
        <form
          role="search"
          onSubmit={search}
          className={`relative z-10 mx-auto w-full max-w-xl ${launching === null ? 'start-search' : 'start-fly'}`}
        >
          <label className="relative block">
            <span className="sr-only">Cerca su Google</span>
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-500"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cerca su Google"
              autoFocus
              disabled={launching !== null}
              className={`${field} h-11 w-full pr-24 pl-9 text-base`}
            />
            <button
              type="submit"
              disabled={launching !== null}
              className={`${btnPrimary} absolute top-1/2 right-1 -translate-y-1/2 px-3 py-1.5`}
            >
              Cerca
            </button>
            {launching !== null && (
              <span aria-hidden className="start-sweep absolute inset-x-0 -bottom-px h-0.5 bg-emerald-500" />
            )}
          </label>
        </form>
        <p role="status" className="relative z-10 h-5 text-sm text-slate-400">
          {launching !== null ? `Apro «${launching}» su Google…` : null}
        </p>
        {launching === null && (
          <p className="start-rise text-slate-400 text-sm" style={delay(1)}>
            Oppure scrivi un indirizzo nella barra qui sopra e apri uno dei siti consigliati. Cookie e accessi
            restano salvati tra un avvio e l’altro.
          </p>
        )}
        {START_LINKS.map((g, i) => (
          <section key={g.title} className="start-rise space-y-2" style={delay(i + 2)}>
            <SectionTitle>{g.title}</SectionTitle>
            <ul className="flex flex-wrap justify-center gap-2">
              {g.links.map((l, j) => (
                <li key={l.url} className="board-sticky w-40" style={delay(i * 2 + j + 3)}>
                  <button
                    type="button"
                    title={l.url}
                    disabled={launching !== null}
                    className={`${startLink} w-full px-3 py-2 text-center text-sm`}
                    onClick={() => onOpen(l.url)}
                  >
                    <span className="block truncate">{l.name}</span>
                    <span className="block truncate text-slate-500 text-xs">{new URL(l.url).hostname}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {launching !== null && <div aria-hidden className="start-veil absolute inset-0 z-0 bg-canvas" />}
    </div>
  )
}

/** Link consigliati: come `listItem`, ma l'hover usa il colore primario (`emerald-*`). */
const startLink = 'border border-slate-800 text-slate-300 transition-colors hover:border-emerald-500'

const delay = (step: number): React.CSSProperties => ({
  animationDelay: `${step * STEP_MS}ms`,
})
