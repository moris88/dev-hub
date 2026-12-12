import { parseReleases } from '@shared/releases'
import siteHtml from '../../../../../siteweb/public/index.html?raw'
import { Badge, SectionTitle } from '../../components/ui'

const RELEASES = parseReleases(siteHtml)

/** Novità di ogni versione (dalla più recente), in un riquadro ad altezza fissa con scorrimento. */
export function ReleaseNotes() {
  return (
    <section className="space-y-3" aria-label="Novità e versioni">
      <SectionTitle>Novità e versioni</SectionTitle>
      <div className="h-80 space-y-4 overflow-y-auto border border-slate-800 bg-panel p-4">
        {RELEASES.length === 0 && (
          <p className="text-slate-500 text-sm">Elenco delle versioni non disponibile.</p>
        )}
        {RELEASES.map((r) => (
          <article key={r.version} className="space-y-1.5">
            <div className="flex items-center gap-2">
              <h3 className="font-medium text-slate-200 text-sm">Versione {r.version}</h3>
              {r.current ? (
                <Badge>Corrente</Badge>
              ) : (
                r.date && <span className="text-slate-500 text-xs">{r.date}</span>
              )}
            </div>
            <ul className="list-disc space-y-1 pl-5 text-slate-400 text-sm">
              {r.changes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  )
}
