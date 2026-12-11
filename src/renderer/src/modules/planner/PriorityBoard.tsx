import {
  type CalendarEvent,
  emergencyMinutes,
  isEmergencyCard,
  maxProjectsOf,
  type PlannerProject,
  type ProjectPriority,
  type Settings,
  WEEKLY_MAX,
} from '@shared/planner/scheduler'
import { DEFAULT_TASK_MINUTES } from '@shared/taskSlots'
import type { Project as AppProject, Task } from '@shared/types'
import { MoveButtons } from './MoveButtons'
import { DRAG_TYPE, PriorityCard } from './PriorityCard'
import { PriorityColumn } from './PriorityColumn'

const PRIORITIES: ProjectPriority[] = ['P1', 'P2', 'P3']
const TONE: Record<ProjectPriority, string> = {
  P1: 'border-t-rose-400',
  P2: 'border-t-amber-400',
  P3: 'border-t-emerald-400',
}

const hours = (minutes: number) => `${(minutes / 60).toFixed(1).replace('.', ',')} h`
const timeOf = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

/** Scheda «Priorità progetti» come kanban: si trascinano i progetti tra Da pianificare, P1, P2 e P3. */
export function PriorityBoard({
  linkable,
  looseTasks,
  remainingByProject,
  projects,
  events,
  settings,
  readOnly,
  onSave,
  onMove,
  onRemove,
}: {
  linkable: AppProject[]
  looseTasks: Task[]
  remainingByProject: Record<string, number>
  projects: PlannerProject[]
  events: CalendarEvent[]
  settings: Settings
  readOnly: boolean
  /** Aggiunge o aggiorna un progetto della settimana. */
  onSave: (project: PlannerProject) => void
  onMove: (project: PlannerProject, to: ProjectPriority) => void
  onRemove: (project: PlannerProject) => void
}) {
  const takenProjects = new Set(projects.map((p) => p.linkedProjectId))
  const takenTasks = new Set(projects.map((p) => p.linkedTaskId))
  const poolProjects = linkable.filter((p) => !takenProjects.has(p.id))
  const poolTasks = looseTasks.filter((t) => !takenTasks.has(t.id))
  const byPriority = (priority: ProjectPriority) => projects.filter((p) => p.priority === priority)
  // La card Emergenze non conta come progetto (limiti e regola P1 → P2 → P3).
  const realByPriority = (priority: ProjectPriority) =>
    byPriority(priority).filter((p) => !isEmergencyCard(p))
  const hasEmergency = projects.some(isEmergencyCard)

  // P2 richiede almeno un P1, P3 almeno un P2 (stessa regola della vista precedente).
  const blockedReason = (priority: ProjectPriority, movingId?: string) => {
    const others = (p: ProjectPriority) => realByPriority(p).filter((item) => item.id !== movingId).length
    if (priority === 'P2' && others('P1') === 0) return 'Inserisci prima almeno un progetto P1.'
    if (priority === 'P3' && others('P2') === 0) return 'Inserisci prima i progetti P1 e P2.'
    return undefined
  }

  const addApp = (app: AppProject, priority: ProjectPriority) => {
    const fallback = Math.ceil((remainingByProject[app.id] ?? 0) / 15) * 15
    onSave({
      id: crypto.randomUUID(),
      linkedProjectId: app.id,
      name: app.name,
      description: app.description,
      priority,
      ...(priority === 'P3'
        ? { durationMinutes: 60 }
        : {
            budgetMinutes: Math.min(
              WEEKLY_MAX[priority],
              Math.max(15, fallback || settings.minBudgets[priority]),
            ),
          }),
    })
  }

  const drop = (target: ProjectPriority | 'pool', payload: string) => {
    if (readOnly) return
    const [kind, id] = payload.split(':')
    if (kind === 'week') {
      const project = projects.find((p) => p.id === id)
      if (!project) return
      if (target === 'pool') onRemove(project)
      else if (isEmergencyCard(project) || !blockedReason(target, project.id)) onMove(project, target)
      return
    }
    if (kind === 'emergency') {
      if (target === 'pool' || hasEmergency) return
      onSave({
        id: crypto.randomUUID(),
        kind: 'emergency',
        name: 'Emergenze',
        description: '',
        priority: target,
        items: [],
      })
      return
    }
    if (target === 'pool' || blockedReason(target)) return
    if (kind === 'app') {
      const app = poolProjects.find((p) => p.id === id)
      if (app) addApp(app, target)
    } else if (kind === 'task' && target === 'P3') {
      const task = poolTasks.find((t) => t.id === id)
      if (!task) return
      const estimate = Math.ceil((task.estimateMinutes ?? DEFAULT_TASK_MINUTES) / 15) * 15
      onSave({
        id: crypto.randomUUID(),
        linkedTaskId: task.id,
        name: task.title,
        description: '',
        priority: 'P3',
        durationMinutes: Math.min(120, Math.max(15, estimate)),
      })
    }
  }

  const detailOf = (project: PlannerProject) => {
    if (isEmergencyCard(project))
      return `${hours(emergencyMinutes(project))} · slot Emergenza, piazzati nel turno di ${project.priority}`
    if (project.priority === 'P3') {
      const slots = events.filter((e) => e.projectId === project.id && e.type === 'PROJECT_P3')
      return slots.length ? slots.map((e) => timeOf(e.start)).join(' · ') : 'Non ancora a calendario'
    }
    const remaining = project.linkedProjectId ? remainingByProject[project.linkedProjectId] : undefined
    return remaining !== undefined ? `Task aperti: ${hours(remaining)} residue` : 'Voce libera'
  }

  const poolCard = (payload: string, title: string, detail: string, targets: ProjectPriority[]) => (
    <article
      key={payload}
      draggable={!readOnly}
      onDragStart={(event) => {
        event.dataTransfer.setData(DRAG_TYPE, payload)
        event.dataTransfer.effectAllowed = 'move'
      }}
      className={`border border-slate-800 bg-canvas px-2.5 py-2 ${readOnly ? '' : 'cursor-grab hover:border-slate-600'}`}
    >
      <p className="truncate text-sm">{title}</p>
      <p className="text-slate-500 text-xs">{detail}</p>
      {!readOnly && <MoveButtons targets={targets} label={title} onPick={(to) => drop(to, payload)} />}
    </article>
  )

  return (
    <div className="space-y-4">
      <p className="max-w-4xl text-slate-400 text-sm">
        Trascina i progetti da «Da pianificare» in P1, P2 o P3 e spostali tra le colonne; riportali a sinistra
        per toglierli dalla settimana. In ogni card imposti il budget e scegli i task del progetto da fare in
        settimana (o ne crei uno), con la loro stima. Gli slot non si creano qui: nel Calendario usa «Genera
        piano» o «Proponi la settimana con AI».
      </p>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <PriorityColumn
          title={`Da pianificare · ${poolProjects.length + poolTasks.length + (hasEmergency ? 0 : 1)}`}
          tone="border-t-slate-500"
          info="Progetti attivi e task senza progetto (questi solo in P3)."
          disabled={readOnly}
          onDropItem={(payload) => drop('pool', payload)}
        >
          {!hasEmergency &&
            poolCard('emergency:new', 'Emergenze', 'Task che nascono e muoiono nella settimana', PRIORITIES)}
          {poolProjects.map((p) =>
            poolCard(
              `app:${p.id}`,
              p.name,
              `Task aperti: ${hours(remainingByProject[p.id] ?? 0)}`,
              PRIORITIES,
            ),
          )}
          {poolTasks.map((t) => poolCard(`task:${t.id}`, t.title, 'Task senza progetto · solo P3', ['P3']))}
        </PriorityColumn>
        {PRIORITIES.map((priority) => {
          const list = byPriority(priority)
          const count = realByPriority(priority).length
          const limit = maxProjectsOf(settings, priority)
          const budget = list.reduce(
            (sum, p) => sum + (isEmergencyCard(p) ? emergencyMinutes(p) : (p.budgetMinutes ?? 0)),
            0,
          )
          return (
            <PriorityColumn
              key={priority}
              title={`${priority} · ${count}/${limit}`}
              tone={TONE[priority]}
              info={
                priority === 'P3'
                  ? 'Uno slot a settimana per voce.'
                  : `Budget ${hours(budget)} · consigliato ${hours(settings.minBudgets[priority])}–${hours(WEEKLY_MAX[priority])}`
              }
              warning={
                blockedReason(priority) ??
                (count > limit ? `Oltre il limite di ${limit}: toglierne ${count - limit}.` : undefined)
              }
              disabled={readOnly}
              onDropItem={(payload) => drop(priority, payload)}
            >
              {list.map((project) => (
                <PriorityCard
                  key={project.id}
                  project={project}
                  detail={detailOf(project)}
                  readOnly={readOnly}
                  onSave={onSave}
                  onRemove={onRemove}
                  onMove={(to) => drop(to, `week:${project.id}`)}
                />
              ))}
              {list.length === 0 && <p className="text-slate-500 text-xs">Trascina qui un progetto.</p>}
            </PriorityColumn>
          )
        })}
      </div>
    </div>
  )
}
