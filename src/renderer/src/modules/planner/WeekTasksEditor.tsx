import { newTask } from '@shared/factories'
import { openTasksOf } from '@shared/taskSlots'
import { useAtomValue } from 'jotai'
import { Plus, X } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { field, iconBtn } from '../../components/ui'
import { sprintsAtom, tasksAtom } from '../../store/atoms'
import { useWork } from '../../store/work'

const toMinutes = (hours: string) => Math.round(Number(hours.replace(',', '.')) * 60)
const validMinutes = (minutes: number) => Number.isFinite(minutes) && minutes >= 15 && minutes <= 6000

/**
 * Task del progetto scelti per la settimana. La stima si salva nel task (la stessa di Progetti e task);
 * «Nuovo task» crea un task vero nel progetto e lo sceglie subito.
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
  const { saveTask, addTasks } = useWork()
  const [title, setTitle] = useState('')
  const [hours, setHours] = useState('')

  const open = openTasksOf(projectId, tasks, sprints)
  const chosen = taskIds.flatMap((id) => open.filter((task) => task.id === id))
  const estimated = chosen.reduce((sum, task) => sum + (task.estimateMinutes ?? 0), 0)
  const overBudget = budgetMinutes !== undefined && budgetMinutes > 0 && estimated > budgetMinutes
  const available = open.filter((task) => !taskIds.includes(task.id))

  const create = (event: FormEvent) => {
    event.preventDefault()
    const minutes = toMinutes(hours)
    if (!title.trim() || !validMinutes(minutes)) return
    const task = newTask({
      title: title.trim(),
      projectId,
      estimateMinutes: minutes,
    })
    addTasks([task])
    onChange([...taskIds, task.id])
    setTitle('')
    setHours('')
  }

  return (
    <div className="space-y-1.5">
      <p className="font-medium text-slate-400 text-xs">Task della settimana</p>
      {chosen.length === 0 && (
        <p className="text-slate-500 text-xs">Nessun task scelto: il progetto non entra nel calendario.</p>
      )}
      {overBudget && (
        <p
          role="alert"
          className="border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-amber-200 text-xs"
        >
          Le stime dei task ({estimated / 60} h) superano il budget di {budgetMinutes / 60} h: aumenta le ore
          a settimana o togli un task.
        </p>
      )}
      {chosen.map((task) => (
        <div key={task.id} className="flex items-center gap-1.5">
          <span className="min-w-0 flex-1 truncate text-sm" title={task.title}>
            {task.title}
          </span>
          <input
            key={task.estimateMinutes}
            className={`${field} w-16! py-1 text-xs`}
            type="number"
            min={0.25}
            step={0.25}
            defaultValue={task.estimateMinutes ? task.estimateMinutes / 60 : ''}
            placeholder="ore"
            disabled={disabled}
            aria-label={`Stima in ore di ${task.title}`}
            onBlur={(e) => {
              const minutes = toMinutes(e.target.value)
              if (validMinutes(minutes) && minutes !== task.estimateMinutes)
                saveTask({ ...task, estimateMinutes: minutes })
            }}
          />
          <span className="text-slate-500 text-xs">h</span>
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
          onChange={(e) => e.target.value && onChange([...taskIds, e.target.value])}
        >
          <option value="">Aggiungi un task del progetto…</option>
          {available.map((task) => (
            <option key={task.id} value={task.id}>
              {task.title}
              {task.estimateMinutes ? ` · ${task.estimateMinutes / 60} h` : ''}
            </option>
          ))}
        </select>
      )}
      {!disabled && (
        <form onSubmit={create} className="flex items-center gap-1.5">
          <input
            className={`${field} min-w-0 flex-1 py-1 text-xs`}
            placeholder="Nuovo task…"
            value={title}
            maxLength={200}
            aria-label="Titolo del nuovo task"
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className={`${field} w-16! py-1 text-xs`}
            type="number"
            min={0.25}
            step={0.25}
            placeholder="ore"
            value={hours}
            aria-label="Stima in ore del nuovo task"
            onChange={(e) => setHours(e.target.value)}
          />
          <button
            type="submit"
            className={iconBtn}
            aria-label="Crea il task"
            disabled={!title.trim() || !validMinutes(toMinutes(hours))}
          >
            <Plus size={14} />
          </button>
        </form>
      )}
    </div>
  )
}
