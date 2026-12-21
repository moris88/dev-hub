import type { RepoDoc } from '@shared/repo-docs'
import { filterRepoDocs } from '@shared/repo-docs'
import { useAtomValue } from 'jotai'
import { useEffect, useState } from 'react'
import { ActiveFolder } from '../../components/ActiveFolder'
import { Empty, field, ListRow, listBox, PageHeader, useToast } from '../../components/ui'
import { workFolderAtom } from '../../store/workFolder'
import { cleanError } from '../git/HistoryTab'
import { PresentationEditor } from './PresentationEditor'

/** Presentazioni: i file .md della cartella di lavoro, da modificare, revisionare e presentare. */
export function PresentationsView() {
  const toast = useToast()
  const folder = useAtomValue(workFolderAtom)
  const [docs, setDocs] = useState<RepoDoc[] | null>(null)
  const [query, setQuery] = useState('')
  const [current, setCurrent] = useState<string | null>(null)

  const load = () => {
    if (!folder) return
    window.desktop.repoDocs
      .list(folder)
      .then(setDocs)
      .catch((e: unknown) => toast('error', cleanError(e)))
  }

  // Il file scelto resta valido solo nella cartella in cui è stato scelto.
  // biome-ignore lint/correctness/useExhaustiveDependencies: load ricarica l'elenco quando cambia la cartella
  useEffect(() => {
    setCurrent(null)
    load()
  }, [folder])

  if (!folder)
    return (
      <div className="px-6 py-5">
        <PageHeader
          title="Presentazioni"
          text="Ogni file .md della cartella di lavoro è una presentazione."
        />
        <div className="pt-4">
          <Empty>
            Scegli la cartella di lavoro dalla barra laterale («Cartella di lavoro»): qui compaiono i file
            .md.
          </Empty>
        </div>
      </div>
    )

  const visible = docs ? filterRepoDocs(docs, query) : []

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 px-6 py-5">
      <PageHeader
        title="Presentazioni"
        text="Le slide sono separate da una riga ---. Le note del relatore vanno dopo <!-- notes -->."
      />
      <ActiveFolder folder={folder} />
      <div className="flex min-h-0 flex-1 gap-4">
        <aside className="flex w-72 shrink-0 flex-col gap-2">
          <input
            className={field}
            placeholder="Cerca un file…"
            aria-label="Cerca una presentazione"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {docs === null && <Empty>Cerco i file…</Empty>}
          {docs?.length === 0 && <Empty>Nessun file .md nella cartella di lavoro.</Empty>}
          <ul className={`${listBox} min-h-0 flex-1 overflow-y-auto`}>
            {visible.map((d) => (
              <ListRow
                key={d.path}
                active={current === d.path}
                title={d.name}
                subtitle={d.path === d.name ? undefined : d.path}
                onSelect={() => setCurrent(d.path)}
              />
            ))}
          </ul>
        </aside>
        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          {current ? (
            <PresentationEditor
              key={current}
              folder={folder}
              rel={current}
              onOpen={(rel) => {
                setCurrent(rel)
                load()
              }}
            />
          ) : (
            <Empty>Scegli un file dall'elenco.</Empty>
          )}
        </section>
      </div>
    </div>
  )
}
