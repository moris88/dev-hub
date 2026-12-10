import { scenarioTitle, stepLabel } from '@shared/planning/machine'
import type { DocName, PlanningFolderOverview, PlanningSummary } from '@shared/planning/types'
import { Archive, Eye, Play } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  askConfirm,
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
import { forgetFolder, readFolders } from './folders'
import { StatusBadge } from './StatusBadge'

interface Props {
  /** Riapre il planning attivo della cartella. */
  onResume: (folder: string) => void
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

/** Tutti i planning delle cartelle usate: quelli in corso si riprendono, quelli archiviati si consultano. */
export function PlanningList({ onResume, busy, refresh }: Props) {
  const [items, setItems] = useState<PlanningFolderOverview[] | null>(null)
  const toast = useToast()
  const [deleting, setDeleting] = useState<{ folder: string; name: string; file: string } | null>(null)
  const [viewing, setViewing] = useState<{ folder: string; summary: PlanningSummary; tab?: Section } | null>(
    null,
  )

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
  // biome-ignore lint/correctness/useExhaustiveDependencies: `refresh` serve solo a rileggere l'elenco
  useEffect(() => {
    void load()
  }, [load, refresh])

  const archive = async (i: PlanningFolderOverview) => {
    const ok = await askConfirm({
      title: 'Archiviare il planning?',
      text: `Il planning di «${i.name}» passa tra gli archiviati, in sola lettura. I file del progetto non cambiano.`,
      confirmLabel: 'Archivia',
      danger: true,
    })
    if (!ok) return
    await window.desktop.planning.discard(i.folder).catch((e) => toast('error', cleanError(e)))
    await load()
  }

  const remove = async (folder: string, file: string, docs: DocName[]) => {
    setDeleting(null)
    await window.desktop.planning
      .deleteArchived(folder, file, docs)
      .catch((e) => toast('error', cleanError(e)))
    await load()
  }

  if (!items) return null
  const active = items.filter((i) => i.active || i.error)
  const archived = items.flatMap((i) =>
    i.archived.map((summary) => ({ folder: i.folder, name: i.name, summary })),
  )

  return (
    <div className="space-y-4">
      <section aria-label="Planning in corso" className="space-y-2">
        <SectionTitle>Planning in corso</SectionTitle>
        {active.length === 0 ? (
          <Empty>Nessun planning in corso nelle cartelle usate.</Empty>
        ) : (
          <ul className={listBox}>
            {active.map((i) => (
              <ListRow
                key={i.folder}
                title={
                  <span className="flex items-center gap-2">
                    {i.active && <StatusBadge status={i.active.status} />}
                    <span className="truncate">{`${i.name}${i.active?.title ? ` — ${i.active.title}` : ''}`}</span>
                  </span>
                }
                subtitle={i.active ? `${describe(i.active)} · ${i.folder}` : `${i.error} · ${i.folder}`}
                onSelect={i.active && !busy ? () => onResume(i.folder) : undefined}
                actions={
                  i.active && (
                    <>
                      {docButtons(i.folder, i.active)}
                      <button
                        type="button"
                        className={iconBtn}
                        aria-label={`Riprendi il planning di ${i.name}`}
                        title="Riprendi"
                        disabled={busy}
                        onClick={() => onResume(i.folder)}
                      >
                        <Play size={15} />
                      </button>
                      <button
                        type="button"
                        className={iconBtn}
                        aria-label={`Archivia il planning di ${i.name}`}
                        title="Archivia (sola lettura)"
                        disabled={busy}
                        onClick={() => void archive(i)}
                      >
                        <Archive size={15} />
                      </button>
                    </>
                  )
                }
                deleteLabel={i.active ? 'Elimina per sempre' : 'Togli dall’elenco'}
                onDelete={() => {
                  if (i.active) return setDeleting({ folder: i.folder, name: i.name, file: '' })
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
                onDelete={() => setDeleting({ folder, name, file: summary.file })}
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
          file={deleting.file}
          name={deleting.name}
          onClose={() => setDeleting(null)}
          onConfirm={(docs) => void remove(deleting.folder, deleting.file, docs)}
        />
      )}
      {viewing && (
        <ArchivedPlanning
          folder={viewing.folder}
          file={viewing.summary.file}
          initial={viewing.tab}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  )
}
