import type { RepoDoc } from '@shared/repo-docs'
import { filterRepoDocs } from '@shared/repo-docs'
import { useAtomValue } from 'jotai'
import { useCallback, useEffect, useState } from 'react'
import { ActiveFolder } from '../../components/ActiveFolder'
import { askConfirm, Empty, field, ListRow, listBox, useToast } from '../../components/ui'
import { workFolderAtom } from '../../store/workFolder'
import { cleanError } from '../git/HistoryTab'
import { RepoDocEditor } from './RepoDocEditor'

/** I file .md della cartella di lavoro. Separata da Documenti: lì ci sono i documenti dell'app. */
export function RepoDocsView() {
  const toast = useToast()
  const folder = useAtomValue(workFolderAtom)
  const [docs, setDocs] = useState<RepoDoc[] | null>(null)
  const [query, setQuery] = useState('')
  const [current, setCurrent] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    if (!folder) return
    window.desktop.repoDocs
      .list(folder)
      .then(setDocs)
      .catch((e: unknown) => toast('error', cleanError(e)))
  }, [folder, toast])

  const select = useCallback(
    async (path: string) => {
      if (path === current) return
      if (
        dirty &&
        !(await askConfirm({
          title: 'Modifiche non salvate',
          text: 'Cambiando file perdi le modifiche non salvate. Continuare?',
          confirmLabel: 'Cambia file',
          danger: true,
        }))
      )
        return
      setDirty(false)
      setCurrent(path)
    },
    [current, dirty],
  )

  if (!folder)
    return (
      <div className="px-6 py-5">
        <Empty>
          Scegli la cartella di lavoro dalla barra laterale («Cartella di lavoro»): qui compaiono i file .md.
        </Empty>
      </div>
    )

  const visible = docs ? filterRepoDocs(docs, query) : []

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 px-6 py-5">
      <ActiveFolder folder={folder} />
      <div className="flex min-h-0 flex-1 gap-4">
        <aside className="flex w-72 shrink-0 flex-col gap-2">
          <input
            className={field}
            placeholder="Cerca un file…"
            aria-label="Cerca un file Markdown"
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
                onSelect={() => void select(d.path)}
              />
            ))}
          </ul>
        </aside>
        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          {current ? (
            <RepoDocEditor folder={folder} rel={current} onDirty={setDirty} />
          ) : (
            <Empty>Scegli un file dall'elenco.</Empty>
          )}
        </section>
      </div>
    </div>
  )
}
