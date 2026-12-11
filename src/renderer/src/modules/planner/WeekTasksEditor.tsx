import { DEFAULT_TASK_MINUTES, openTasksOf } from '@shared/taskSlots'
import { formatMinutes } from '@shared/time'
import type { Task } from '@shared/types'
import { useAtomValue } from 'jotai'
import { X } from 'lucide-react'
import { Badge, field, iconBtn } from '../../components/ui'
import { PRIORITY_COLOR, PRIORITY_LABEL } from '../../lib/labels'
import { sprintsAtom, tasksAtom } from '../../store/atoms'

const minutesOf = (task: Task) => task.estimateMinutes ?? DEFAULT_TASK_MINUTES

/**
 * Task del progetto scelti per la settimana, nell'ordine di priorità. Le ore vengono dalla stima del task
 * (0,5 h se manca): si cambiano nel task, non qui.
 */
export function WeekTasksEditor({
  projectId,
  taskIds,
  disabled,
  budgetMinutes,
  onChange,
}: {
  /** Progetto dell'app (Project.id). */
  projectId: string
  taskIds: string[]
  disabled: boolean
  /** Budget settimanale della card (P1/P2): se le stime lo superano compare un avviso. */
  budgetMinutes?: number
  onChange: (taskIds: string[]) => void
}) {
  const tasks = useAtomValue(tasksAtom)
  const sprints = useAtomValue(sprintsAtom)

  // `open` è già in ordine di priorità: la scelta lo segue, così anche il piano.
  const open = openTasksOf(projectId, tasks, sprints)
  const chosen = open.filter((task) => taskIds.includes(task.id))
  const estimated = chosen.reduce((sum, task) => sum + minutesOf(task), 0)
  const overBudget = budgetMinutes !== undefined && budgetMinutes > 0 && estimated > budgetMinutes
  const available = open.filter((task) => !taskIds.includes(task.id))
  const ordered = (ids: string[]) => open.filter((task) => ids.includes(task.id)).map((task) => task.id)

  return (
    <div className="space-y-1.5">
      <p className="font-medium text-slate-400 text-xs">
        Task della settimana{chosen.length > 0 && ` · ${formatMinutes(estimated)}`}
      </p>
      {chosen.length === 0 && (
        <p className="text-slate-500 text-xs">Nessun task scelto: il progetto non entra nel calendario.</p>
      )}
      {overBudget && (
        <p
          role="alert"
          className="border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-amber-200 text-xs"
        >
          Le stime dei task ({formatMinutes(estimated)}) superano il budget di{' '}
          {formatMinutes(budgetMinutes ?? 0)}: aumenta le ore a settimana o togli un task.
        </p>
      )}
      {chosen.map((task) => (
        <div key={task.id} className="flex items-center gap-1.5">
          <Badge color={PRIORITY_COLOR[task.priority]}>{PRIORITY_LABEL[task.priority]}</Badge>
          <span className="min-w-0 flex-1 truncate text-sm" title={task.title}>
            {task.title}
          </span>
          <span
            className="text-slate-500 text-xs tabular-nums"
            title={task.estimateMinutes === null ? 'Senza stima: 0,5 h' : 'Stima del task'}
          >
            {formatMinutes(minutesOf(task))}
            {task.estimateMinutes === null && '*'}
          </span>
          {!disabled && (
            <button
              type="button"
              className={iconBtn}
              aria-label={`Togli ${task.title} dalla settimana`}
              onClick={() => onChange(taskIds.filter((id) => id !== task.id))}
            >
              <X size={14} />
            </button>
          )}
        </div>
      ))}
      {!disabled && available.length > 0 && (
        <select
          className={`${field} py-1 text-xs`}
          value=""
          aria-label="Aggiungi un task del progetto"
          onChange={(e) => e.target.value && onChange(ordered([...taskIds, e.target.value]))}
        >
          <option value="">Aggiungi un task del progetto…</option>
          {available.map((task) => (
            <option key={task.id} value={task.id}>
              [{PRIORITY_LABEL[task.priority]}] {task.title} · {formatMinutes(minutesOf(task))}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}
