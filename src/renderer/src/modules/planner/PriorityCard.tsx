import {
  isEmergencyCard,
  type PlannerProject,
  type ProjectPriority,
  WEEKLY_MAX,
} from '@shared/planner/scheduler'
import { GripVertical, Trash2 } from 'lucide-react'
import { iconBtnDanger } from '../../components/ui'
import { EmergencyItemsEditor } from './EmergencyItemsEditor'
import { BudgetField } from './ManagementViews'
import { MoveButtons } from './MoveButtons'
import { WeekTasksEditor } from './WeekTasksEditor'

export const DRAG_TYPE = 'application/x-devhub-priority'

/** Card di un progetto della settimana nella kanban delle priorità. */
export function PriorityCard({
  project,
  detail,
  readOnly,
  onSave,
  onRemove,
  onMove,
}: {
  project: PlannerProject
  /** Riga informativa (ore residue dei task, slot P3…). */
  detail: string
  readOnly: boolean
  onSave: (project: PlannerProject) => void
  onRemove: (project: PlannerProject) => void
  /** Alternativa da tastiera al trascinamento. */
  onMove: (to: ProjectPriority) => void
}) {
  return (
    <article
      className="space-y-2 border border-slate-800 bg-canvas p-2.5"
      draggable={!readOnly}
      onDragStart={(event) => {
        event.dataTransfer.setData(DRAG_TYPE, `week:${project.id}`)
        event.dataTransfer.effectAllowed = 'move'
      }}
    >
      <header className="flex items-start gap-1.5">
        {!readOnly && (
          <GripVertical size={14} className="mt-0.5 shrink-0 cursor-grab text-slate-500" aria-hidden />
        )}
        <div className="min-w-0 flex-1">
          <h5 className="truncate font-medium text-sm">{project.name}</h5>
          <p className="text-slate-500 text-xs">{detail}</p>
        </div>
        {!readOnly && (
          <button
            type="button"
            className={iconBtnDanger}
            aria-label={`Togli ${project.name} dalla settimana`}
            onClick={() => onRemove(project)}
          >
            <Trash2 size={14} />
          </button>
        )}
      </header>
      {!readOnly && (
        <MoveButtons
          targets={(['P1', 'P2', 'P3'] as const).filter(
            (p) => p !== project.priority && (!project.linkedTaskId || p === 'P3'),
          )}
          label={project.name}
          onPick={onMove}
        />
      )}
      {isEmergencyCard(project) ? (
        <EmergencyItemsEditor
          items={project.items ?? []}
          disabled={readOnly}
          onChange={(items) => onSave({ ...project, items })}
        />
      ) : project.priority === 'P3' ? (
        <p className="text-slate-400 text-xs">Slot da {project.durationMinutes ?? 60} min</p>
      ) : (
        <BudgetField
          project={project}
          max={WEEKLY_MAX[project.priority]}
          disabled={readOnly}
          onSave={onSave}
        />
      )}
      {project.linkedProjectId && (
        <WeekTasksEditor
          projectId={project.linkedProjectId}
          taskIds={project.taskIds ?? []}
          disabled={readOnly}
          budgetMinutes={project.priority === 'P3' ? undefined : project.budgetMinutes}
          onChange={(taskIds) => onSave({ ...project, taskIds })}
        />
      )}
    </article>
  )
}
