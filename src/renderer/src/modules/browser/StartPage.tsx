import { START_LINKS } from '@shared/browser-links'
import { listItem, SectionTitle } from '../../components/ui'

/** Pagina iniziale del browser (nessuna scheda aperta): link consigliati per lo sviluppo, centrati. */
export function StartPage({ onOpen }: { onOpen: (url: string) => void }) {
  return (
    <div className="h-full overflow-y-auto px-6 py-5">
      <div className="mx-auto max-w-5xl space-y-4 text-center">
        <p className="text-slate-400 text-sm">
          Scrivi un indirizzo nella barra qui sopra oppure apri uno dei siti consigliati. Cookie e accessi
          restano salvati tra un avvio e l’altro.
        </p>
        {START_LINKS.map((g) => (
          <section key={g.title} className="space-y-2">
            <SectionTitle>{g.title}</SectionTitle>
            <ul className="flex flex-wrap justify-center gap-2">
              {g.links.map((l) => (
                <li key={l.url} className="w-40">
                  <button
                    type="button"
                    title={l.url}
                    className={`${listItem(false)} w-full px-3 py-2 text-center text-sm`}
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
    </div>
  )
}
