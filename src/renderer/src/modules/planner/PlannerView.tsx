import { eventsToIcs, parseIcs } from '@shared/ics'
import type { PlanWeekResult } from '@shared/ipc'
import {
  displaceCustom,
  findConflicts,
  frameEvents,
  minutesByType,
  placeEmergency,
  placeP3,
  regeneratePlan,
  vacationInterval,
  validateManual,
} from '@shared/planner/scheduleEngine'
import {
  addDays,
  atTime,
  type CalendarEvent,
  DURATION_OPTIONS,
  durationOf,
  type EventType,
  getMonday,
  isWorkingDay,
  localDateTime,
  maxProjectsOf,
  type PlannerProject,
  projectType,
  type Settings,
  TYPE_LABELS,
  weekDays,
  weekKey,
  weekLockTime,
} from '@shared/planner/scheduler'
import { type OverflowTask, openTasksOf, planTasks, remainingMinutes } from '@shared/taskSlots'
import type { Task } from '@shared/types'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import {
  Activity,
  AlertTriangle,
  CalendarDays,
  ClipboardCheck,
  Layers3,
  Plane,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react'
import { type FormEvent, useEffect, useMemo, useState } from 'react'
import { PRIORITY_LABEL } from '../../lib/labels'
import {
  notesAtom,
  plannerDataAtom,
  projectsAtom,
  settingsAtom,
  sprintsAtom,
  tasksAtom,
  viewAtom,
} from '../../store/atoms'
import { displayTitle } from '../../store/notes'
import { CustomCalendarView } from './CustomCalendarView'
import {
  AbsencesView,
  type CompletedRow,
  DurationSelect,
  EmergenciesView,
  fieldClass,
  MeetingsView,
  ProjectSelect,
  ProjectsView,
  RetrospectiveView,
  type SlotRequest,
} from './ManagementViews'
import { type PlanSlotInfo, PlanWeekModal } from './PlanWeekModal'
import { EMPTY_WEEK_DATA, type WeekPlannerData } from './plannerData'

type View = 'calendar' | 'projects' | 'absences' | 'emergencies' | 'meetings' | 'retrospective'
const tabs: { id: View; label: string; icon: typeof CalendarDays }[] = [
  { id: 'calendar', label: 'Calendario', icon: CalendarDays },
  { id: 'projects', label: 'Priorità progetti', icon: Layers3 },
  { id: 'absences', label: 'Permessi e ferie', icon: Plane },
  { id: 'emergencies', label: 'Emergenze', icon: ShieldAlert },
  { id: 'meetings', label: 'Meeting', icon: Activity },
  { id: 'retrospective', label: 'Retrospettiva', icon: ClipboardCheck },
]

const EDITABLE_TYPES: EventType[] = [
  'LEAVE',
  'VACATION',
  'MEETING',
  'EMERGENCY',
  'PROJECT_P1',
  'PROJECT_P2',
  'PROJECT_P3',
  'CUSTOM',
]

const isUserEvent = (event: CalendarEvent) => EDITABLE_TYPES.includes(event.type)

function EventEditor({
  event,
  isNew,
  projects,
  openTasks,
  autoLabel,
  settings,
  weekStart,
  readOnly,
  onClose,
  onSave,
  onDelete,
  onToggleDecline,
}: {
  event: CalendarEvent
  isNew: boolean
  projects: PlannerProject[]
  openTasks: (weekProjectId: string) => Task[]
  /** Cosa propone il piano automatico per questo slot. */
  autoLabel: (eventId: string) => string
  settings: Settings
  weekStart: Date
  readOnly: boolean
  onClose: () => void
  onSave: (event: CalendarEvent) => void
  onDelete: (event: CalendarEvent) => void
  onToggleDecline: (event: CalendarEvent) => void
}) {
  const [title, setTitle] = useState(event.title)
  const [type, setType] = useState<EventType>(event.type)
  const [projectId, setProjectId] = useState(event.projectId ?? '')
  const [taskId, setTaskId] = useState(event.taskId ?? '')
  const [meetLink, setMeetLink] = useState(event.meetLink ?? '')
  const [day, setDay] = useState(event.start.slice(0, 10))
  const [start, setStart] = useState(event.start.slice(11, 16))
  const [end, setEnd] = useState(event.end.slice(11, 16))
  const [duration, setDuration] = useState(() => {
    const value = durationOf(event)
    return DURATION_OPTIONS.includes(value) ? value : 60
  })
  const fixed = event.type === 'FIXED'
  const days = weekDays(settings, weekStart).filter((item) => !item.holiday)
  const priority =
    type === 'PROJECT_P1' ? 'P1' : type === 'PROJECT_P2' ? 'P2' : type === 'PROJECT_P3' ? 'P3' : undefined
  const options = priority ? projects.filter((project) => project.priority === priority) : []
  const selectedProject = projects.find((project) => project.id === projectId)
  const usesDuration = type === 'EMERGENCY' || type === 'PROJECT_P3'
  const endTime = usesDuration
    ? localDateTime(new Date(new Date(`${day}T${start}:00`).getTime() + duration * 60_000)).slice(11, 16)
    : end
  const canSave =
    !readOnly &&
    (type === 'VACATION' || endTime > start) &&
    (priority
      ? Boolean(options.find((item) => item.id === projectId))
      : title.trim().length > 0 || type === 'LEAVE')

  const submit = (formEvent: FormEvent) => {
    formEvent.preventDefault()
    if (!canSave) return
    const date = new Date(`${day}T00:00:00`)
    const interval =
      type === 'VACATION'
        ? vacationInterval(settings, date)
        : { start: atTime(date, start), end: atTime(date, endTime) }
    onSave({
      ...event,
      title: priority ? (selectedProject?.name ?? title) : title.trim() || TYPE_LABELS[type],
      type,
      projectId: priority || type === 'MEETING' ? selectedProject?.id : undefined,
      taskId: priority && taskId ? taskId : undefined,
      meetLink: type === 'MEETING' && /^https?:\/\//.test(meetLink.trim()) ? meetLink.trim() : undefined,
      source: 'manual',
      declined: type === 'MEETING' ? event.declined : undefined,
      start: localDateTime(interval.start),
      end: localDateTime(interval.end),
    })
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-editor-title"
        className="w-full max-w-md border border-slate-700 bg-slate-900 p-5 shadow-2xl"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 id="event-editor-title" className="font-semibold text-lg">
            {fixed
              ? 'Evento obbligatorio'
              : readOnly
                ? 'Dettaglio slot'
                : isNew
                  ? 'Nuovo slot'
                  : 'Modifica slot'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi"
            className="rounded p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>
        {fixed ? (
          <div className="space-y-4 text-sm">
            <p>
              <b>{event.title}</b>
              <br />
              <span className="text-slate-400">
                {new Date(event.start).toLocaleDateString('it-IT')} · {event.start.slice(11, 16)}–
                {event.end.slice(11, 16)}
              </span>
            </p>
            <p className="text-slate-400 text-xs">
              Gli eventi obbligatori non si cancellano. Rifiutandolo lo slot resta a calendario (barrato),
              viene escluso dal report e puoi inserire al suo posto un permesso, un giorno di ferie o un
              meeting importante.
            </p>
            {!readOnly && (
              <button
                type="button"
                onClick={() => onToggleDecline(event)}
                className="bg-amber-400 px-4 py-2 font-semibold text-slate-950 text-sm"
              >
                {event.declined ? 'Annulla rifiuto (partecipo)' : 'Rifiuta (non partecipo)'}
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <fieldset disabled={readOnly} className="space-y-4">
              <label className="block text-slate-300 text-sm">
                Tipo di slot
                <select
                  value={type}
                  onChange={(inputEvent) => {
                    setType(inputEvent.target.value as EventType)
                    setProjectId('')
                  }}
                  className={`${fieldClass} mt-1`}
                >
                  {EDITABLE_TYPES.map((item) => (
                    <option key={item} value={item}>
                      {item === 'VACATION'
                        ? 'Ferie (giornata intera)'
                        : item === 'CUSTOM'
                          ? 'Altro'
                          : item.startsWith('PROJECT')
                            ? `Progetto ${TYPE_LABELS[item]}`
                            : TYPE_LABELS[item]}
                    </option>
                  ))}
                </select>
              </label>
              {priority ? (
                <label className="block text-slate-300 text-sm">
                  Progetto
                  <select
                    value={projectId}
                    onChange={(inputEvent) => setProjectId(inputEvent.target.value)}
                    className={`${fieldClass} mt-1`}
                  >
                    <option value="">Seleziona progetto</option>
                    {options.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                  {options.length === 0 && (
                    <span className="mt-1 block text-amber-300 text-xs">
                      Nessun progetto {priority}: crealo dalla vista Progetti.
                    </span>
                  )}
                </label>
              ) : null}
              {priority && selectedProject && (
                <label className="block text-slate-300 text-sm">
                  Task su cui lavorare (facoltativo)
                  <select
                    value={taskId}
                    onChange={(inputEvent) => setTaskId(inputEvent.target.value)}
                    className={`${fieldClass} mt-1`}
                  >
                    <option value="">
                      {autoLabel(event.id)
                        ? `Automatico: ${autoLabel(event.id)}`
                        : 'Automatico (dal piano dei task)'}
                    </option>
                    {openTasks(selectedProject.id).map((task) => (
                      <option key={task.id} value={task.id}>
                        {task.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {!priority && (
                <>
                  <label className="block text-slate-300 text-sm">
                    Titolo
                    <input
                      value={title}
                      onChange={(inputEvent) => setTitle(inputEvent.target.value)}
                      className={`${fieldClass} mt-1`}
                    />
                  </label>
                  {type === 'MEETING' && (
                    <label className="block text-slate-300 text-sm">
                      Link della call (Meet, Teams, Zoom…)
                      <input
                        value={meetLink}
                        onChange={(inputEvent) => setMeetLink(inputEvent.target.value)}
                        placeholder="https://meet.google.com/…"
                        className={`${fieldClass} mt-1`}
                      />
                    </label>
                  )}
                  {type === 'MEETING' && (
                    <div className="block text-slate-300 text-sm">
                      Meeting relativo a
                      <ProjectSelect projects={projects} value={projectId} onChange={setProjectId} />
                    </div>
                  )}
                </>
              )}
              <label className="block text-slate-300 text-sm">
                Giorno
                <select
                  value={day}
                  onChange={(inputEvent) => setDay(inputEvent.target.value)}
                  className={`${fieldClass} mt-1`}
                >
                  {days.map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.name}{' '}
                      {item.date.toLocaleDateString('it-IT', {
                        day: '2-digit',
                        month: 'short',
                      })}
                    </option>
                  ))}
                </select>
              </label>
              {type !== 'VACATION' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-slate-300 text-sm">
                    Dalle
                    <input
                      type="time"
                      step={900}
                      value={start}
                      onChange={(inputEvent) => setStart(inputEvent.target.value)}
                      className={`${fieldClass} mt-1`}
                    />
                  </label>
                  {usesDuration ? (
                    <div className="block text-slate-300 text-sm">
                      Durata (max 2 h)
                      <DurationSelect value={duration} onChange={setDuration} />
                    </div>
                  ) : (
                    <label className="block text-slate-300 text-sm">
                      Alle
                      <input
                        type="time"
                        step={900}
                        value={end}
                        onChange={(inputEvent) => setEnd(inputEvent.target.value)}
                        className={`${fieldClass} mt-1`}
                      />
                    </label>
                  )}
                </div>
              )}
            </fieldset>
            <div className="flex items-center justify-between border-slate-800 border-t pt-4">
              <div className="flex gap-3">
                {!isNew && !readOnly && (
                  <button
                    type="button"
                    onClick={() => onDelete(event)}
                    className="text-red-300 text-sm hover:text-red-200"
                  >
                    Elimina
                  </button>
                )}
                {!isNew && !readOnly && event.type === 'MEETING' && (
                  <button
                    type="button"
                    onClick={() => onToggleDecline(event)}
                    className="text-amber-300 text-sm hover:text-amber-200"
                  >
                    {event.declined ? 'Partecipo' : 'Rifiuta'}
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-2 text-slate-300 text-sm hover:bg-slate-800"
                >
                  Chiudi
                </button>
                {!readOnly && (
                  <button
                    type="submit"
                    disabled={!canSave}
                    className="bg-emerald-500 px-4 py-2 font-semibold text-slate-950 text-sm disabled:opacity-40"
                  >
                    Salva
                  </button>
                )}
              </div>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}

/** Task che non entrano negli slot della settimana: i più prioritari (o in scadenza) per primi. */
function OverflowBanner({
  overflow,
  projectNameOf,
  now,
}: {
  overflow: OverflowTask[]
  projectNameOf: (id: string) => string
  now: Date
}) {
  const today = now.toISOString().slice(0, 10)
  const total = overflow.reduce((sum, item) => sum + item.missingMinutes, 0)
  const urgent = overflow.filter(
    (item) =>
      item.task.priority === 'urgent' ||
      item.task.priority === 'high' ||
      (item.task.dueDate && item.task.dueDate <= today),
  ).length
  const tone = urgent
    ? 'border-amber-400 bg-amber-950/30 text-amber-100'
    : 'border-slate-600 bg-slate-900/60 text-slate-200'
  return (
    <details className={`mb-4 border-l-2 px-4 py-3 text-sm ${tone}`}>
      <summary className="cursor-pointer select-none">
        <b>{overflow.length}</b> task non entrano negli slot di questa settimana ({shortDuration(total)} da
        recuperare)
        {urgent > 0 && <> — di cui {urgent} ad alta priorità o in scadenza</>}
      </summary>
      <ul className="mt-2 space-y-1">
        {overflow.slice(0, 12).map((item) => (
          <li key={item.task.id} className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium">{item.task.title}</span>
            <span className="text-slate-400 text-xs">
              {projectNameOf(item.projectId)} · {PRIORITY_LABEL[item.task.priority]}
              {item.task.dueDate && (
                <> · scade {new Date(`${item.task.dueDate}T00:00`).toLocaleDateString('it-IT')}</>
              )}{' '}
              · mancano {shortDuration(item.missingMinutes)}
            </span>
          </li>
        ))}
        {overflow.length > 12 && <li className="text-slate-400 text-xs">…e altri {overflow.length - 12}.</li>}
      </ul>
      <p className="mt-2 text-slate-400 text-xs">
        Per farli entrare: aumenta il budget del progetto, aggiungi slot o sposta la scadenza.
      </p>
    </details>
  )
}

const shortDuration = (minutes: number): string => {
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  return h ? (m ? `${h}h${m}` : `${h}h`) : `${m}min`
}

export function PlannerView() {
  const [plannerData, setPlannerData] = useAtom(plannerDataAtom)
  const [now, setNow] = useState(() => new Date())
  const [weekStart, setWeekStart] = useState(() => getMonday())
  const [activeView, setActiveView] = useState<View>('calendar')
  const [editing, setEditing] = useState<{
    event: CalendarEvent
    isNew: boolean
  } | null>(null)
  const [notices, setNotices] = useState<string[]>([])
  const [proposal, setProposal] = useState<{
    result: PlanWeekResult | null
    slots: PlanSlotInfo[]
    tasks: Task[]
  } | null>(null)
  const [reminderWeek, setReminderWeek] = useState<string | null>(null)
  const settings = plannerData.settings
  const appProjects = useAtomValue(projectsAtom)
  const tasks = useAtomValue(tasksAtom)
  const allNotes = useAtomValue(notesAtom)
  const setAppView = useSetAtom(viewAtom)
  /** Note adesive (non nel cestino) con scadenza, raggruppate per giorno. */
  const dueNotes = useMemo(() => {
    const map: Record<string, { id: string; title: string }[]> = {}
    for (const note of allNotes) {
      if (note.deletedAt || !note.dueDate) continue
      map[note.dueDate] = [...(map[note.dueDate] ?? []), { id: note.id, title: displayTitle(note) }]
    }
    return map
  }, [allNotes])
  const sprints = useAtomValue(sprintsAtom)
  const aiSettings = useAtomValue(settingsAtom).ai
  const currentKey = weekKey(weekStart)
  const week = plannerData.weeks[currentKey] ?? EMPTY_WEEK_DATA

  const currentMonday = getMonday(now)
  const isCurrentWeek = currentKey === weekKey(currentMonday)
  const isPastWeek = weekStart < currentMonday
  const lockTime = weekLockTime(settings, weekStart)
  // Le settimane future si pianificano; quelle passate (o chiuse) restano consultabili in sola lettura.
  const readOnly = isPastWeek || (isCurrentWeek && now >= lockTime)
  const readOnlyReason = isPastWeek
    ? 'Settimana passata: sola lettura (storico).'
    : readOnly
      ? 'Settimana chiusa: le modifiche erano consentite fino alla fine dell’ultimo giorno lavorativo.'
      : undefined

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    if (now.getDay() !== 1 || now.getHours() >= 12) return
    const key = weekKey(addDays(currentMonday, -7))
    const previous = plannerData.weeks[key]
    const hasNotes = Boolean(previous?.retrospective.nextWeek.trim() || previous?.planAlerts.length)
    if (hasNotes && plannerData.retrospectiveAlertWeek !== key) setReminderWeek(key)
  }, [now, currentMonday, plannerData.weeks, plannerData.retrospectiveAlertWeek])

  const frame = useMemo(
    () => frameEvents(weekStart, settings, week.declinedFixed),
    [weekStart, settings, week.declinedFixed],
  )
  const allEvents = useMemo(() => [...frame, ...week.events], [frame, week.events])
  const linkedOf = (weekProjectId?: string) =>
    weekProjectId
      ? (week.projects.find((item) => item.id === weekProjectId)?.linkedProjectId ?? weekProjectId)
      : undefined
  const taskPlan = useMemo(
    () =>
      planTasks(
        week.events.map((event) => ({
          ...event,
          projectId:
            week.projects.find((item) => item.id === event.projectId)?.linkedProjectId ?? event.projectId,
        })),
        tasks,
        sprints,
        {
          now,
          projectIds: week.projects.flatMap((item) => (item.linkedProjectId ? [item.linkedProjectId] : [])),
        },
      ),
    [week.events, week.projects, tasks, sprints, now],
  )
  const taskTitles = useMemo(
    () =>
      Object.fromEntries(
        [...taskPlan.bySlot].map(([eventId, parts]) => {
          const pinned = parts.some((part) => part.pinned) ? '📌 ' : ''
          const label =
            parts.length === 1
              ? (parts[0]?.task.title ?? '')
              : parts.map((part) => `${part.task.title} (${shortDuration(part.minutes)})`).join(' · ')
          return [eventId, `${pinned}${label}`]
        }),
      ),
    [taskPlan],
  )
  const projectNameOf = (id: string) => appProjects.find((item) => item.id === id)?.name ?? 'Progetto'
  const completedRows = useMemo<CompletedRow[]>(() => {
    const from = weekStart.getTime()
    const to = addDays(weekStart, 7).getTime()
    return tasks
      .filter((task) => {
        if (task.deletedAt || !task.completedAt) return false
        const at = new Date(task.completedAt).getTime()
        return at >= from && at < to
      })
      .sort((a, b) => (a.completedAt ?? '').localeCompare(b.completedAt ?? ''))
      .map((task) => ({
        id: task.id,
        title: task.title,
        project: appProjects.find((item) => item.id === task.projectId)?.name ?? 'Senza progetto',
        sprint: sprints.find((sprint) => sprint.id === task.sprintId)?.name ?? '',
        priority: PRIORITY_LABEL[task.priority],
        completedAt: task.completedAt ?? '',
        minutes: task.estimateMinutes,
      }))
  }, [tasks, sprints, weekStart, appProjects])
  const openTasksFor = (weekProjectId: string): Task[] => {
    const linked = linkedOf(weekProjectId)
    return linked ? openTasksOf(linked, tasks, sprints) : []
  }
  const conflicts = useMemo(() => findConflicts(allEvents), [allEvents])
  const conflictIds = useMemo(
    () => new Set(conflicts.flatMap((conflict) => [conflict.higher.id, conflict.lower.id])),
    [conflicts],
  )

  const notify = (messages: string[]) => {
    if (messages.length) setNotices((current) => [...current, ...messages])
  }
  const updateWeek = (update: (current: WeekPlannerData) => WeekPlannerData) =>
    setPlannerData((current) => ({
      ...current,
      weeks: {
        ...current.weeks,
        [currentKey]: update(current.weeks[currentKey] ?? EMPTY_WEEK_DATA),
      },
    }))

  /** Chiede all'AI quali task fissare sugli slot di progetto ancora da svolgere in questa settimana. */
  const proposeWeek = async () => {
    const pinnedElsewhere = new Set(week.events.flatMap((event) => (event.taskId ? [event.taskId] : [])))
    const slots = week.events
      .filter(
        (event) =>
          (event.type === 'PROJECT_P1' || event.type === 'PROJECT_P2' || event.type === 'PROJECT_P3') &&
          !event.declined &&
          !event.taskId &&
          new Date(event.end) > now,
      )
      .map((event) => ({ event, projectId: linkedOf(event.projectId) }))
      .filter((item): item is { event: CalendarEvent; projectId: string } => Boolean(item.projectId))
    const projectIds = [...new Set(slots.map((item) => item.projectId))]
    const candidates = projectIds
      .flatMap((id) => openTasksOf(id, tasks, sprints, now))
      .filter((task) => !pinnedElsewhere.has(task.id))
    if (!slots.length || !candidates.length) {
      notify(['Nessuno slot libero da fissare o nessun task aperto nei progetti di questa settimana.'])
      return
    }
    const infos: PlanSlotInfo[] = slots.map(({ event, projectId }) => ({
      id: event.id,
      label: `${event.title} (${projectNameOf(projectId)})`,
      when: new Date(event.start).toLocaleString('it-IT', {
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
    }))
    setProposal({ result: null, slots: infos, tasks: candidates })
    try {
      const result = await window.desktop.ai.planWeek({
        today: now.toISOString().slice(0, 10),
        slots: slots.map(({ event, projectId }) => ({
          id: event.id,
          label: event.title,
          start: event.start,
          end: event.end,
          minutes: Math.round((new Date(event.end).getTime() - new Date(event.start).getTime()) / 60_000),
          projectId,
          projectName: projectNameOf(projectId),
          priority: event.type.replace('PROJECT_', ''),
        })),
        tasks: candidates.map((task) => ({
          id: task.id,
          title: task.title,
          projectId: task.projectId ?? '',
          priority: task.priority,
          status: task.status,
          dueDate: task.dueDate,
          estimateMinutes: task.estimateMinutes,
          tags: task.tags,
        })),
      })
      setProposal({ result, slots: infos, tasks: candidates })
    } catch (e) {
      setProposal(null)
      notify([e instanceof Error ? e.message : 'Pianificazione AI non riuscita.'])
    }
  }

  const applyProposal = (picked: { slotId: string; taskId: string }[]) => {
    const byslot = new Map(picked.map((item) => [item.slotId, item.taskId]))
    updateWeek((current) => ({
      ...current,
      events: current.events.map((event) =>
        byslot.has(event.id) ? { ...event, taskId: byslot.get(event.id) } : event,
      ),
    }))
    setProposal(null)
  }

  /** Salva uno slot rispettando l'orario indicato dall'utente. */
  const saveEvent = (event: CalendarEvent): boolean => {
    if (readOnly) return false
    const normalized =
      event.type === 'VACATION'
        ? (() => {
            const interval = vacationInterval(settings, new Date(event.start))
            return {
              ...event,
              start: localDateTime(interval.start),
              end: localDateTime(interval.end),
            }
          })()
        : event
    const error = validateManual(normalized, allEvents, settings)
    if (error) {
      window.alert(error)
      return false
    }
    const others = week.events.filter((item) => item.id !== normalized.id)
    const result = displaceCustom(normalized, [...others, normalized], frame, settings, weekStart, now)
    updateWeek((current) => ({ ...current, events: result.events }))
    const newConflicts = findConflicts([...frame, ...result.events]).filter(
      (conflict) => conflict.higher.id === normalized.id || conflict.lower.id === normalized.id,
    )
    notify([
      ...result.messages,
      ...(newConflicts.length
        ? [
            `"${normalized.title}" è in conflitto con ${newConflicts.length} slot: risolvi dal pannello conflitti.`,
          ]
        : []),
    ])
    setEditing(null)
    return true
  }

  /** Eventi dei tipi indicati di questa settimana e di quelle future, anche se non è la settimana mostrata. */
  const upcomingOf = (types: EventType[]) =>
    Object.entries(plannerData.weeks)
      .filter(([key]) => key >= weekKey(currentMonday))
      .flatMap(([key, data]) =>
        data.events
          .filter((event) => types.includes(event.type))
          .map((event) => ({
            weekKey: key,
            event,
            editable:
              key > weekKey(currentMonday) ||
              (key === weekKey(currentMonday) && now < weekLockTime(settings, currentMonday)),
          })),
      )
      .sort((a, b) => a.event.start.localeCompare(b.event.start))
  const upcomingAbsences = upcomingOf(['LEAVE', 'VACATION'])
  const upcomingMeetings = upcomingOf(['MEETING'])
  const upcomingEmergencies = upcomingOf(['EMERGENCY'])

  const openWeekOf = (isoDate: string) => {
    setWeekStart(getMonday(new Date(`${isoDate}T00:00`)))
    setActiveView('calendar')
  }

  /** Progetti della settimana che contiene la data indicata. */
  const projectsForDate = (isoDate: string): PlannerProject[] => {
    const day = new Date(`${isoDate}T00:00`)
    if (Number.isNaN(day.getTime())) return []
    return (plannerData.weeks[weekKey(getMonday(day))] ?? EMPTY_WEEK_DATA).projects
  }

  /** Inserisce un meeting in una data futura, con ripetizione settimanale facoltativa. */
  const scheduleMeeting = (
    title: string,
    projectId: string | undefined,
    from: string,
    start: string,
    end: string,
    repeatWeeks: number,
  ): boolean => {
    const first = new Date(`${from}T00:00`)
    if (Number.isNaN(first.getTime())) {
      notify(['Data non valida.'])
      return false
    }
    if (end <= start) {
      notify(["L'ora di fine deve essere successiva a quella di inizio."])
      return false
    }
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const sourceProject = projectsForDate(from).find((item) => item.id === projectId)
    const weeks = { ...plannerData.weeks }
    const messages: string[] = []
    let added = 0
    for (let index = 0; index <= repeatWeeks; index += 1) {
      const day = addDays(first, index * 7)
      const label = day.toLocaleDateString('it-IT', { weekday: 'short', day: '2-digit', month: '2-digit' })
      if (day < todayStart) {
        messages.push(`${label}: giorno già passato.`)
        continue
      }
      if (!isWorkingDay(settings, day)) {
        messages.push(`${label}: giorno non lavorativo o festivo, saltato.`)
        continue
      }
      const monday = getMonday(day)
      const key = weekKey(monday)
      if (monday <= currentMonday && now >= weekLockTime(settings, currentMonday)) {
        messages.push(`${label}: la settimana è chiusa.`)
        continue
      }
      const data = weeks[key] ?? EMPTY_WEEK_DATA
      // Il progetto è per-settimana: nelle settimane successive lo si ritrova per id o per nome e priorità.
      const linked = sourceProject
        ? (data.projects.find((item) => item.id === sourceProject.id) ??
          data.projects.find(
            (item) => item.name === sourceProject.name && item.priority === sourceProject.priority,
          ))
        : undefined
      if (sourceProject && !linked)
        messages.push(
          `${label}: il progetto "${sourceProject.name}" non è in questa settimana, meeting generico.`,
        )
      const event: CalendarEvent = {
        id: `meeting-${crypto.randomUUID()}`,
        title,
        type: 'MEETING',
        source: 'manual',
        projectId: linked?.id,
        start: localDateTime(atTime(day, start)),
        end: localDateTime(atTime(day, end)),
      }
      const weekFrame = frameEvents(monday, settings, data.declinedFixed)
      const error = validateManual(event, [...weekFrame, ...data.events], settings)
      if (error) {
        messages.push(`${label}: ${error}`)
        continue
      }
      const result = displaceCustom(event, [...data.events, event], weekFrame, settings, monday, now)
      weeks[key] = { ...data, events: result.events }
      messages.push(...result.messages)
      added += 1
    }
    if (!added) {
      notify(messages.length ? messages : ['Nessun meeting inserito.'])
      return false
    }
    setPlannerData((current) => ({ ...current, weeks: { ...current.weeks, ...weeks } }))
    notify([`Meeting inserito in ${added} ${added === 1 ? 'giorno' : 'giorni'}.`, ...messages])
    return true
  }

  /** Inserisce un'emergenza in una data precisa, anche di una settimana futura. */
  const scheduleEmergency = (title: string, duration: number, date: string): boolean => {
    const day = new Date(`${date}T00:00`)
    if (Number.isNaN(day.getTime())) {
      notify(['Data non valida.'])
      return false
    }
    const monday = getMonday(day)
    const key = weekKey(monday)
    if (monday <= currentMonday && now >= weekLockTime(settings, currentMonday)) {
      notify(['La settimana è chiusa.'])
      return false
    }
    const data = plannerData.weeks[key] ?? EMPTY_WEEK_DATA
    const weekFrame = frameEvents(monday, settings, data.declinedFixed)
    const result = placeEmergency(
      title,
      duration,
      [...weekFrame, ...data.events],
      settings,
      monday,
      now,
      date,
    )
    if (!result.placed) {
      notify(result.messages)
      return false
    }
    const events = result.events.filter(
      (event) => !event.display && !weekFrame.some((item) => item.id === event.id),
    )
    setPlannerData((current) => ({
      ...current,
      weeks: { ...current.weeks, [key]: { ...(current.weeks[key] ?? data), events } },
    }))
    notify([
      `Emergenza "${title}" inserita ${day.toLocaleDateString('it-IT', { weekday: 'long', day: '2-digit', month: '2-digit' })} ${result.placed.start.slice(11, 16)}–${result.placed.end.slice(11, 16)}.`,
      ...result.messages,
    ])
    return true
  }

  /** Inserisce ferie o permessi in anticipo, in una data o in un intervallo, in qualsiasi settimana futura. */
  const scheduleAbsence = (
    type: 'LEAVE' | 'VACATION',
    title: string,
    from: string,
    to: string,
    start: string,
    end: string,
  ): boolean => {
    const first = new Date(`${from}T00:00`)
    const last = new Date(`${to || from}T00:00`)
    if (Number.isNaN(first.getTime()) || Number.isNaN(last.getTime()) || last < first) {
      notify(['Intervallo di date non valido.'])
      return false
    }
    if ((last.getTime() - first.getTime()) / 86_400_000 > 366) {
      notify(['Intervallo troppo lungo (massimo un anno).'])
      return false
    }
    if (type === 'LEAVE' && end <= start) {
      notify(["L'ora di fine deve essere successiva a quella di inizio."])
      return false
    }
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const weeks = { ...plannerData.weeks }
    const messages: string[] = []
    let added = 0
    let past = 0
    let nonWorking = 0
    for (let day = new Date(first); day <= last; day = addDays(day, 1)) {
      const label = day.toLocaleDateString('it-IT', { weekday: 'short', day: '2-digit', month: '2-digit' })
      if (day < todayStart) {
        past += 1
        continue
      }
      if (!isWorkingDay(settings, day)) {
        nonWorking += 1
        continue
      }
      const monday = getMonday(day)
      const key = weekKey(monday)
      if (monday <= currentMonday && now >= weekLockTime(settings, currentMonday)) {
        messages.push(`${label}: la settimana è chiusa.`)
        continue
      }
      const data = weeks[key] ?? EMPTY_WEEK_DATA
      const interval =
        type === 'VACATION'
          ? vacationInterval(settings, day)
          : { start: atTime(day, start), end: atTime(day, end) }
      const event: CalendarEvent = {
        id: `${type.toLowerCase()}-${crypto.randomUUID()}`,
        title,
        type,
        source: 'manual',
        start: localDateTime(interval.start),
        end: localDateTime(interval.end),
      }
      const weekFrame = frameEvents(monday, settings, data.declinedFixed)
      const error = validateManual(event, [...weekFrame, ...data.events], settings)
      if (error) {
        messages.push(`${label}: ${error}`)
        continue
      }
      const result = displaceCustom(event, [...data.events, event], weekFrame, settings, monday, now)
      weeks[key] = { ...data, events: result.events }
      messages.push(...result.messages)
      added += 1
    }
    if (past) messages.push(`${past} giorni già passati saltati.`)
    if (nonWorking) messages.push(`${nonWorking} giorni non lavorativi o festivi saltati.`)
    if (!added) {
      notify(messages.length ? messages : ['Nessun giorno inserito.'])
      return false
    }
    setPlannerData((current) => ({ ...current, weeks: { ...current.weeks, ...weeks } }))
    notify([
      `${type === 'VACATION' ? 'Ferie' : 'Permesso'} inserit${type === 'VACATION' ? 'e' : 'o'} in ${added} ${added === 1 ? 'giorno' : 'giorni'}.`,
      ...messages,
    ])
    return true
  }

  const deleteUpcoming = (key: string, id: string) =>
    setPlannerData((current) => {
      const data = current.weeks[key]
      if (!data) return current
      return {
        ...current,
        weeks: { ...current.weeks, [key]: { ...data, events: data.events.filter((item) => item.id !== id) } },
      }
    })

  const deleteEvent = (event: CalendarEvent) => {
    if (readOnly || !isUserEvent(event)) return
    updateWeek((current) => ({
      ...current,
      events: current.events.filter((item) => item.id !== event.id),
    }))
    setEditing(null)
  }

  const toggleDecline = (event: CalendarEvent) => {
    if (readOnly) return
    if (event.type === 'FIXED')
      updateWeek((current) => ({
        ...current,
        declinedFixed: current.declinedFixed.includes(event.id)
          ? current.declinedFixed.filter((id) => id !== event.id)
          : [...current.declinedFixed, event.id],
      }))
    else
      updateWeek((current) => ({
        ...current,
        events: current.events.map((item) =>
          item.id === event.id ? { ...item, declined: !item.declined } : item,
        ),
      }))
    setEditing(null)
  }

  const _slotEvent = (
    type: EventType,
    title: string,
    slot: SlotRequest,
    projectId?: string,
  ): CalendarEvent => {
    const date = addDays(weekStart, slot.day)
    const interval =
      type === 'VACATION'
        ? vacationInterval(settings, date)
        : { start: atTime(date, slot.start), end: atTime(date, slot.end) }
    return {
      id: `${type.toLowerCase()}-${crypto.randomUUID()}`,
      title,
      type,
      source: 'manual',
      projectId,
      start: localDateTime(interval.start),
      end: localDateTime(interval.end),
    }
  }

  /** Un progetto ha una sola priorità: non può stare in P1 e in P2/P3 (né cambiare livello). */
  const projectPriorityError = (project: PlannerProject, others: PlannerProject[]): string | undefined => {
    const clash = others.find(
      (item) =>
        item.id !== project.id &&
        item.priority !== project.priority &&
        ((project.linkedProjectId && item.linkedProjectId === project.linkedProjectId) ||
          item.name.trim().toLowerCase() === project.name.trim().toLowerCase()),
    )
    if (clash)
      return `"${clash.name}" è già in ${clash.priority} questa settimana: un progetto non può essere anche in ${project.priority}.`
    return undefined
  }

  const saveProject = (project: PlannerProject) => {
    if (readOnly) return
    const existing = week.projects.find((item) => item.id === project.id)
    const priorityError = projectPriorityError(project, week.projects)
    if (priorityError) {
      notify([priorityError])
      return
    }
    if (!existing) {
      const limit = maxProjectsOf(settings, project.priority)
      if (week.projects.filter((item) => item.priority === project.priority).length >= limit) {
        notify([
          `Limite raggiunto: al massimo ${limit} progetti ${project.priority} a settimana (modificabile in Impostazioni → Calendario).`,
        ])
        return
      }
    }
    let newSlot: CalendarEvent | undefined
    if (!existing && project.priority === 'P3') {
      newSlot = placeP3(project, allEvents, settings, weekStart, now)
      if (newSlot && project.linkedTaskId) newSlot = { ...newSlot, taskId: project.linkedTaskId }
      if (!newSlot)
        notify([`Nessuno spazio libero per lo slot P3 "${project.name}": rimane fuori dal calendario.`])
    }
    updateWeek((current) => ({
      ...current,
      projects: existing
        ? current.projects.map((item) => (item.id === project.id ? project : item))
        : [...current.projects, project],
      events: [
        ...current.events.map((event) =>
          event.projectId === project.id && event.type === projectType(project.priority)
            ? { ...event, title: project.name }
            : event,
        ),
        ...(newSlot ? [newSlot] : []),
      ],
    }))
    if (!existing && project.priority !== 'P3')
      notify([`Progetto ${project.priority} salvato: usa «Rigenera piano» per distribuire gli slot.`])
  }

  const removeProject = (project: PlannerProject) => {
    if (readOnly) return
    const isLastOfPriority = week.projects.filter((item) => item.priority === project.priority).length <= 1
    const dependents = week.projects.filter(
      (item) =>
        (project.priority === 'P1' && item.priority !== 'P1') ||
        (project.priority === 'P2' && item.priority === 'P3'),
    )
    if (
      isLastOfPriority &&
      dependents.length &&
      !window.confirm(
        'Eliminando questo progetto i progetti di priorità inferiore restano attivi. Continuare?',
      )
    )
      return
    updateWeek((current) => ({
      ...current,
      projects: current.projects.filter((item) => item.id !== project.id),
      events: current.events
        .filter(
          (event) =>
            !(event.projectId === project.id && event.type !== 'MEETING' && new Date(event.end) > now),
        )
        .map((event) =>
          event.projectId === project.id && event.type === 'MEETING'
            ? { ...event, projectId: undefined }
            : event,
        ),
    }))
  }

  const regenerate = () => {
    if (readOnly) return
    const result = regeneratePlan(week, frame, settings, weekStart, now)
    updateWeek((current) => ({
      ...current,
      events: result.events,
      planAlerts: result.alerts,
    }))
    notify(result.alerts.length ? result.alerts : ['Piano rigenerato: tutti gli slot sono stati inseriti.'])
  }

  const exportIcs = async () => {
    const exportable = allEvents.filter(
      (event) => !event.display && !['BREAK', 'SETUP', 'HOLIDAY'].includes(event.type),
    )
    const ok = await window.desktop.files.saveText(
      `settimana-${currentKey}.ics`,
      eventsToIcs(exportable),
      'Calendario iCalendar',
      'ics',
    )
    if (ok) notify([`Esportati ${exportable.length} slot in .ics.`])
  }

  const importIcs = async () => {
    if (readOnly) return
    const file = await window.desktop.files.openText('Calendario iCalendar', ['ics'])
    if (!file) return
    const end = addDays(weekStart, 7)
    let current = [...allEvents]
    const added: CalendarEvent[] = []
    let skipped = 0
    for (const item of parseIcs(file.content)) {
      const startDate = new Date(item.start)
      if (startDate < weekStart || startDate >= end || item.end <= item.start) {
        skipped++
        continue
      }
      const candidate: CalendarEvent = {
        id: `meeting-${crypto.randomUUID()}`,
        title: item.title,
        type: 'MEETING',
        source: 'manual',
        start: item.start,
        end: item.end,
        meetLink: item.meetLink,
      }
      if (validateManual(candidate, current, settings)) {
        skipped++
        continue
      }
      added.push(candidate)
      current = [...current, candidate]
    }
    if (added.length) updateWeek((state) => ({ ...state, events: [...state.events, ...added] }))
    notify([
      `Importati ${added.length} meeting da ${file.name}${skipped ? ` (${skipped} ignorati: fuori settimana, fuori orario o sovrapposti a slot prioritari)` : ''}.`,
    ])
  }

  const aiRetrospective = async (): Promise<string> =>
    window.desktop.ai.retrospective({
      weekLabel,
      events: allEvents
        .filter((event) => !event.display && !['BREAK', 'SETUP', 'HOLIDAY'].includes(event.type))
        .map((event) => ({
          title: event.title,
          type: TYPE_LABELS[event.type],
          start: event.start,
          end: event.end,
          declined: Boolean(event.declined),
        })),
      alerts: week.planAlerts,
      notes: week.retrospective.nextWeek,
    })

  const openNew = (start: Date) => {
    const end = new Date(start.getTime() + 30 * 60_000)
    setEditing({
      isNew: true,
      event: {
        id: `custom-${crypto.randomUUID()}`,
        title: '',
        type: 'CUSTOM',
        source: 'manual',
        start: localDateTime(start),
        end: localDateTime(end),
      },
    })
  }
  const openEvent = (event: CalendarEvent) => setEditing({ event, isNew: false })

  const totals = minutesByType(allEvents)
  const occupied = Object.entries(totals)
    .filter(([type]) => type !== 'HOLIDAY')
    .reduce((sum, [, value]) => sum + value, 0)
  const weeklyMinutes = settings.weeklyHours * 60
  const lastDay = weekDays(settings, weekStart).at(-1)
  const reportFrom = lastDay ? atTime(lastDay.date, '09:00') : lockTime
  const showReport = now >= reportFrom
  const reminder = reminderWeek ? plannerData.weeks[reminderWeek] : undefined
  const weekLabel = `${new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' }).format(weekStart)} – ${new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }).format(addDays(weekStart, lastDay?.index ?? 4))}`
  const userEvents = week.events

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto bg-[#080d12] text-slate-100">
      <header className="border-slate-800 border-b bg-[#0c1319]">
        <nav aria-label="Sezioni" className="mx-auto flex max-w-[1600px] gap-1 overflow-x-auto px-4 sm:px-6">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              key={id}
              onClick={() => setActiveView(id)}
              className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm ${activeView === id ? 'border-emerald-400 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
              aria-current={activeView === id ? 'page' : undefined}
            >
              <Icon size={16} />
              {label}
              {id === 'calendar' && conflicts.length > 0 && (
                <span className="bg-red-500/30 px-1.5 text-red-200 text-xs">{conflicts.length}</span>
              )}
            </button>
          ))}
        </nav>
      </header>
      <section aria-label="Riepilogo carico settimanale" className="border-slate-800 border-b bg-[#0b1218]">
        <div className="mx-auto grid max-w-[1600px] grid-cols-2 divide-x divide-slate-800 sm:grid-cols-5 2xl:grid-cols-10">
          <Metric label="Totale" value={hours(weeklyMinutes)} tone="text-white" />
          <Metric label="Occupate" value={hours(occupied)} tone="text-cyan-300" />
          <Metric label="Libere" value={hours(Math.max(0, weeklyMinutes - occupied))} tone="text-slate-300" />
          <Metric
            label="Permessi/Ferie"
            value={hours((totals.LEAVE ?? 0) + (totals.VACATION ?? 0))}
            tone="text-fuchsia-300"
          />
          <Metric
            label="Meeting"
            value={hours((totals.MEETING ?? 0) + (totals.FIXED ?? 0))}
            tone="text-blue-300"
          />
          <Metric label="Emergenze" value={hours(totals.EMERGENCY ?? 0)} tone="text-rose-300" />
          <Metric label="P1" value={hours(totals.PROJECT_P1 ?? 0)} tone="text-rose-300" />
          <Metric label="P2" value={hours(totals.PROJECT_P2 ?? 0)} tone="text-amber-300" />
          <Metric label="P3" value={hours(totals.PROJECT_P3 ?? 0)} tone="text-emerald-300" />
          <Metric
            label="Conflitti"
            value={String(conflicts.length)}
            tone={conflicts.length ? 'text-red-400' : 'text-slate-300'}
          />
        </div>
      </section>
      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col px-4 py-5 sm:px-6">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-semibold text-emerald-300 text-xs uppercase">
              {isCurrentWeek
                ? 'Settimana corrente'
                : weekStart > currentMonday
                  ? 'Settimana successiva'
                  : 'Settimana precedente'}
            </p>
            <h2 className="mt-1 font-semibold text-xl">{weekLabel}</h2>
          </div>
          {activeView === 'calendar' && (
            <button
              type="button"
              title="Distribuisce solo gli slot P1, P2, P3 e Altro. Permessi, ferie, meeting ed emergenze non vengono toccati."
              disabled={readOnly}
              onClick={() => {
                if (
                  window.confirm(
                    'Ridistribuire gli slot automatici P1/P2/P3 e ricollocare gli slot "Altro" in conflitto?',
                  )
                )
                  regenerate()
              }}
              className="flex items-center gap-2 border border-slate-700 px-3 py-2 text-slate-200 text-sm hover:border-emerald-400 disabled:opacity-40"
            >
              <RefreshCw size={15} /> Rigenera piano
            </button>
          )}
          {(activeView === 'calendar' || activeView === 'meetings') && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void exportIcs()}
                className="border border-slate-700 px-3 py-2 text-slate-200 text-sm hover:border-emerald-400"
                title="Esporta gli slot della settimana in .ics (Google Calendar, Outlook)"
              >
                Esporta .ics
              </button>
              <button
                type="button"
                disabled={readOnly}
                onClick={() => void importIcs()}
                className="border border-slate-700 px-3 py-2 text-slate-200 text-sm hover:border-emerald-400 disabled:opacity-40"
                title="Importa meeting da un file .ics (solo della settimana corrente)"
              >
                Importa .ics
              </button>
            </div>
          )}
        </div>
        {notices.length > 0 && (
          <div
            role="status"
            className="mb-4 border-sky-400 border-l-2 bg-sky-950/30 px-4 py-3 text-sky-100 text-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <ul className="list-disc space-y-0.5 pl-4">
                {notices.map((notice, index) => (
                  <li key={index}>{notice}</li>
                ))}
              </ul>
              <button
                type="button"
                aria-label="Chiudi avvisi"
                onClick={() => setNotices([])}
                className="text-sky-300"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}
        {conflicts.length > 0 && (activeView === 'calendar' || activeView === 'absences') && (
          <section role="alert" className="mb-4 border-red-500 border-l-2 bg-red-950/30 px-4 py-3 text-sm">
            <h3 className="mb-2 flex items-center gap-2 font-semibold text-red-200">
              <AlertTriangle size={16} /> {conflicts.length} conflitti da risolvere
            </h3>
            <p className="mb-2 text-red-100/70 text-xs">
              Nessuno slot viene modificato automaticamente: modifica, elimina o rifiuta uno dei due slot.
            </p>
            <ul className="divide-y divide-red-900/50">
              {conflicts.map((conflict) => (
                <li key={conflict.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
                  {[conflict.higher, conflict.lower].map((event, index) => (
                    <span key={event.id} className="flex items-center gap-2">
                      {index === 1 && <span className="text-red-300">↔</span>}
                      <span>
                        <b>{TYPE_LABELS[event.type]}</b> {event.title}{' '}
                        <span className="text-slate-400 text-xs">
                          {new Date(event.start).toLocaleDateString('it-IT', {
                            weekday: 'short',
                          })}{' '}
                          {event.start.slice(11, 16)}–{event.end.slice(11, 16)}
                        </span>
                      </span>
                      {!readOnly && isUserEvent(event) && (
                        <>
                          <button
                            type="button"
                            className="text-sky-300 text-xs underline"
                            onClick={() => openEvent(event)}
                          >
                            Modifica
                          </button>
                          <button
                            type="button"
                            className="text-red-300 text-xs underline"
                            onClick={() => deleteEvent(event)}
                          >
                            Elimina
                          </button>
                        </>
                      )}
                      {!readOnly && (event.type === 'FIXED' || event.type === 'MEETING') && (
                        <button
                          type="button"
                          className="text-amber-300 text-xs underline"
                          onClick={() => toggleDecline(event)}
                        >
                          Rifiuta
                        </button>
                      )}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </section>
        )}
        {activeView === 'calendar' && !readOnly && (
          <div className="mb-3 flex justify-end">
            <button
              type="button"
              disabled={!aiSettings.hasKey}
              title={aiSettings.hasKey ? undefined : 'Inserisci la chiave API Anthropic nelle Impostazioni'}
              className="inline-flex items-center gap-2 border border-emerald-400/50 px-3 py-1.5 text-emerald-300 text-sm hover:bg-emerald-400/10 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
              onClick={() => void proposeWeek()}
            >
              <Sparkles size={14} /> Proponi la settimana con AI
            </button>
          </div>
        )}
        {proposal && (
          <PlanWeekModal
            result={proposal.result}
            slots={proposal.slots}
            tasks={proposal.tasks}
            onApply={applyProposal}
            onClose={() => setProposal(null)}
          />
        )}
        {activeView === 'calendar' && !isPastWeek && taskPlan.overflow.length > 0 && (
          <OverflowBanner overflow={taskPlan.overflow} projectNameOf={projectNameOf} now={now} />
        )}
        {activeView === 'calendar' && (
          <CustomCalendarView
            weekStart={weekStart}
            settings={settings}
            events={allEvents}
            now={now}
            readOnly={readOnly}
            readOnlyReason={readOnlyReason}
            canGoPrevious
            canGoNext
            conflictIds={conflictIds}
            onWeekChange={(date) => setWeekStart(getMonday(date))}
            onSelect={openNew}
            onEventClick={openEvent}
            onEventMove={saveEvent}
            taskTitles={isPastWeek ? {} : taskTitles}
            dueNotes={dueNotes}
            onOpenNotes={() => setAppView('notes')}
          />
        )}
        {activeView === 'projects' && (
          <ProjectsView
            linkable={appProjects.filter((item) => !item.deletedAt && item.status === 'active')}
            looseTasks={tasks.filter((task) => !task.deletedAt && !task.completed && !task.projectId)}
            remainingByProject={Object.fromEntries(
              appProjects.map((item) => [item.id, remainingMinutes(item.id, tasks, sprints)]),
            )}
            projects={week.projects}
            events={userEvents}
            settings={settings}
            readOnly={readOnly}
            onSaveProject={saveProject}
            onRemoveProject={removeProject}
          />
        )}
        {activeView === 'absences' && (
          <AbsencesView
            absences={upcomingAbsences}
            onSchedule={scheduleAbsence}
            onDelete={deleteUpcoming}
            onOpenWeek={(isoDate) => {
              setWeekStart(getMonday(new Date(`${isoDate}T00:00`)))
              setActiveView('calendar')
            }}
          />
        )}
        {activeView === 'emergencies' && (
          <EmergenciesView
            upcoming={upcomingEmergencies}
            onSchedule={scheduleEmergency}
            onDelete={deleteUpcoming}
            onOpenWeek={openWeekOf}
          />
        )}
        {activeView === 'meetings' && (
          <MeetingsView
            fixedEvents={allEvents.filter((event) => event.type === 'FIXED')}
            upcoming={upcomingMeetings}
            projectsForDate={projectsForDate}
            onSchedule={scheduleMeeting}
            onDelete={deleteUpcoming}
            onOpenWeek={openWeekOf}
          />
        )}
        {activeView === 'retrospective' && (
          <RetrospectiveView
            value={week.retrospective}
            onChange={(retrospective) => updateWeek((current) => ({ ...current, retrospective }))}
            events={allEvents}
            planAlerts={week.planAlerts}
            showReport={showReport}
            onAiSummary={aiRetrospective}
            aiEnabled={aiSettings.hasKey}
            readOnly={!isCurrentWeek && weekStart > currentMonday}
            now={now}
            completed={completedRows}
            weekLabel={weekLabel}
          />
        )}
      </main>
      {editing && (
        <EventEditor
          key={editing.event.id}
          event={editing.event}
          isNew={editing.isNew}
          projects={week.projects}
          openTasks={openTasksFor}
          autoLabel={(id) => (taskTitles[id]?.startsWith('📌') ? '' : (taskTitles[id] ?? ''))}
          settings={settings}
          weekStart={weekStart}
          readOnly={readOnly}
          onClose={() => setEditing(null)}
          onSave={saveEvent}
          onDelete={deleteEvent}
          onToggleDecline={toggleDecline}
        />
      )}
      {reminder && reminderWeek && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="monday-reminder-title"
            className="w-full max-w-xl border border-emerald-400/50 bg-slate-900 p-6 shadow-2xl"
          >
            <p className="font-semibold text-emerald-300 text-xs uppercase">Promemoria del lunedì</p>
            <h2 id="monday-reminder-title" className="mt-1 mb-4 font-semibold text-xl">
              Note della retrospettiva
            </h2>
            {reminder.retrospective.nextWeek && (
              <p className="whitespace-pre-wrap border-slate-800 border-t py-3 text-sm">
                {reminder.retrospective.nextWeek}
              </p>
            )}
            {reminder.planAlerts.length > 0 && (
              <ul className="list-disc border-slate-800 border-t py-3 pl-4 text-amber-200 text-sm">
                {reminder.planAlerts.map((alert) => (
                  <li key={alert}>{alert}</li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => {
                setPlannerData((current) => ({
                  ...current,
                  retrospectiveAlertWeek: reminderWeek,
                }))
                setReminderWeek(null)
              }}
              className="mt-5 bg-emerald-400 px-4 py-2 font-semibold text-slate-950 text-sm"
            >
              Ho letto le note
            </button>
          </section>
        </div>
      )}
    </div>
  )
}

function Metric({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="min-w-0 px-4 py-3 sm:px-5">
      <p className="truncate font-semibold text-[11px] text-slate-500 uppercase">{label}</p>
      <p className={`mt-1 font-bold text-lg tabular-nums ${tone}`}>{value}</p>
    </div>
  )
}

function hours(minutes: number): string {
  return `${(minutes / 60).toFixed(1)} h`
}
