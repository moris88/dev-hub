import { scenarioTitle, stepLabel } from '@shared/planning/machine'
import type { DocName, PlanningFolderOverview, PlanningSummary } from '@shared/planning/types'
import { Archive, Eye, Play } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  askConfirm,
  Badge,
  chip,
  Empty,
  iconBtn,
  ListRow,
  listBox,
  SectionTitle,
  useToast,
} from '../../components/ui'
import { cleanError } from '../git/HistoryTab'
import { ArchivedPlanning, type Section } from './ArchivedPlanning'
import { DeletePlanning } from './DeletePlanning'
import { useRunningExecutions } from './execStore'
import { forgetFolder, readFolders } from './folders'
import { useWritingSessions } from './runStore'
import { StatusBadge } from './StatusBadge'

interface Props {
  /** Riapre un planning attivo (cartella e id della sessione). */
  onResume: (folder: string, id: string) => void
  busy: boolean
  /** Cambia quando si torna all'elenco, per rileggerlo. */
  refresh: unknown
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })

const describe = (s: PlanningSummary) =>
  [
    scenarioTitle(s.scenario),
    `passo «${stepLabel(s.step, s.scenario)}»`,
    s.tasksTotal ? `${s.tasksDone}/${s.tasksTotal} task` : '',
    when(s.updatedAt),
  ]
    .filter(Boolean)
    .join(' · ')

/**
 * Tutti i planning delle cartelle usate: quelli attivi si riprendono o si archiviano a mano
 * (l'archiviazione non è mai automatica), quelli archiviati si consultano.
 */
export function PlanningList({ onResume, busy, refresh }: Props) {
  const [items, setItems] = useState<PlanningFolderOverview[] | null>(null)
  const toast = useToast()
  // scritture ed esecuzioni in corso, anche su planning di altre sezioni: aggiornano l'elenco
  const writing = useWritingSessions()
  const running = useRunningExecutions()
  const liveKey = [...writing, ...running].join('|')
  const [deleting, setDeleting] = useState<{
    folder: string
    name: string
    id: string
    file: string
  } | null>(null)
  const [viewing, setViewing] = useState<{
    folder: string
    summary: PlanningSummary
    tab?: Section
  } | null>(null)

  /** Un pulsante per ogni documento scritto: si apre in sola lettura. */
  const docButtons = (folder: string, summary: PlanningSummary) =>
    [...(summary.recap ? (['RECAP'] as const) : []), ...summary.docs].map((d) => (
      <button
        key={d}
        type="button"
        className={chip(false, true)}
        title={`Apri ${d}.md in sola lettura`}
        onClick={() => setViewing({ folder, summary, tab: d })}
      >
        {d}.md
      </button>
    ))

  const load = useCallback(async () => {
    setItems(await window.desktop.planning.overview(readFolders()).catch(() => []))
  }, [])
  // biome-ignore lint/correctness/useExhaustiveDependencies: `refresh` e `liveKey` servono solo a rileggere l'elenco
  useEffect(() => {
    void load()
  }, [load, refresh, liveKey])

  const archive = async (folder: string, name: string, id: string) => {
    const ok = await askConfirm({
      title: 'Archiviare il planning?',
      text: `Il planning di «${name}» passa tra gli archiviati, in sola lettura. I file del progetto non cambiano.`,
      confirmLabel: 'Archivia',
      danger: true,
    })
    if (!ok) return
    await window.desktop.planning.archive(folder, id).catch((e) => toast('error', cleanError(e)))
    await load()
  }

  const remove = async (folder: string, file: string, id: string, docs: DocName[]) => {
    setDeleting(null)
    await window.desktop.planning
      .deleteArchived(folder, file, docs, id)
      .catch((e) => toast('error', cleanError(e)))
    await load()
  }

  if (!items) return null
  const active = items.flatMap((i) =>
    i.active.map((summary) => ({ folder: i.folder, name: i.name, summary })),
  )
  const broken = items.filter((i) => i.error)
  const archived = items.flatMap((i) =>
    i.archived.map((summary) => ({ folder: i.folder, name: i.name, summary })),
  )

  return (
    <div className="space-y-4">
      <section aria-label="Planning in corso" className="space-y-2">
        <SectionTitle>Planning in corso</SectionTitle>
        {active.length === 0 && broken.length === 0 ? (
          <Empty>Nessun planning in corso nelle cartelle usate.</Empty>
        ) : (
          <ul className={listBox}>
            {active.map(({ folder, name, summary: s }) => (
              <ListRow
                key={`${folder}/${s.id}`}
                title={
                  <span className="flex items-center gap-2">
                    <StatusBadge status={s.status} />
                    {writing.includes(s.id) && <Badge>In scrittura</Badge>}
                    {running.includes(s.id) && <Badge>In esecuzione</Badge>}
                    <span className="truncate">{`${name}${s.title ? ` — ${s.title}` : ''}`}</span>
                  </span>
                }
                subtitle={`${describe(s)} · ${folder}`}
                onSelect={busy ? undefined : () => onResume(folder, s.id)}
                actions={
                  <>
                    {docButtons(folder, s)}
                    <button
                      type="button"
                      className={iconBtn}
                      aria-label={`Riprendi il planning di ${name}`}
                      title="Riprendi"
                      disabled={busy}
                      onClick={() => onResume(folder, s.id)}
                    >
                      <Play size={15} />
                    </button>
                    <button
                      type="button"
                      className={iconBtn}
                      aria-label={`Archivia il planning di ${name}`}
                      title="Archivia (sola lettura, a mano)"
                      disabled={busy}
                      onClick={() => void archive(folder, name, s.id)}
                    >
                      <Archive size={15} />
                    </button>
                    <button
                      type="button"
                      className={iconBtn}
                      aria-label={`Consulta il planning di ${name}`}
                      title="Consulta"
                      onClick={() => setViewing({ folder, summary: s })}
                    >
                      <Eye size={15} />
                    </button>
                  </>
                }
                deleteLabel="Elimina per sempre"
                onDelete={() => setDeleting({ folder, name, id: s.id, file: '' })}
              />
            ))}
            {broken.map((i) => (
              <ListRow
                key={`broken/${i.folder}`}
                title={<span className="truncate">{i.name}</span>}
                subtitle={`${i.error} · ${i.folder}`}
                deleteLabel="Togli dall’elenco"
                onDelete={() => {
                  forgetFolder(i.folder)
                  void load()
                }}
              />
            ))}
          </ul>
        )}
      </section>
      {archived.length > 0 && (
        <section aria-label="Planning conclusi" className="space-y-2">
          <SectionTitle>Conclusi e archiviati (sola lettura)</SectionTitle>
          <ul className={`${listBox} max-h-80 overflow-y-auto`}>
            {archived.map(({ folder, name, summary }) => (
              <ListRow
                key={`${folder}/${summary.file}`}
                title={
                  <span className="flex items-center gap-2">
                    <StatusBadge status={summary.status} />
                    <span className="truncate">{`${name}${summary.title ? ` — ${summary.title}` : ''}`}</span>
                  </span>
                }
                subtitle={describe(summary)}
                onSelect={() => setViewing({ folder, summary })}
                deleteLabel="Elimina per sempre"
                onDelete={() => setDeleting({ folder, name, id: summary.id, file: summary.file })}
                actions={
                  <>
                    {docButtons(folder, summary)}
                    <button
                      type="button"
                      className={iconBtn}
                      aria-label={`Consulta il planning di ${name}`}
                      title="Consulta"
                      onClick={() => setViewing({ folder, summary })}
                    >
                      <Eye size={15} />
                    </button>
                  </>
                }
              />
            ))}
          </ul>
        </section>
      )}
      {deleting && (
        <DeletePlanning
          folder={deleting.folder}
          id={deleting.id}
          file={deleting.file}
          name={deleting.name}
          onClose={() => setDeleting(null)}
          onConfirm={(docs) => void remove(deleting.folder, deleting.file, deleting.id, docs)}
        />
      )}
      {viewing && (
        <ArchivedPlanning
          folder={viewing.folder}
          id={viewing.summary.id}
          file={viewing.summary.file}
          initial={viewing.tab}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  )
}
