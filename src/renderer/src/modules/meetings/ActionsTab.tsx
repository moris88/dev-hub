import { type MeetingGroup, openActionsOf } from '@shared/meeting-groups'
import type { ProjectMeetings } from '@shared/meetings'
import { ListChecks } from 'lucide-react'
import { useState } from 'react'
import { Empty, field, SectionTitle } from '../../components/ui'
import { TaskEditor } from '../work/TaskEditor'
import { ActionItem } from './ActionItem'
import { ManualActionForm } from './ManualActionForm'
import { useActionOps } from './useActionOps'

type Run = (op: () => Promise<ProjectMeetings>) => Promise<ProjectMeetings | null>

/** Azioni aperte di tutte le riunioni, per progetto. L'unico filtro è il progetto. */
export function ActionsTab({ groups, run }: { groups: MeetingGroup[]; run: Run }) {
  const ops = useActionOps(run)
  const [projectKey, setProjectKey] = useState('')
  const shown = projectKey ? groups.filter((g) => g.key === projectKey) : groups
  const total = shown.reduce((n, g) => n + openActionsOf(g).length, 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionTitle>Azioni da fare ({total})</SectionTitle>
        <label className="block font-medium text-slate-400 text-xs">
          Progetto
          <select
            className={`${field} mt-1.5`}
            value={projectKey}
            onChange={(e) => setProjectKey(e.target.value)}
          >
            <option value="">Tutti i progetti</option>
            {groups.map((g) => (
              <option key={g.key} value={g.key}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ManualActionForm groups={groups} run={run} />
      {ops.draft && <TaskEditor task={ops.draft.task} isNew onClose={ops.closeTask} onSave={ops.saveTask} />}
      {total === 0 ? (
        <Empty>
          <span className="inline-flex items-center gap-2">
            <ListChecks size={16} /> Nessuna azione aperta: creale dal lettore di una trascrizione o dal form
            qui sopra.
          </span>
        </Empty>
      ) : (
        shown.map((group) => {
          const items = openActionsOf(group)
          if (items.length === 0) return null
          return (
            <section key={group.key} aria-label={group.name} className="space-y-2">
              <h3 className="text-xs font-medium tracking-wide text-slate-400 uppercase">{group.name}</h3>
              <ul className="border border-slate-800">
                {items.map((item) => (
                  <ActionItem
                    key={item.action.id}
                    item={item}
                    busy={ops.busy !== null}
                    showSource
                    onCreate={() => ops.createTask(group, item)}
                    onDismiss={() => void ops.dismiss(group, item)}
                  />
                ))}
              </ul>
            </section>
          )
        })
      )}
    </div>
  )
}
