import { RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Badge, btnDanger, btnSecondary, Confirm, Empty, iconBtn, PageHeader } from '../../components/ui'
import { displayTitle, useNotes } from '../../store/notes'
import { useWork } from '../../store/work'

/** Quante voci ci sono nel cestino (per il numero accanto alla voce del menu). */
export function useTrashCount(): number {
  const work = useWork()
  const { trashed } = useNotes()
  return (
    work.tasks.filter((t) => t.deletedAt).length +
    work.projects.filter((p) => p.deletedAt).length +
    work.sprints.filter((s) => s.deletedAt).length +
    work.estimates.filter((e) => e.deletedAt).length +
    trashed.length
  )
}

export function TrashView() {
  const work = useWork()
  const notes = useNotes()
  const [purge, setPurge] = useState<{ label: string; run: () => void } | null>(null)
  const items = [
    ...work.projects
      .filter((p) => p.deletedAt)
      .map((p) => ({
        key: `p${p.id}`,
        kind: 'Progetto',
        name: p.name,
        at: p.deletedAt ?? '',
        restore: () => work.restoreProject(p.id),
        purge: () => work.purgeProject(p.id),
      })),
    ...work.sprints
      .filter((s) => s.deletedAt)
      .map((s) => ({
        key: `s${s.id}`,
        kind: 'Sprint',
        name: s.name,
        at: s.deletedAt ?? '',
        restore: () => work.restoreSprint(s.id),
        purge: () => work.purgeSprint(s.id),
      })),
    ...work.tasks
      .filter((t) => t.deletedAt)
      .map((t) => ({
        key: `t${t.id}`,
        kind: 'Task',
        name: t.title,
        at: t.deletedAt ?? '',
        restore: () => work.restoreTask(t.id),
        purge: () => work.purgeTask(t.id),
      })),
    ...work.estimates
      .filter((e) => e.deletedAt)
      .map((e) => ({
        key: `e${e.id}`,
        kind: 'Stima',
        name: e.name,
        at: e.deletedAt ?? '',
        restore: () => work.restoreEstimate(e.id),
        purge: () => work.purgeEstimate(e.id),
      })),
    ...notes.trashed.map((n) => ({
      key: `n${n.id}`,
      kind: 'Nota',
      name: displayTitle(n),
      at: n.deletedAt ?? '',
      restore: () => void notes.restore(n),
      purge: () => void notes.remove(n.id),
    })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  return (
    <div className="h-full space-y-4 overflow-y-auto px-6 py-5">
      <PageHeader
        title="Cestino"
        text="Task, progetti, sprint, stime AI e note eliminati restano qui: puoi ripristinarli o eliminarli definitivamente."
      >
        {items.length > 0 && (
          <button
            type="button"
            className={btnDanger}
            onClick={() =>
              setPurge({
                label: `tutti i ${items.length} elementi del cestino`,
                run: () => {
                  for (const i of items) i.purge()
                },
              })
            }
          >
            <Trash2 size={15} /> Svuota tutto
          </button>
        )}
      </PageHeader>
      {items.length === 0 ? (
        <Empty>Il cestino è vuoto.</Empty>
      ) : (
        <ul className="divide-y divide-slate-800 border border-slate-800">
          {items.map((i) => (
            <li key={i.key} className="flex items-center gap-3 px-3 py-2.5">
              <Badge>{i.kind}</Badge>
              <span className="min-w-0 flex-1 truncate text-sm">{i.name}</span>
              <span className="text-slate-500 text-xs">{new Date(i.at).toLocaleDateString('it-IT')}</span>
              <button type="button" className={btnSecondary} onClick={i.restore}>
                <RotateCcw size={14} /> Ripristina
              </button>
              <button
                type="button"
                className={iconBtn}
                aria-label={`Elimina definitivamente ${i.name}`}
                onClick={() => setPurge({ label: `«${i.name}»`, run: i.purge })}
              >
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {purge && (
        <Confirm
          danger
          title="Elimina definitivamente"
          confirmLabel="Elimina"
          text={`Eliminare definitivamente ${purge.label}? L'operazione non si può annullare.`}
          onConfirm={purge.run}
          onClose={() => setPurge(null)}
        />
      )}
    </div>
  )
}
