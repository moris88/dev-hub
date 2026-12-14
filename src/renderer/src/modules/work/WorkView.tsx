import { isOverdue, localDateKey } from '@shared/dates'
import { newProject, newSprint, PALETTE } from '@shared/factories'
import { quickTaskToTask } from '@shared/quick-tasks'
import { formatMinutes, isRunning, trackedMinutes } from '@shared/time'
import type {
  Priority,
  Project,
  ProjectStatus,
  QuickTask,
  Sprint,
  SprintStatus,
  Status,
  Task,
} from '@shared/types'
import { useAtom, useAtomValue } from 'jotai'
import {
  CalendarClock,
  CheckSquare,
  Columns3,
  FolderKanban,
  Layers,
  List,
  Paperclip,
  Pencil,
  Play,
  Plus,
  Search,
  Square,
  StickyNote,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import {
  Badge,
  btnPrimary,
  btnSecondary,
  Confirm,
  Empty,
  field,
  fieldFixed,
  iconBtn,
  Label,
  Modal,
  PageHeader,
  Tabs,
  Tag,
  useToast,
} from '../../components/ui'
import {
  formatHours,
  PRIORITY_COLOR,
  PRIORITY_LABEL,
  PROJECT_STATUS_COLOR,
  PROJECT_STATUS_LABEL,
  SPRINT_STATUS_COLOR,
  SPRINT_STATUS_LABEL,
  STATUS_LABEL,
  STATUSES,
} from '../../lib/labels'
import {
  focusProjectAtom,
  focusTaskAtom,
  newTaskDraftAtom,
  pendingCreateAtom,
  projectsAtom,
  sprintsAtom,
} from '../../store/atoms'
import { useWork } from '../../store/work'
import { cleanError } from '../git/HistoryTab'
import { KanbanBoard } from './KanbanBoard'
import { OpenProjectRepo } from './OpenProjectRepo'
import { QuickTasks } from './QuickTasks'
import { SprintGantt } from './SprintGantt'
import { TaskEditor } from './TaskEditor'
import { useQuickTasks } from './useQuickTasks'
import { useTaskToNote } from './useTaskToNote'

type Tab = 'tasks' | 'projects' | 'sprints'
const TABS: { id: Tab; label: string; icon: typeof CheckSquare }[] = [
  { id: 'tasks', label: 'Task', icon: CheckSquare },
  { id: 'projects', label: 'Progetti', icon: FolderKanban },
  { id: 'sprints', label: 'Sprint', icon: Layers },
]

export function WorkView() {
  const [tab, setTab] = useState<Tab>('tasks')
  const _work = useWork()
  const focusTask = useAtomValue(focusTaskAtom)
  const focusProject = useAtomValue(focusProjectAtom)
  const pendingCreate = useAtomValue(pendingCreateAtom)
  // Dalla ricerca globale: porta sempre alla scheda dei task.
  useEffect(() => {
    if (focusTask || focusProject) setTab('tasks')
  }, [focusTask, focusProject])
  // Dal «+» della sidebar: porta alla scheda dell'elemento da creare (la scheda lo apre).
  useEffect(() => {
    if (pendingCreate === 'task') setTab('tasks')
    if (pendingCreate === 'project') setTab('projects')
    if (pendingCreate === 'sprint') setTab('sprints')
  }, [pendingCreate])
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Tabs tabs={TABS} value={tab} onChange={setTab} label="Sezioni" />
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        {tab === 'tasks' && <TasksTab />}
        {tab === 'projects' && <ProjectsTab />}
        {tab === 'sprints' && <SprintsTab />}
      </div>
    </div>
  )
}

/* ───────────────────────────── Task ───────────────────────────── */

const PRIORITY_RANK: Record<Priority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
}

function TasksTab() {
  const work = useWork()
  const projects = useAtomValue(projectsAtom)
  const sprints = useAtomValue(sprintsAtom)
  const toNote = useTaskToNote()
  const [focus, setFocus] = useAtom(focusTaskAtom)
  const [focusProject, setFocusProject] = useAtom(focusProjectAtom)
  const [draftTask, setDraftTask] = useAtom(newTaskDraftAtom)
  const [search, setSearch] = useState('')
  const [projectId, setProjectId] = useState('')
  const [sprintId, setSprintId] = useState('')
  const [status, setStatus] = useState<Status | ''>('')
  const [hideDone, setHideDone] = useState(true)
  const [sort, setSort] = useState<'priority' | 'due' | 'created'>('priority')
  const [layout, setLayout] = useState<'list' | 'kanban'>('list')
  // quickId: il task è la conversione di un task al volo, che si elimina al salvataggio.
  const [editing, setEditing] = useState<{ task: Task; isNew: boolean; quickId?: string } | null>(null)
  const quick = useQuickTasks()
  const convertQuick = (item: QuickTask) =>
    setEditing({
      task: quickTaskToTask(item, work.newTask({ projectId: projectId || null, sprintId: sprintId || null })),
      isNew: true,
      quickId: item.id,
    })

  // Apertura da altri moduli (es. dal calendario o dalle note).
  useEffect(() => {
    if (!focus) return
    const task = work.tasks.find((t) => t.id === focus)
    if (task) setEditing({ task, isNew: false })
    setFocus(null)
  }, [focus, setFocus, work.tasks])

  // Bozza di task nuovo (es. dalla scheda Issue): si apre nel form, salvata solo alla conferma.
  useEffect(() => {
    if (!draftTask) return
    setEditing({ task: draftTask, isNew: true })
    setDraftTask(null)
  }, [draftTask, setDraftTask])

  // «Nuovo task» dal «+» della sidebar: apre subito il form, senza filtri attivi.
  const [pendingCreate, setPendingCreate] = useAtom(pendingCreateAtom)
  useEffect(() => {
    if (pendingCreate !== 'task') return
    setPendingCreate(null)
    setEditing({
      task: work.newTask({ projectId: null, sprintId: null }),
      isNew: true,
    })
  }, [pendingCreate, setPendingCreate, work])

  // Azione di una riunione trasformata in task: si chiude quando il task viene salvato.

  useEffect(() => {
    if (!focusProject) return
    setProjectId(focusProject)
    setSprintId('')
    setFocusProject(null)
  }, [focusProject, setFocusProject])

  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  const sprintById = useMemo(() => new Map(sprints.map((s) => [s.id, s])), [sprints])
  const today = localDateKey()

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return work.tasks
      .filter((t) => {
        if (t.deletedAt) return false
        if (t.status === 'archived' && (hideDone || layout === 'kanban')) return false
        if (layout === 'list' && hideDone && t.completed) return false
        if (projectId && t.projectId !== projectId) return false
        if (sprintId && t.sprintId !== sprintId) return false
        if (status && t.status !== status) return false
        if (q && !`${t.title} ${t.description} ${t.tags.join(' ')}`.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => {
        if (sort === 'priority')
          return (
            PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
            (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9')
          )
        if (sort === 'due') return (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9')
        return b.createdAt.localeCompare(a.createdAt)
      })
  }, [work.tasks, search, projectId, sprintId, status, hideDone, sort, layout])

  const sprintOptions = sprints.filter((s) => !s.deletedAt && (!projectId || s.projectId === projectId))
  const totalMinutes = rows.reduce((sum, t) => sum + (t.estimateMinutes ?? 0), 0)

  return (
    <div className="space-y-4">
      <PageHeader
        title="Task"
        text={`${rows.length} task${totalMinutes ? ` · ${formatHours(totalMinutes)} stimate` : ''}`}
      >
        <div role="group" aria-label="Vista" className="flex border border-slate-700">
          {(
            [
              ['list', 'Lista', List],
              ['kanban', 'Kanban', Columns3],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              aria-pressed={layout === id}
              onClick={() => setLayout(id)}
              className={`flex items-center gap-1.5 px-3 py-2 text-sm ${layout === id ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'}`}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={btnPrimary}
          onClick={() =>
            setEditing({
              task: work.newTask({
                projectId: projectId || null,
                sprintId: sprintId || null,
              }),
              isNew: true,
            })
          }
        >
          <Plus size={16} /> Nuovo task
        </button>
      </PageHeader>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr]">
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute top-3 left-3 text-slate-500" />
          <input
            className={`${field} pl-8`}
            placeholder="Cerca nei task"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className={field}
          value={projectId}
          onChange={(e) => {
            setProjectId(e.target.value)
            setSprintId('')
          }}
          aria-label="Progetto"
        >
          <option value="">Tutti i progetti</option>
          {projects
            .filter((p) => !p.deletedAt)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
        <select
          className={field}
          value={sprintId}
          onChange={(e) => setSprintId(e.target.value)}
          aria-label="Sprint"
        >
          <option value="">Tutti gli sprint</option>
          {sprintOptions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          className={field}
          value={status}
          onChange={(e) => setStatus(e.target.value as Status | '')}
          aria-label="Stato"
        >
          <option value="">Tutti gli stati</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <select
          className={field}
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          aria-label="Ordina"
        >
          <option value="priority">Ordina: priorità</option>
          <option value="due">Ordina: scadenza</option>
          <option value="created">Ordina: più recenti</option>
        </select>
      </div>
      <label
        className={`flex items-center gap-2 text-slate-400 text-sm ${layout === 'kanban' ? 'hidden' : ''}`}
      >
        <Checkbox checked={hideDone} onChange={(v) => setHideDone(v)} /> Nascondi completati e archiviati
      </label>

      {rows.length === 0 ? (
        <Empty>Nessun task. Creane uno, oppure genera sprint e task da una stima AI o da una nota.</Empty>
      ) : layout === 'kanban' ? (
        <KanbanBoard
          tasks={rows}
          projectById={projectById}
          onOpen={(task) => setEditing({ task, isNew: false })}
          onMove={(task, next) => work.saveTask({ ...task, status: next })}
          onToggleTimer={(task) => (isRunning(task) ? work.stopTimer() : work.startTimer(task.id))}
          onToNote={(task) => void toNote(task)}
        />
      ) : (
        <ul className="divide-y divide-slate-800 border border-slate-800">
          {rows.map((t) => {
            const project = t.projectId ? projectById.get(t.projectId) : undefined
            const sprint = t.sprintId ? sprintById.get(t.sprintId) : undefined
            const overdue = !t.completed && isOverdue(t.dueDate, today)
            const subs = t.subtasks.length
            return (
              <li key={t.id} className="flex items-center gap-3 px-3 py-2.5 hover:bg-slate-900/60">
                <Checkbox
                  checked={t.completed}
                  label={`Completa ${t.title}`}
                  onChange={() => work.toggleTask(t.id)}
                />
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => setEditing({ task: t, isNew: false })}
                >
                  <p className={`truncate text-sm ${t.completed ? 'text-slate-500 line-through' : ''}`}>
                    {t.title}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {project && <Badge color={project.color}>{project.name}</Badge>}
                    {sprint && <Badge color={sprint.color}>{sprint.name}</Badge>}
                    <Badge color={PRIORITY_COLOR[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge>
                    <Badge>{STATUS_LABEL[t.status]}</Badge>
                    {t.estimateMinutes !== null && <Badge>{formatHours(t.estimateMinutes)}</Badge>}
                    {subs > 0 && (
                      <Badge>
                        {t.subtasks.filter((s) => s.completed).length}/{subs} sottotask
                      </Badge>
                    )}
                    {t.timeEntries.length > 0 && (
                      <Badge>
                        {formatMinutes(trackedMinutes(t))}
                        {t.estimateMinutes !== null && ` / ${formatMinutes(t.estimateMinutes)}`}
                      </Badge>
                    )}
                    {t.recurrence && <Badge>↻</Badge>}
                    {t.attachments.length > 0 && (
                      <Badge>
                        <Paperclip size={11} className="mr-1 inline" />
                        {t.attachments.length}
                      </Badge>
                    )}
                    {t.tags.map((tag) => (
                      <Tag key={tag}>#{tag}</Tag>
                    ))}
                  </div>
                </button>
                {!t.completed && (
                  <button
                    type="button"
                    className={`${iconBtn} ${isRunning(t) ? 'text-emerald-300' : ''}`}
                    aria-label={
                      isRunning(t) ? `Ferma il cronometro di ${t.title}` : `Avvia il cronometro su ${t.title}`
                    }
                    title={isRunning(t) ? 'Ferma il cronometro' : 'Avvia il cronometro'}
                    onClick={() => (isRunning(t) ? work.stopTimer() : work.startTimer(t.id))}
                  >
                    {isRunning(t) ? <Square size={15} /> : <Play size={15} />}
                  </button>
                )}
                {t.dueDate && (
                  <span
                    className={`flex items-center gap-1 text-xs ${overdue ? 'text-red-300' : 'text-slate-400'}`}
                  >
                    <CalendarClock size={13} />
                    {new Date(`${t.dueDate}T00:00`).toLocaleDateString('it-IT', {
                      day: '2-digit',
                      month: 'short',
                    })}
                  </span>
                )}
                <button
                  type="button"
                  className={iconBtn}
                  aria-label={`Copia ${t.title} in una nota adesiva`}
                  title="Copia in nota adesiva"
                  onClick={() => void toNote(t)}
                >
                  <StickyNote size={15} />
                </button>
                <button
                  type="button"
                  className={iconBtn}
                  aria-label={`Elimina ${t.title}`}
                  onClick={() => work.removeTask(t.id)}
                >
                  <Trash2 size={15} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <QuickTasks onConvert={convertQuick} />
      {editing && (
        <TaskEditor
          task={editing.task}
          isNew={editing.isNew}
          onClose={() => setEditing(null)}
          onSave={(task) => {
            work.saveTask(task)
            if (editing.quickId) quick.remove(editing.quickId)
          }}
          onDelete={(t) => work.removeTask(t.id)}
        />
      )}
    </div>
  )
}

/* ─────────────────────────── Progetti ─────────────────────────── */

function ProjectsTab() {
  const work = useWork()
  /** La stima da cui nasce il progetto, se ancora presente. */
  const estimateOf = (p: Project) => work.estimates.find((e) => e.id === p.estimateId) ?? null
  const [editing, setEditing] = useState<{
    project: Project
    isNew: boolean
  } | null>(null)
  const [deleting, setDeleting] = useState<Project | null>(null)
  const projects = work.projects.filter((p) => !p.deletedAt)

  // «Nuovo progetto» dal «+» della sidebar.
  const [pendingCreate, setPendingCreate] = useAtom(pendingCreateAtom)
  useEffect(() => {
    if (pendingCreate !== 'project') return
    setPendingCreate(null)
    setEditing({
      project: newProject({ color: PALETTE[projects.length % PALETTE.length] }),
      isNew: true,
    })
  }, [pendingCreate, setPendingCreate, projects.length])

  return (
    <div className="space-y-4">
      <PageHeader
        title="Progetti"
        text="Le priorità P1/P2/P3 si assegnano settimana per settimana dal Calendario → Priorità progetti."
      >
        <button
          type="button"
          className={btnPrimary}
          onClick={() =>
            setEditing({
              project: newProject({
                color: PALETTE[projects.length % PALETTE.length],
              }),
              isNew: true,
            })
          }
        >
          <Plus size={16} /> Nuovo progetto
        </button>
      </PageHeader>
      {projects.length === 0 ? (
        <Empty>Nessun progetto. Creane uno a mano oppure applica una stima AI.</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => {
            const tasks = work.tasks.filter((t) => t.projectId === p.id && !t.deletedAt)
            const done = tasks.filter((t) => t.completed).length
            const sprintCount = work.sprints.filter((s) => s.projectId === p.id && !s.deletedAt).length
            const minutes = tasks
              .filter((t) => !t.completed)
              .reduce((sum, t) => sum + (t.estimateMinutes ?? 0), 0)
            const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0
            return (
              <article
                key={p.id}
                className="border border-slate-800 bg-panel p-4"
                style={{ borderLeft: `3px solid ${p.color}` }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold">{p.name}</h3>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <Badge color={PROJECT_STATUS_COLOR[p.status]}>{PROJECT_STATUS_LABEL[p.status]}</Badge>
                      {estimateOf(p) && <Badge>Da stima: {estimateOf(p)?.name}</Badge>}
                      {(p.tags ?? []).map((tag) => (
                        <Tag key={tag}>#{tag}</Tag>
                      ))}
                    </div>
                  </div>
                  <div className="flex">
                    <button
                      type="button"
                      className={iconBtn}
                      aria-label={`Modifica ${p.name}`}
                      onClick={() => setEditing({ project: p, isNew: false })}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className={iconBtn}
                      aria-label={`Elimina ${p.name}`}
                      onClick={() => setDeleting(p)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
                {p.description && <p className="mt-2 line-clamp-2 text-slate-400 text-sm">{p.description}</p>}
                {p.repoPath && (
                  <div className="mt-2">
                    <OpenProjectRepo dir={p.repoPath} />
                  </div>
                )}
                <div className="mt-3 h-1.5 bg-slate-800">
                  <div className="h-full" style={{ width: `${pct}%`, background: p.color }} />
                </div>
                <p className="mt-2 text-slate-400 text-xs">
                  {done}/{tasks.length} task · {sprintCount} sprint
                  {minutes > 0 ? ` · ${formatHours(minutes)} residue` : ''}
                </p>
              </article>
            )
          })}
        </div>
      )}
      {editing && (
        <ProjectEditor
          project={editing.project}
          isNew={editing.isNew}
          onClose={() => setEditing(null)}
          onSave={work.saveProject}
        />
      )}
      {deleting && (
        <Confirm
          danger
          title="Elimina progetto"
          confirmLabel="Sposta nel cestino"
          text={`«${deleting.name}» finirà nel cestino insieme ai suoi sprint e task. Potrai ripristinarlo.`}
          onConfirm={() => work.removeProject(deleting.id)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  )
}

function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {PALETTE.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`Colore ${c}`}
          aria-pressed={value === c}
          onClick={() => onChange(c)}
          className={`h-6 w-6 border-2 ${value === c ? 'border-white' : 'border-transparent'}`}
          style={{ background: c }}
        />
      ))}
    </div>
  )
}

function ProjectEditor({
  project,
  isNew,
  onClose,
  onSave,
}: {
  project: Project
  isNew: boolean
  onClose: () => void
  onSave: (p: Project) => void
}) {
  const [draft, setDraft] = useState(project)
  const [tags, setTags] = useState((project.tags ?? []).join(', '))
  const toast = useToast()

  /** Sceglie la cartella con il selettore delle repo Git (la repo viene registrata anche lì). */
  const pickRepo = async () => {
    try {
      const repo = await window.desktop.git.repos.add()
      if (repo) setDraft((d) => ({ ...d, repoPath: repo.path }))
    } catch (e) {
      toast('error', cleanError(e))
    }
  }
  return (
    <Modal
      title={isNew ? 'Nuovo progetto' : 'Modifica progetto'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={!draft.name.trim()}
            onClick={() => {
              onSave({
                ...draft,
                name: draft.name.trim(),
                tags: [
                  ...new Set(
                    tags
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean),
                  ),
                ],
              })
              onClose()
            }}
          >
            Salva
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Label text="Nome">
          <input
            className={field}
            autoFocus
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </Label>
        <Label text="Descrizione">
          <textarea
            className={`${field} resize-y`}
            rows={3}
            value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
          />
        </Label>
        <Label text="Stato">
          <select
            className={field}
            value={draft.status}
            onChange={(e) => setDraft({ ...draft, status: e.target.value as ProjectStatus })}
          >
            {(Object.keys(PROJECT_STATUS_LABEL) as ProjectStatus[]).map((s) => (
              <option key={s} value={s}>
                {PROJECT_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </Label>
        <Label text="Tag (separati da virgola)">
          <input className={field} value={tags} onChange={(e) => setTags(e.target.value)} />
        </Label>
        <Label text="Colore">
          <ColorPicker value={draft.color} onChange={(color) => setDraft({ ...draft, color })} />
        </Label>
        <Label text="Repo Git collegata">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="min-w-0 flex-1 truncate font-mono text-slate-400 text-xs"
              title={draft.repoPath ?? ''}
            >
              {draft.repoPath || 'Nessuna repo collegata'}
            </span>
            <button type="button" className={btnSecondary} onClick={() => void pickRepo()}>
              Scegli repo…
            </button>
            {draft.repoPath && (
              <button
                type="button"
                className={btnSecondary}
                onClick={() => setDraft((d) => ({ ...d, repoPath: null }))}
              >
                Togli
              </button>
            )}
          </div>
        </Label>
      </div>
    </Modal>
  )
}

/* ──────────────────────────── Sprint ──────────────────────────── */

function SprintsTab() {
  const work = useWork()
  const [editing, setEditing] = useState<{
    sprint: Sprint
    isNew: boolean
  } | null>(null)
  const [deleting, setDeleting] = useState<Sprint | null>(null)
  const projects = work.projects.filter((p) => !p.deletedAt)
  const sprints = work.sprints.filter((s) => !s.deletedAt)
  const toast = useToast()

  // «Nuovo sprint» dal «+» della sidebar: serve almeno un progetto.
  const [pendingCreate, setPendingCreate] = useAtom(pendingCreateAtom)
  useEffect(() => {
    if (pendingCreate !== 'sprint') return
    setPendingCreate(null)
    const first = projects[0]
    if (!first) {
      toast('error', 'Crea prima un progetto.')
      return
    }
    setEditing({
      sprint: newSprint(first.id, {
        color: PALETTE[(sprints.length + 1) % PALETTE.length],
      }),
      isNew: true,
    })
  }, [pendingCreate, setPendingCreate, projects, sprints.length, toast])

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sprint"
        text="Ogni sprint appartiene a un progetto. Solo i task degli sprint attivi finiscono nel piano settimanale."
      >
        <button
          type="button"
          className={btnPrimary}
          disabled={projects.length === 0}
          title={projects.length === 0 ? 'Crea prima un progetto' : undefined}
          onClick={() =>
            projects[0] &&
            setEditing({
              sprint: newSprint(projects[0].id, {
                color: PALETTE[(sprints.length + 1) % PALETTE.length],
              }),
              isNew: true,
            })
          }
        >
          <Plus size={16} /> Nuovo sprint
        </button>
      </PageHeader>
      <SprintGantt
        projects={projects}
        sprints={sprints}
        tasks={work.tasks.filter((task) => !task.deletedAt)}
      />
      {sprints.length === 0 && <Empty>Nessuno sprint.</Empty>}
      {projects.map((p) => {
        const list = sprints
          .filter((s) => s.projectId === p.id)
          .sort((a, b) => (a.startDate ?? '9').localeCompare(b.startDate ?? '9'))
        if (!list.length) return null
        return (
          <section key={p.id}>
            <h2 className="mb-2 flex items-center gap-2 font-semibold text-sm">
              <span className="h-2.5 w-2.5" style={{ background: p.color }} />
              {p.name}
            </h2>
            <ul className="divide-y divide-slate-800 border border-slate-800">
              {list.map((s) => {
                const tasks = work.tasks.filter((t) => t.sprintId === s.id && !t.deletedAt)
                const done = tasks.filter((t) => t.completed).length
                const minutes = tasks.reduce((sum, t) => sum + (t.estimateMinutes ?? 0), 0)
                return (
                  <li key={s.id} className="flex items-center gap-3 px-3 py-3">
                    <span className="h-8 w-1" style={{ background: s.color }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-sm">{s.name}</p>
                      <p className="mt-0.5 text-slate-500 text-xs">
                        {s.startDate ? new Date(`${s.startDate}T00:00`).toLocaleDateString('it-IT') : '—'} →{' '}
                        {s.dueDate ? new Date(`${s.dueDate}T00:00`).toLocaleDateString('it-IT') : '—'} ·{' '}
                        {done}/{tasks.length} task
                        {minutes > 0 ? ` · ${formatHours(minutes)}` : ''}
                      </p>
                    </div>
                    <select
                      className={`${fieldFixed} w-36 shrink-0`}
                      value={s.status}
                      style={{
                        color: SPRINT_STATUS_COLOR[s.status],
                        borderColor: `${SPRINT_STATUS_COLOR[s.status]}88`,
                      }}
                      aria-label={`Stato di ${s.name}`}
                      onChange={(e) =>
                        work.saveSprint({
                          ...s,
                          status: e.target.value as SprintStatus,
                        })
                      }
                    >
                      {(Object.keys(SPRINT_STATUS_LABEL) as SprintStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {SPRINT_STATUS_LABEL[st]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={iconBtn}
                      aria-label={`Modifica ${s.name}`}
                      onClick={() => setEditing({ sprint: s, isNew: false })}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className={iconBtn}
                      aria-label={`Elimina ${s.name}`}
                      onClick={() => setDeleting(s)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      {editing && (
        <SprintEditor
          sprint={editing.sprint}
          isNew={editing.isNew}
          projects={projects}
          onClose={() => setEditing(null)}
          onSave={work.saveSprint}
        />
      )}
      {deleting && (
        <Confirm
          danger
          title="Elimina sprint"
          confirmLabel="Sposta nel cestino"
          text={`«${deleting.name}» finirà nel cestino. I suoi task restano nel progetto, senza sprint.`}
          onConfirm={() => work.removeSprint(deleting.id)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  )
}

function SprintEditor({
  sprint,
  isNew,
  projects,
  onClose,
  onSave,
}: {
  sprint: Sprint
  isNew: boolean
  projects: Project[]
  onClose: () => void
  onSave: (s: Sprint) => void
}) {
  const [draft, setDraft] = useState(sprint)
  const invalid = !draft.name.trim() || (draft.startDate && draft.dueDate && draft.dueDate < draft.startDate)
  return (
    <Modal
      title={isNew ? 'Nuovo sprint' : 'Modifica sprint'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={Boolean(invalid)}
            onClick={() => {
              onSave({ ...draft, name: draft.name.trim() })
              onClose()
            }}
          >
            Salva
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Label text="Nome">
          <input
            className={field}
            autoFocus
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </Label>
        <Label text="Progetto">
          <select
            className={field}
            value={draft.projectId}
            onChange={(e) => setDraft({ ...draft, projectId: e.target.value })}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Label>
        <div className="grid grid-cols-2 gap-3">
          <Label text="Inizio">
            <input
              type="date"
              className={field}
              value={draft.startDate ?? ''}
              onChange={(e) => setDraft({ ...draft, startDate: e.target.value || null })}
            />
          </Label>
          <Label text="Fine">
            <input
              type="date"
              className={field}
              value={draft.dueDate ?? ''}
              onChange={(e) => setDraft({ ...draft, dueDate: e.target.value || null })}
            />
          </Label>
        </div>
        {draft.startDate && draft.dueDate && draft.dueDate < draft.startDate && (
          <p className="text-red-300 text-xs">La fine non può precedere l'inizio.</p>
        )}
        <Label text="Stato">
          <select
            className={field}
            value={draft.status}
            onChange={(e) => setDraft({ ...draft, status: e.target.value as SprintStatus })}
          >
            {(Object.keys(SPRINT_STATUS_LABEL) as SprintStatus[]).map((s) => (
              <option key={s} value={s}>
                {SPRINT_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </Label>
        <Label text="Descrizione">
          <textarea
            className={`${field} resize-y`}
            rows={3}
            value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
          />
        </Label>
        <Label text="Colore">
          <ColorPicker value={draft.color} onChange={(color) => setDraft({ ...draft, color })} />
        </Label>
      </div>
    </Modal>
  )
}
