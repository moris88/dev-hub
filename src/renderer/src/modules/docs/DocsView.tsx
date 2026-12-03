import type { DocFile } from '@shared/ipc'
import { FileText } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Empty, Markdown, PageHeader } from '../../components/ui'

/** Titolo del documento: prima intestazione `# …`, altrimenti il nome del file senza estensione. */
export function docTitle(doc: DocFile): string {
  const heading = /^#\s+(.+)$/m.exec(doc.content)
  return heading?.[1]?.trim() || doc.name.replace(/\.md$/i, '')
}

/** Sezione Documenti: elenco dei file .md della cartella docs e anteprima Markdown. */
export function DocsView() {
  const [docs, setDocs] = useState<DocFile[] | null>(null)
  const [selected, setSelected] = useState('')
  const [query, setQuery] = useState('')

  useEffect(() => {
    void window.desktop.docs
      .list()
      .then((list) => {
        setDocs(list)
        setSelected((current) => current || list[0]?.name || '')
      })
      .catch(() => setDocs([]))
  }, [])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (docs ?? []).filter(
      (d) => !q || docTitle(d).toLowerCase().includes(q) || d.content.toLowerCase().includes(q),
    )
  }, [docs, query])
  const current = docs?.find((d) => d.name === selected)

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 px-6 py-5">
      <PageHeader
        title="Documenti"
        text="Articoli per sviluppatori: convenzioni, processi e buone pratiche."
      />
      {docs === null ? null : docs.length === 0 ? (
        <Empty>Nessun documento: la cartella docs non contiene file .md.</Empty>
      ) : (
        <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[16rem_1fr]">
          <div className="flex min-h-0 flex-col gap-2">
            <input
              aria-label="Cerca nei documenti"
              placeholder="Cerca nei documenti…"
              className="w-full"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <nav aria-label="Elenco documenti" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
              {visible.map((d) => (
                <button
                  key={d.name}
                  type="button"
                  onClick={() => setSelected(d.name)}
                  className={`flex w-full items-center gap-2 border px-3 py-2 text-left text-sm ${
                    d.name === selected
                      ? 'border-emerald-700 bg-emerald-950/40 text-white'
                      : 'border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <FileText size={14} className="shrink-0" />
                  <span className="min-w-0">
                    <span className="block truncate">{docTitle(d)}</span>
                    <span className="block truncate text-slate-500 text-xs">{d.name}</span>
                  </span>
                </button>
              ))}
              {visible.length === 0 && <p className="text-slate-500 text-sm">Nessun risultato.</p>}
            </nav>
          </div>
          <article className="min-h-0 min-w-0 overflow-y-auto border border-slate-800 p-5">
            {current ? <Markdown>{current.content}</Markdown> : <Empty>Seleziona un documento.</Empty>}
          </article>
        </div>
      )}
    </div>
  )
}
