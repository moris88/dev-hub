import {
  type CalendarEvent,
  DAY_NAMES,
  DURATION_OPTIONS,
  dayIndex,
  type FixedBlock,
  maxProjectsOf,
  type PlannerProject,
  type ProjectPriority,
  type Settings,
  TYPE_LABELS,
  WEEKLY_MAX,
} from '@shared/planner/scheduler'
import type { Project as AppProject, Task } from '@shared/types'
import { Check, Copy, FileDown, Pencil, Plus, Trash2 } from 'lucide-react'
import { type FormEvent, type ReactNode, useRef, useState } from 'react'
import type { Retrospective } from './plannerData'

export const fieldClass =
  'w-full border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-emerald-400 disabled:opacity-40'
export const primaryButtonClass =
  'inline-flex items-center justify-center gap-2 bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-40'
export const secondaryButtonClass =
  'inline-flex items-center gap-2 border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:border-slate-500 hover:text-white disabled:opacity-40'

const newId = () => crypto.randomUUID()

export interface SlotRequest {
  day: number
  start: string
  end: string
}

const eventMinutes = (event: CalendarEvent) =>
  Math.max(0, Math.round((new Date(event.end).getTime() - new Date(event.start).getTime()) / 60_000))

/** Es. 90 → "1h30", 120 → "2h", 45 → "45min". */
function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? (m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`) : `${m}min`
}

function slotLabel(event: CalendarEvent) {
  return `${DAY_NAMES[dayIndex(new Date(event.start))]} ${event.start.slice(8, 10)}/${event.start.slice(5, 7)} · ${event.start.slice(11, 16)}–${event.end.slice(11, 16)}`
}

function ViewHeader({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-slate-800 border-b pb-4">
      <div>
        <h3 className="font-semibold text-lg">{title}</h3>
        <p className="mt-1 text-slate-400 text-sm">{text}</p>
      </div>
      {children}
    </div>
  )
}

function _EventRow({
  event,
  label,
  readOnly,
  onEdit,
  onDelete,
}: {
  event: CalendarEvent
  label?: string
  readOnly: boolean
  onEdit: (event: CalendarEvent) => void
  onDelete: (event: CalendarEvent) => void
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className={`truncate font-medium text-sm ${event.declined ? 'line-through opacity-50' : ''}`}>
          {event.title}
          {label && <span className="ml-2 text-slate-500 text-xs">{label}</span>}
        </p>
        <p className="mt-1 text-slate-500 text-xs">
          {event.type === 'VACATION'
            ? `${slotLabel(event).split(' · ')[0]} · intera giornata`
            : slotLabel(event)}
        </p>
      </div>
      {!readOnly && (
        <div className="flex gap-1">
          <button
            type="button"
            title="Modifica"
            aria-label={`Modifica ${event.title}`}
            onClick={() => onEdit(event)}
            className="rounded p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            title="Elimina"
            aria-label={`Elimina ${event.title}`}
            onClick={() => onDelete(event)}
            className="rounded p-2 text-slate-500 hover:bg-red-950/40 hover:text-red-300"
          >
            <Trash2 size={15} />
          </button>
        </div>
      )}
    </div>
  )
}

function SlotFields({
  days,
  value,
  onChange,
  disabled,
  withTimes = true,
}: {
  days: number[]
  value: SlotRequest
  onChange: (value: SlotRequest) => void
  disabled?: boolean
  withTimes?: boolean
}) {
  return (
    <>
      <select
        className={fieldClass}
        value={value.day}
        disabled={disabled}
        onChange={(event) => onChange({ ...value, day: Number(event.target.value) })}
        aria-label="Giorno"
      >
        {days.map((day) => (
          <option key={day} value={day}>
            {DAY_NAMES[day]}
          </option>
        ))}
      </select>
      {withTimes && (
        <>
          <input
            className={fieldClass}
            type="time"
            step="900"
            value={value.start}
            disabled={disabled}
            onChange={(event) => onChange({ ...value, start: event.target.value })}
            aria-label="Dalle"
          />
          <input
            className={fieldClass}
            type="time"
            step="900"
            value={value.end}
            disabled={disabled}
            onChange={(event) => onChange({ ...value, end: event.target.value })}
            aria-label="Alle"
          />
        </>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ Progetti */

const PRIORITY_STYLE: Record<ProjectPriority, { title: string; border: string }> = {
  P1: { title: 'text-rose-300', border: 'border-rose-400' },
  P2: { title: 'text-amber-300', border: 'border-amber-400' },
  P3: { title: 'text-emerald-300', border: 'border-emerald-400' },
}

/** Ore settimanali di un progetto P1/P2 già inserito: si salva uscendo dal campo. */
function BudgetField({
  project,
  max,
  disabled,
  onSave,
}: {
  project: PlannerProject
  max: number
  disabled: boolean
  onSave: (project: PlannerProject) => void
}) {
  const [hours, setHours] = useState(String((project.budgetMinutes ?? 60) / 60))
  const commit = () => {
    const minutes = Math.min(max, Math.max(15, Math.round(Number(hours) * 60)))
    if (Number.isNaN(minutes)) return
    setHours(String(minutes / 60))
    if (minutes !== project.budgetMinutes) onSave({ ...project, budgetMinutes: minutes })
  }
  return (
    <label className="flex items-center gap-2 text-slate-400 text-xs">
      Ore a settimana
      <input
        className={`${fieldClass} max-w-24`}
        type="number"
        min={0.25}
        max={max / 60}
        step="0.25"
        value={hours}
        disabled={disabled}
        aria-label={`Ore settimanali ${project.name}`}
        onChange={(event) => setHours(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            commit()
          }
        }}
      />
    </label>
  )
}

export function ProjectsView({
  linkable,
  looseTasks,
  remainingByProject,
  projects,
  events,
  settings,
  readOnly,
  onSaveProject,
  onRemoveProject,
}: {
  /** Progetti attivi dell'app che si possono assegnare a una priorità. */
  linkable: AppProject[]
  /** Task aperti senza progetto, inseribili in P3 come voce singola. */
  looseTasks: Task[]
  /** Minuti ancora da fare sui task aperti, per progetto dell'app. */
  remainingByProject: Record<string, number>
  projects: PlannerProject[]
  events: CalendarEvent[]
  settings: Settings
  readOnly: boolean
  onSaveProject: (project: PlannerProject) => void
  onRemoveProject: (project: PlannerProject) => void
}) {
  const lists: Record<ProjectPriority, PlannerProject[]> = {
    P1: projects.filter((project) => project.priority === 'P1'),
    P2: projects.filter((project) => project.priority === 'P2'),
    P3: projects.filter((project) => project.priority === 'P3'),
  }
  const [picked, setPicked] = useState<Record<ProjectPriority, string>>({ P1: '', P2: '', P3: '' })
  const [hours, setHours] = useState<Record<ProjectPriority, string>>({ P1: '', P2: '', P3: '' })
  const [p3Duration, setP3Duration] = useState(60)
  const [pickedTask, setPickedTask] = useState('')

  const add = (priority: ProjectPriority) => {
    const app = linkable.find((item) => item.id === picked[priority])
    if (!app) return
    const entry: PlannerProject = {
      id: newId(),
      linkedProjectId: app.id,
      name: app.name,
      description: app.description,
      priority,
    }
    if (priority === 'P3') entry.durationMinutes = p3Duration
    else {
      const max = WEEKLY_MAX[priority]
      const typed = Number(hours[priority])
      const fallback = Math.ceil((remainingByProject[app.id] ?? 0) / 15) * 15
      const minutes = typed > 0 ? Math.round(typed * 60) : fallback || settings.minBudgets[priority]
      entry.budgetMinutes = Math.min(max, Math.max(15, minutes))
    }
    onSaveProject(entry)
    setPicked({ ...picked, [priority]: '' })
    setHours({ ...hours, [priority]: '' })
  }

  const addTask = () => {
    const task = looseTasks.find((item) => item.id === pickedTask)
    if (!task) return
    const estimate = task.estimateMinutes ? Math.ceil(task.estimateMinutes / 15) * 15 : p3Duration
    onSaveProject({
      id: newId(),
      linkedTaskId: task.id,
      name: task.title,
      description: '',
      priority: 'P3',
      durationMinutes: Math.min(120, Math.max(15, estimate)),
    })
    setPickedTask('')
  }

  const section = (priority: ProjectPriority) => {
    const list = lists[priority]
    const limit = maxProjectsOf(settings, priority)
    const full = list.length >= limit
    const blocked =
      (priority === 'P2' && lists.P1.length === 0) || (priority === 'P3' && lists.P2.length === 0)
    const reason = blocked
      ? priority === 'P2'
        ? 'Inserisci prima almeno un progetto P1.'
        : 'Inserisci prima i progetti P1 e P2.'
      : undefined
    const max = priority === 'P3' ? 0 : WEEKLY_MAX[priority]
    const used = list.reduce((sum, item) => sum + (item.budgetMinutes ?? 0), 0)
    const taken = new Set(projects.map((project) => project.linkedProjectId))
    const takenTasks = new Set(projects.map((project) => project.linkedTaskId))
    const taskOptions = looseTasks.filter((task) => !takenTasks.has(task.id))
    const options = linkable.filter((item) => !taken.has(item.id))
    const disabled = readOnly || blocked || full
    return (
      <section
        key={priority}
        className={`space-y-3 border-l-2 bg-[#0c1319] p-4 ${PRIORITY_STYLE[priority].border}`}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className={`font-semibold ${PRIORITY_STYLE[priority].title}`}>
            Priorità {priority} · {list.length}/{limit}
          </h4>
          {priority !== 'P3' && (
            <span className="text-slate-500 text-xs">
              Budget {priority} condiviso: {settings.minBudgets[priority] / 60}-{max / 60} h/settimana in
              totale · assegnato {(used / 60).toFixed(1)} h
            </span>
          )}
        </div>
        {reason && <p className="text-amber-300 text-xs">{reason}</p>}
        {list.length > limit && (
          <p role="alert" className="border-red-500 border-l-2 bg-red-950/30 px-3 py-2 text-red-200 text-xs">
            Ci sono {list.length} progetti {priority} ma il limite è {limit}: rimuovine {list.length - limit}{' '}
            oppure aumenta il limite in Impostazioni → Calendario.
          </p>
        )}
        <div className="divide-y divide-slate-800 border-slate-800 border-y">
          {list.length === 0 && <p className="py-4 text-slate-500 text-sm">Nessun progetto {priority}.</p>}
          {list.map((project) => {
            const slots =
              priority === 'P3'
                ? events.filter((event) => event.projectId === project.id && event.type === 'PROJECT_P3')
                : []
            const remaining = project.linkedProjectId
              ? remainingByProject[project.linkedProjectId]
              : undefined
            return (
              <div key={project.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-sm">{project.name}</p>
                  <p className="mt-0.5 text-slate-500 text-xs">
                    {priority === 'P3'
                      ? `${project.durationMinutes ?? 60} min · ${slots.length ? slots.map(slotLabel).join(' · ') : 'Non ancora a calendario'}`
                      : remaining !== undefined
                        ? `Task aperti: ${(remaining / 60).toFixed(1)} h residue`
                        : project.linkedTaskId
                          ? 'Task senza progetto'
                          : 'Voce libera'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {priority !== 'P3' && (
                    <BudgetField project={project} max={max} disabled={readOnly} onSave={onSaveProject} />
                  )}
                  {!readOnly && (
                    <button
                      type="button"
                      aria-label={`Elimina ${project.name}`}
                      onClick={() => onRemoveProject(project)}
                      className="rounded p-2 text-slate-500 hover:bg-red-950/40 hover:text-red-300"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        {full ? (
          <p className="border-amber-400 border-l-2 bg-amber-950/20 px-3 py-2 text-amber-200 text-xs">
            Limite raggiunto: al massimo {limit} progetti {priority} a settimana. Puoi cambiarlo in
            Impostazioni → Calendario.
          </p>
        ) : (
          <div className="grid items-end gap-2 sm:grid-cols-[1fr_130px_auto]">
            <select
              className={fieldClass}
              value={picked[priority]}
              disabled={disabled}
              onChange={(event) => setPicked({ ...picked, [priority]: event.target.value })}
              aria-label={`Progetto ${priority}`}
            >
              <option value="">
                {options.length
                  ? `Scegli un progetto ${priority}…`
                  : `Nessun progetto ${priority} disponibile`}
              </option>
              {options.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            {priority === 'P3' ? (
              <DurationSelect value={p3Duration} onChange={setP3Duration} disabled={disabled} />
            ) : (
              <input
                className={fieldClass}
                type="number"
                min={0.25}
                max={max / 60}
                step="0.25"
                value={hours[priority]}
                disabled={disabled}
                placeholder="Ore/sett."
                aria-label={`Ore settimanali ${priority}`}
                onChange={(event) => setHours({ ...hours, [priority]: event.target.value })}
              />
            )}
            <button
              type="button"
              className={secondaryButtonClass}
              disabled={disabled || !picked[priority]}
              onClick={() => add(priority)}
            >
              <Plus size={16} /> Aggiungi {priority}
            </button>
            {priority === 'P3' && (
              <>
                <select
                  className={fieldClass}
                  value={pickedTask}
                  disabled={disabled}
                  onChange={(event) => setPickedTask(event.target.value)}
                  aria-label="Task senza progetto"
                >
                  <option value="">
                    {taskOptions.length
                      ? 'Oppure scegli un task senza progetto…'
                      : 'Nessun task senza progetto'}
                  </option>
                  {taskOptions.map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.title}
                    </option>
                  ))}
                </select>
                <span className="self-center text-slate-500 text-xs">durata da stima o scelta</span>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={disabled || !pickedTask}
                  onClick={addTask}
                >
                  <Plus size={16} /> Aggiungi task
                </button>
              </>
            )}
          </div>
        )}
      </section>
    )
  }

  return (
    <div className="max-w-4xl space-y-6">
      <ViewHeader
        title="Priorità progetti"
        text="Scegli quali progetti dell'app vanno in P1, P2 e P3 questa settimana (un progetto ha una sola priorità a settimana; ogni settimana si riparte da zero e le priorità vanno riassegnate) e, per P1 e P2, il budget di ore settimanali, condiviso tra i progetti della stessa priorità. Gli slot P1/P2 vengono distribuiti con «Rigenera piano»; i meeting si gestiscono dalla scheda Meeting."
      />
      {section('P1')}
      {section('P2')}
      {section('P3')}
    </div>
  )
}

export function DurationSelect({
  value,
  onChange,
  disabled,
}: {
  value: number
  onChange: (value: number) => void
  disabled?: boolean
}) {
  return (
    <select
      className={fieldClass}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(Number(event.target.value))}
      aria-label="Durata"
    >
      {DURATION_OPTIONS.map((minutes) => (
        <option key={minutes} value={minutes}>
          {minutes} min
        </option>
      ))}
    </select>
  )
}

/* ---------------------------------------------------------------- Emergenze */

export interface UpcomingEvent {
  weekKey: string
  event: CalendarEvent
  editable: boolean
}

function dayLabelOf(iso: string) {
  return new Date(`${iso.slice(0, 10)}T00:00`).toLocaleDateString('it-IT', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
}

function UpcomingList({
  items,
  empty,
  describe,
  onDelete,
  onOpenWeek,
}: {
  items: UpcomingEvent[]
  empty: string
  describe: (event: CalendarEvent) => string
  onDelete: (weekKey: string, id: string) => void
  onOpenWeek: (isoDate: string) => void
}) {
  return (
    <div className="divide-y divide-slate-800 border-slate-800 border-y">
      {items.length === 0 && <p className="py-6 text-slate-500 text-sm">{empty}</p>}
      {items.map(({ weekKey: key, event, editable }) => (
        <div key={event.id} className="flex items-center justify-between gap-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-medium text-sm">{event.title}</p>
            <p className="mt-1 text-slate-500 text-xs">
              <span className="capitalize">{dayLabelOf(event.start)}</span> · {describe(event)}
            </p>
          </div>
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={() => onOpenWeek(event.start.slice(0, 10))}
              title="Apri la settimana nel calendario"
            >
              Apri nel calendario
            </button>
            {editable && (
              <button
                type="button"
                title="Elimina"
                aria-label={`Elimina ${event.title}`}
                onClick={() => onDelete(key, event.id)}
                className="rounded p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

export function EmergenciesView({
  upcoming,
  onSchedule,
  onDelete,
  onOpenWeek,
}: {
  /** Emergenze da questa settimana in poi, di tutte le settimane. */
  upcoming: UpcomingEvent[]
  /** Inserisce l'emergenza nella data scelta (anche in una settimana futura). */
  onSchedule: (title: string, duration: number, date: string) => boolean
  onDelete: (weekKey: string, id: string) => void
  onOpenWeek: (isoDate: string) => void
}) {
  const today = new Date().toISOString().slice(0, 10)
  const [title, setTitle] = useState('')
  const [duration, setDuration] = useState(60)
  const [date, setDate] = useState(today)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim() || !date) return
    if (onSchedule(title.trim(), duration, date)) setTitle('')
  }
  return (
    <div className="max-w-4xl space-y-6">
      <ViewHeader
        title="Emergenze"
        text="Una sola emergenza al giorno (max 2 h). Puoi programmarla anche per una settimana futura: viene inserita nel primo slot libero di quel giorno, spostando gli slot di priorità inferiore."
      />
      <form
        onSubmit={submit}
        className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_150px_150px_auto]"
      >
        <label className="block font-medium text-slate-400 text-xs">
          Descrizione
          <input
            className={`${fieldClass} mt-1.5`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Descrizione breve"
            aria-label="Descrizione emergenza"
          />
        </label>
        <label className="block font-medium text-slate-400 text-xs">
          Giorno
          <input
            className={`${fieldClass} mt-1.5`}
            type="date"
            min={today}
            value={date}
            onChange={(event) => setDate(event.target.value)}
            aria-label="Giorno emergenza"
          />
        </label>
        <div>
          <span className="block font-medium text-slate-400 text-xs">Durata</span>
          <div className="mt-1.5">
            <DurationSelect value={duration} onChange={setDuration} />
          </div>
        </div>
        <button className={primaryButtonClass} type="submit" disabled={!title.trim() || !date}>
          <Plus size={16} /> Registra
        </button>
      </form>
      <div>
        <h4 className="mb-2 font-semibold text-sm">Programmate</h4>
        <UpcomingList
          items={upcoming}
          empty="Nessuna emergenza registrata."
          describe={(event) => `${event.start.slice(11, 16)}–${event.end.slice(11, 16)}`}
          onDelete={onDelete}
          onOpenWeek={onOpenWeek}
        />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------ Permessi/Ferie */

export function AbsencesView({
  absences,
  onSchedule,
  onDelete,
  onOpenWeek,
}: {
  /** Ferie e permessi da questa settimana in poi, di tutte le settimane. */
  absences: { weekKey: string; event: CalendarEvent; editable: boolean }[]
  /** Inserisce in una data o in un intervallo (anche settimane future). Restituisce true se ha inserito qualcosa. */
  onSchedule: (
    type: 'LEAVE' | 'VACATION',
    title: string,
    from: string,
    to: string,
    start: string,
    end: string,
  ) => boolean
  onDelete: (weekKey: string, id: string) => void
  onOpenWeek: (isoDate: string) => void
}) {
  const today = new Date().toISOString().slice(0, 10)
  const [type, setType] = useState<'LEAVE' | 'VACATION'>('VACATION')
  const [title, setTitle] = useState('')
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState('')
  const [start, setStart] = useState('09:15')
  const [end, setEnd] = useState('11:00')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!from) return
    if (
      onSchedule(type, title.trim() || TYPE_LABELS[type], from, type === 'VACATION' ? to : '', start, end)
    ) {
      setTitle('')
      setTo('')
    }
  }
  const dayLabel = (iso: string) =>
    new Date(`${iso.slice(0, 10)}T00:00`).toLocaleDateString('it-IT', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    })
  return (
    <div className="max-w-4xl space-y-6">
      <ViewHeader
        title="Permessi e ferie"
        text="Inseriscili anche con largo anticipo: scegli la data (o il periodo per le ferie) e finiscono nella settimana giusta. Hanno priorità massima: se si sovrappongono a slot già presenti comparirà il pannello dei conflitti."
      />
      <form onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[150px_1fr_auto]">
        <label className="block font-medium text-slate-400 text-xs">
          Tipo
          <select
            className={`${fieldClass} mt-1.5`}
            value={type}
            onChange={(event) => setType(event.target.value as 'LEAVE' | 'VACATION')}
          >
            <option value="VACATION">Ferie (giornate intere)</option>
            <option value="LEAVE">Permesso (orario)</option>
          </select>
        </label>
        <label className="block font-medium text-slate-400 text-xs">
          Motivo (facoltativo)
          <input
            className={`${fieldClass} mt-1.5`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={type === 'VACATION' ? 'Es. Vacanze di Natale' : 'Es. Visita medica'}
          />
        </label>
        <button
          className={`${primaryButtonClass} sm:col-span-2 lg:col-span-1`}
          type="submit"
          disabled={!from}
        >
          <Plus size={16} /> Aggiungi
        </button>
        <label className="block font-medium text-slate-400 text-xs">
          {type === 'VACATION' ? 'Dal' : 'Giorno'}
          <input
            className={`${fieldClass} mt-1.5`}
            type="date"
            min={today}
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        {type === 'VACATION' ? (
          <label className="block font-medium text-slate-400 text-xs">
            Al (facoltativo, per più giorni)
            <input
              className={`${fieldClass} mt-1.5`}
              type="date"
              min={from || today}
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <label className="block font-medium text-slate-400 text-xs">
              Dalle
              <input
                className={`${fieldClass} mt-1.5`}
                type="time"
                step="900"
                value={start}
                onChange={(event) => setStart(event.target.value)}
              />
            </label>
            <label className="block font-medium text-slate-400 text-xs">
              Alle
              <input
                className={`${fieldClass} mt-1.5`}
                type="time"
                step="900"
                value={end}
                onChange={(event) => setEnd(event.target.value)}
              />
            </label>
          </div>
        )}
      </form>
      <div>
        <h4 className="mb-2 font-semibold text-sm">Programmate</h4>
        <div className="divide-y divide-slate-800 border-slate-800 border-y">
          {absences.length === 0 && (
            <p className="py-6 text-slate-500 text-sm">Nessun permesso o giorno di ferie programmato.</p>
          )}
          {absences.map(({ weekKey: key, event, editable }) => (
            <div key={event.id} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-sm">
                  {event.title}
                  <span className="ml-2 text-slate-500 text-xs">{TYPE_LABELS[event.type]}</span>
                </p>
                <p className="mt-1 text-slate-500 text-xs capitalize">
                  {dayLabel(event.start)}
                  {event.type === 'LEAVE'
                    ? ` · ${event.start.slice(11, 16)}–${event.end.slice(11, 16)}`
                    : ' · intera giornata'}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  className={secondaryButtonClass}
                  onClick={() => onOpenWeek(event.start.slice(0, 10))}
                  title="Apri la settimana nel calendario"
                >
                  Apri nel calendario
                </button>
                {editable && (
                  <button
                    type="button"
                    title="Elimina"
                    aria-label={`Elimina ${event.title}`}
                    onClick={() => onDelete(key, event.id)}
                    className="rounded p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Meeting */

export function MeetingsView({
  fixedEvents,
  upcoming,
  projectsForDate,
  onSchedule,
  onDelete,
  onOpenWeek,
}: {
  /** Eventi obbligatori/bloccati della settimana mostrata (sola lettura). */
  fixedEvents: CalendarEvent[]
  /** Meeting da questa settimana in poi, di tutte le settimane. */
  upcoming: UpcomingEvent[]
  /** Progetti della settimana che contiene la data indicata (AAAA-MM-GG). */
  projectsForDate: (isoDate: string) => PlannerProject[]
  /** Inserisce il meeting nella data scelta; `repeatWeeks` = settimane successive in cui ripeterlo. */
  onSchedule: (
    title: string,
    projectId: string | undefined,
    date: string,
    start: string,
    end: string,
    repeatWeeks: number,
  ) => boolean
  onDelete: (weekKey: string, id: string) => void
  onOpenWeek: (isoDate: string) => void
}) {
  const today = new Date().toISOString().slice(0, 10)
  const [title, setTitle] = useState('')
  const [projectId, setProjectId] = useState('')
  const [date, setDate] = useState(today)
  const [start, setStart] = useState('11:00')
  const [end, setEnd] = useState('12:00')
  const [repeat, setRepeat] = useState(0)
  const projects = date ? projectsForDate(date) : []
  const effectiveProject = projects.some((project) => project.id === projectId) ? projectId : ''
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const project = projects.find((item) => item.id === effectiveProject)
    const name = title.trim() || (project ? `Meeting ${project.name}` : '')
    if (!name || !date || end <= start) return
    if (onSchedule(name, project?.id, date, start, end, repeat)) setTitle('')
  }
  return (
    <div className="max-w-4xl space-y-6">
      <ViewHeader
        title="Meeting"
        text="Programmali anche con largo anticipo, scegliendo la data (e, se serve, la ripetizione settimanale). Hanno priorità su emergenze e progetti e non vengono mai spostati automaticamente."
      />
      <form onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block font-medium text-slate-400 text-xs sm:col-span-2">
          Titolo
          <input
            className={`${fieldClass} mt-1.5`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Titolo meeting"
            aria-label="Titolo meeting"
          />
        </label>
        <label className="block font-medium text-slate-400 text-xs sm:col-span-2">
          Progetto
          <div className="mt-1.5">
            <ProjectSelect projects={projects} value={effectiveProject} onChange={setProjectId} />
          </div>
        </label>
        <label className="block font-medium text-slate-400 text-xs">
          Giorno
          <input
            className={`${fieldClass} mt-1.5`}
            type="date"
            min={today}
            value={date}
            onChange={(event) => setDate(event.target.value)}
            aria-label="Giorno meeting"
          />
        </label>
        <label className="block font-medium text-slate-400 text-xs">
          Dalle
          <input
            className={`${fieldClass} mt-1.5`}
            type="time"
            step="900"
            value={start}
            onChange={(event) => setStart(event.target.value)}
          />
        </label>
        <label className="block font-medium text-slate-400 text-xs">
          Alle
          <input
            className={`${fieldClass} mt-1.5`}
            type="time"
            step="900"
            value={end}
            onChange={(event) => setEnd(event.target.value)}
          />
        </label>
        <label className="block font-medium text-slate-400 text-xs">
          Ripeti ogni settimana per
          <select
            className={`${fieldClass} mt-1.5`}
            value={repeat}
            onChange={(event) => setRepeat(Number(event.target.value))}
            aria-label="Ripetizioni settimanali"
          >
            <option value={0}>Nessuna ripetizione</option>
            {[1, 2, 3, 4, 8, 12, 26, 52].map((weeks) => (
              <option key={weeks} value={weeks}>
                {weeks} {weeks === 1 ? 'settimana' : 'settimane'} in più
              </option>
            ))}
          </select>
        </label>
        <button
          className={`${primaryButtonClass} sm:col-span-2 lg:col-span-4`}
          type="submit"
          disabled={!date}
        >
          <Plus size={16} /> Aggiungi
        </button>
      </form>
      <div>
        <h4 className="mb-2 font-semibold text-sm">Programmati</h4>
        <UpcomingList
          items={upcoming}
          empty="Nessun meeting programmato."
          describe={(event) => `${event.start.slice(11, 16)}–${event.end.slice(11, 16)}`}
          onDelete={onDelete}
          onOpenWeek={onOpenWeek}
        />
      </div>
      <section>
        <h4 className="mb-2 font-semibold text-slate-300 text-sm">
          Eventi obbligatori/bloccati (da Impostazioni → Calendario)
        </h4>
        <div className="divide-y divide-slate-800 border-slate-800 border-y">
          {fixedEvents.map((event) => (
            <div key={event.id} className="flex justify-between py-2 text-sm">
              <span className={event.declined ? 'line-through opacity-50' : ''}>{event.title}</span>
              <span className="font-mono text-slate-400 text-xs">{slotLabel(event)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

export function ProjectSelect({
  projects,
  value,
  onChange,
  disabled,
}: {
  projects: PlannerProject[]
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  return (
    <select
      className={fieldClass}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      aria-label="Progetto del meeting"
    >
      <option value="">Generico (nessun progetto)</option>
      {(['P1', 'P2', 'P3'] as ProjectPriority[]).flatMap((priority) =>
        projects
          .filter((project) => project.priority === priority)
          .map((project) => (
            <option key={project.id} value={project.id}>
              {priority} · {project.name}
            </option>
          )),
      )}
    </select>
  )
}

/* -------------------------------------------------------------- Impostazioni */

export function CalendarSettings({
  settings,
  onChange,
}: {
  settings: Settings
  onChange: (settings: Settings) => void
}) {
  const [draft, setDraft] = useState(settings)
  const [holiday, setHoliday] = useState('')
  const [block, setBlock] = useState<Omit<FixedBlock, 'id'>>({
    day: 0,
    start: '09:15',
    end: '10:00',
    title: '',
  })
  const update = (patch: Partial<Settings>) => setDraft((current) => ({ ...current, ...patch }))
  const toggleDay = (day: number) =>
    update({
      workDays: draft.workDays.includes(day)
        ? draft.workDays.filter((item) => item !== day)
        : [...draft.workDays, day].sort((a, b) => a - b),
    })
  const fixedMinutes = draft.fixedBlocks.reduce((total, item) => {
    const [sh, sm] = item.start.split(':').map(Number)
    const [eh, em] = item.end.split(':').map(Number)
    return total + eh * 60 + em - sh * 60 - sm
  }, 0)
  const label = 'block font-medium text-slate-400 text-xs'
  return (
    <div className="max-w-4xl space-y-6">
      <ViewHeader title="Calendario" text="Orari lavorativi, festivi, eventi obbligatori e budget minimi.">
        <button type="button" className={primaryButtonClass} onClick={() => onChange(draft)}>
          <Check size={16} /> Salva impostazioni
        </button>
      </ViewHeader>
      <section className="grid gap-4 sm:grid-cols-3">
        <label className={label}>
          Inizio giornata
          <input
            className={`${fieldClass} mt-1.5`}
            type="time"
            step="900"
            value={draft.workStart}
            onChange={(event) => update({ workStart: event.target.value })}
          />
        </label>
        <label className={label}>
          Fine giornata
          <input
            className={`${fieldClass} mt-1.5`}
            type="time"
            step="900"
            value={draft.workEnd}
            onChange={(event) => update({ workEnd: event.target.value })}
          />
        </label>
        <label className={label}>
          Preparazione postazione (min, bloccati a inizio giornata)
          <input
            className={`${fieldClass} mt-1.5`}
            type="number"
            min={0}
            step={15}
            value={draft.setupMinutes}
            onChange={(event) => update({ setupMinutes: Math.max(0, Number(event.target.value)) })}
          />
        </label>
        <label className={label}>
          Pausa pranzo dalle
          <input
            className={`${fieldClass} mt-1.5`}
            type="time"
            step="900"
            value={draft.lunchStart}
            onChange={(event) => update({ lunchStart: event.target.value })}
          />
        </label>
        <label className={label}>
          Pausa pranzo alle
          <input
            className={`${fieldClass} mt-1.5`}
            type="time"
            step="900"
            value={draft.lunchEnd}
            onChange={(event) => update({ lunchEnd: event.target.value })}
          />
        </label>
        <label className={label}>
          Ore totali settimanali
          <input
            className={`${fieldClass} mt-1.5`}
            type="number"
            min={1}
            step={0.5}
            value={draft.weeklyHours}
            onChange={(event) => update({ weeklyHours: Number(event.target.value) })}
          />
        </label>
        {(['P1', 'P2', 'P3'] as const).map((priority) => (
          <label key={priority} className={label}>
            Max progetti {priority} / settimana
            <input
              className={`${fieldClass} mt-1.5`}
              type="number"
              min={1}
              max={20}
              step={1}
              value={maxProjectsOf(draft, priority)}
              onChange={(event) =>
                update({
                  maxProjects: {
                    ...draft.maxProjects,
                    [priority]: Math.min(20, Math.max(1, Math.round(Number(event.target.value)) || 1)),
                  },
                })
              }
            />
          </label>
        ))}
        <label className={label}>
          Minimo ore P1 / settimana (totale)
          <input
            className={`${fieldClass} mt-1.5`}
            type="number"
            min={0}
            max={20}
            step={0.5}
            value={draft.minBudgets.P1 / 60}
            onChange={(event) =>
              update({
                minBudgets: {
                  ...draft.minBudgets,
                  P1: Math.round(Number(event.target.value) * 60),
                },
              })
            }
          />
        </label>
        <label className={label}>
          Minimo ore P2 / settimana (totale)
          <input
            className={`${fieldClass} mt-1.5`}
            type="number"
            min={0}
            max={10}
            step={0.5}
            value={draft.minBudgets.P2 / 60}
            onChange={(event) =>
              update({
                minBudgets: {
                  ...draft.minBudgets,
                  P2: Math.round(Number(event.target.value) * 60),
                },
              })
            }
          />
        </label>
      </section>
      <section>
        <h4 className="mb-2 font-semibold text-sm">Giorni lavorativi (la domenica è sempre festivo)</h4>
        <div className="grid gap-2 sm:grid-cols-3">
          {DAY_NAMES.map((name, day) => (
            <div key={name} className="flex items-center gap-2 border border-slate-800 px-3 py-2 text-sm">
              <label className="flex flex-1 items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.workDays.includes(day)}
                  onChange={() => toggleDay(day)}
                />
                {name}
              </label>
              <input
                className="w-24 border border-slate-700 bg-slate-950 px-1 py-1 text-xs"
                type="time"
                step="900"
                title="Fine giornata ridotta (facoltativa)"
                aria-label={`Fine ridotta ${name}`}
                value={draft.shortDays[String(day)] ?? ''}
                onChange={(event) => {
                  const shortDays = { ...draft.shortDays }
                  if (event.target.value) shortDays[String(day)] = event.target.value
                  else delete shortDays[String(day)]
                  update({ shortDays })
                }}
              />
            </div>
          ))}
        </div>
        <p className="mt-1 text-slate-500 text-xs">
          L'orario a destra indica un'uscita anticipata per quel giorno.
        </p>
      </section>
      <section>
        <h4 className="mb-2 font-semibold text-sm">Festivi dell'anno</h4>
        <div className="flex gap-2">
          <input
            className={`${fieldClass} max-w-52`}
            type="date"
            value={holiday}
            onChange={(event) => setHoliday(event.target.value)}
          />
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={!holiday}
            onClick={() => {
              update({
                holidays: [...new Set([...draft.holidays, holiday])].sort(),
              })
              setHoliday('')
            }}
          >
            <Plus size={14} /> Aggiungi
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {draft.holidays.map((item) => (
            <button
              key={item}
              type="button"
              title="Rimuovi"
              onClick={() =>
                update({
                  holidays: draft.holidays.filter((value) => value !== item),
                })
              }
              className="border border-slate-700 px-2 py-1 text-xs hover:border-red-400"
            >
              {new Date(`${item}T00:00`).toLocaleDateString('it-IT')} ✕
            </button>
          ))}
        </div>
      </section>
      <section>
        <h4 className="mb-2 font-semibold text-sm">
          Eventi obbligatori/bloccati · {(fixedMinutes / 60).toFixed(2)} h settimanali
        </h4>
        <div className="grid gap-2 sm:grid-cols-[1fr_130px_100px_100px_auto]">
          <input
            className={fieldClass}
            placeholder="Titolo"
            value={block.title}
            onChange={(event) => setBlock({ ...block, title: event.target.value })}
          />
          <SlotFields
            days={draft.workDays}
            value={block}
            onChange={(value) => setBlock({ ...block, ...value })}
          />
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={!block.title.trim() || block.end <= block.start}
            onClick={() => {
              update({
                fixedBlocks: [...draft.fixedBlocks, { ...block, title: block.title.trim(), id: newId() }],
              })
              setBlock({ ...block, title: '' })
            }}
          >
            <Plus size={14} />
          </button>
        </div>
        <div className="mt-2 divide-y divide-slate-800 border-slate-800 border-y">
          {[...draft.fixedBlocks]
            .sort((a, b) => a.day - b.day || a.start.localeCompare(b.start))
            .map((item) => (
              <div key={item.id} className="flex items-center justify-between py-2 text-sm">
                <span>
                  {item.title}
                  <span className="ml-2 font-mono text-slate-500 text-xs">
                    {DAY_NAMES[item.day]} · {item.start}–{item.end}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={`Elimina ${item.title}`}
                  onClick={() =>
                    update({
                      fixedBlocks: draft.fixedBlocks.filter((value) => value.id !== item.id),
                    })
                  }
                  className="rounded p-1 text-slate-500 hover:text-red-300"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
        </div>
      </section>
    </div>
  )
}

/* ------------------------------------------------------------ Retrospettiva */

const REPORT_TYPES = [
  'VACATION',
  'LEAVE',
  'FIXED',
  'MEETING',
  'EMERGENCY',
  'PROJECT_P1',
  'PROJECT_P2',
  'PROJECT_P3',
  'CUSTOM',
]

/** Task completato nella settimana, già pronto per il report PDF. */
export interface CompletedRow {
  id: string
  title: string
  project: string
  sprint: string
  priority: string
  completedAt: string
  minutes: number | null
}

export function RetrospectiveView({
  value,
  onChange,
  events,
  planAlerts,
  showReport,
  readOnly,
  now,
  onAiSummary,
  aiEnabled = true,
  completed,
  weekLabel,
}: {
  value: Retrospective
  onChange: (value: Retrospective) => void
  events: CalendarEvent[]
  planAlerts: string[]
  showReport: boolean
  readOnly: boolean
  now: Date
  onAiSummary?: () => Promise<string>
  /** false se manca la chiave API Anthropic: il pulsante AI resta visibile ma disabilitato. */
  aiEnabled?: boolean
  /** Task completati nella settimana mostrata. */
  completed: CompletedRow[]
  weekLabel: string
}) {
  const [copied, setCopied] = useState(false)
  const printRef = useRef<HTMLDivElement>(null)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfError, setPdfError] = useState('')
  const exportPdf = async () => {
    if (!printRef.current) return
    setPdfBusy(true)
    setPdfError('')
    try {
      const { default: html2pdf } = await import('html2pdf.js')
      await html2pdf()
        .set({
          filename: `task-completati-${weekLabel.replace(/[^\d]+/g, '-').replace(/^-|-$/g, '')}.pdf`,
          margin: [10, 10, 10, 10],
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { backgroundColor: '#ffffff', scale: 2, windowWidth: 794 },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        })
        .from(printRef.current)
        .save()
    } catch (error) {
      setPdfError(error instanceof Error ? error.message : 'Esportazione PDF non riuscita.')
    } finally {
      setPdfBusy(false)
    }
  }
  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState('')
  const generate = async () => {
    if (!onAiSummary) return
    setAiBusy(true)
    setAiError('')
    try {
      const text = await onAiSummary()
      onChange({
        ...value,
        nextWeek: [value.nextWeek.trim(), text].filter(Boolean).join('\n\n'),
      })
    } catch (error) {
      setAiError(error instanceof Error ? error.message : 'Errore AI.')
    } finally {
      setAiBusy(false)
    }
  }
  const slots = events
    .filter((event) => REPORT_TYPES.includes(event.type))
    .sort((left, right) => left.start.localeCompare(right.start))
  const reported = slots.filter((event) => !event.declined)
  const reportLine = (event: CalendarEvent) =>
    `${event.title} | ${new Date(event.start).toLocaleDateString('it-IT')} | ${event.type === 'VACATION' ? 'giornata intera' : `${event.start.slice(11, 16)}-${event.end.slice(11, 16)}`} | ${TYPE_LABELS[event.type]} | ${formatDuration(eventMinutes(event))}`
  const totalMinutes = reported.reduce((sum, event) => sum + eventMinutes(event), 0)
  const copyReport = async () => {
    await navigator.clipboard.writeText(
      [
        'NOME | DATA | ORARIO | TIPOLOGIA | ORE',
        ...reported.map(reportLine),
        `TOTALE | | | | ${formatDuration(totalMinutes)}`,
      ].join('\n'),
    )
    setCopied(true)
  }

  return (
    <div className="max-w-4xl space-y-5">
      <ViewHeader
        title="Retrospettiva settimanale"
        text="La nota viene richiamata il lunedì mattina della settimana successiva."
      />
      <label className="block font-medium text-slate-300 text-sm">
        Nota per la prossima settimana
        <textarea
          className={`${fieldClass} mt-1.5 resize-y`}
          rows={5}
          value={value.nextWeek}
          disabled={readOnly}
          onChange={(event) => onChange({ ...value, nextWeek: event.target.value })}
          placeholder="Priorità e promemoria per lunedì"
        />
      </label>
      {onAiSummary && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void generate()}
            disabled={readOnly || aiBusy || !aiEnabled}
            title={aiEnabled ? undefined : 'Inserisci la chiave API Anthropic nelle Impostazioni'}
            className={secondaryButtonClass}
          >
            {aiBusy ? 'Scrivo la retrospettiva…' : 'Riassumi la settimana con AI'}
          </button>
          {aiError && <span className="text-red-300 text-xs">{aiError}</span>}
        </div>
      )}
      <section
        aria-label="Task completati"
        className="flex flex-wrap items-center gap-3 border-slate-800 border-y py-3"
      >
        <div className="min-w-0 flex-1 text-sm">
          <b>{completed.length}</b> task completati questa settimana
          {completed.length > 0 && (
            <span className="text-slate-400">
              {' '}
              · {formatDuration(completed.reduce((sum, row) => sum + (row.minutes ?? 0), 0))} stimate
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => void exportPdf()}
          disabled={pdfBusy || completed.length === 0}
          className={secondaryButtonClass}
          title={completed.length === 0 ? 'Nessun task completato in questa settimana' : undefined}
        >
          <FileDown size={15} />
          {pdfBusy ? 'Creo il PDF…' : 'PDF task completati'}
        </button>
        {pdfError && <span className="text-red-300 text-xs">{pdfError}</span>}
      </section>
      {planAlerts.length > 0 && (
        <section className="border-amber-400 border-l-2 bg-amber-950/30 px-4 py-3">
          <h4 className="mb-1 font-semibold text-amber-200 text-sm">
            Slot rimasti fuori / spostati dal piano
          </h4>
          <ul className="list-disc pl-4 text-amber-100 text-xs">
            {planAlerts.map((alert) => (
              <li key={alert}>{alert}</li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h4 className="mb-2 font-semibold text-sm">Slot della settimana</h4>
        <p className="mb-2 text-slate-500 text-xs">
          Gli slot rifiutati sono barrati e non vengono conteggiati nel report.
        </p>
        <ul className="divide-y divide-slate-800 border-slate-800 border-y">
          {slots.map((event) => (
            <li
              key={event.id}
              className={`py-1.5 font-mono text-xs ${event.declined ? 'text-slate-600 line-through' : 'text-slate-300'}`}
            >
              {reportLine(event)}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-right font-mono text-slate-200 text-xs">
          Totale ore: <b>{formatDuration(totalMinutes)}</b> ({reported.length} slot)
        </p>
      </section>
      {showReport ? (
        <section aria-label="Report attività settimana" className="border-slate-800 border-y py-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="font-semibold">Report settimanale</h4>
              <p className="mt-1 text-slate-500 text-xs">
                Aggiornato alle{' '}
                {now.toLocaleTimeString('it-IT', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            </div>
            <button type="button" onClick={copyReport} className={secondaryButtonClass}>
              <Copy size={15} />
              {copied ? 'Copiato' : 'Copia report'}
            </button>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500 uppercase">
              <tr>
                <th className="py-1">Nome</th>
                <th>Data</th>
                <th>Orario</th>
                <th>Tipologia</th>
                <th className="text-right">Ore</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 font-mono text-slate-300">
              {reported.map((event) => (
                <tr key={event.id}>
                  <td className="py-1">{event.title}</td>
                  <td>{new Date(event.start).toLocaleDateString('it-IT')}</td>
                  <td>
                    {event.type === 'VACATION'
                      ? 'giornata'
                      : `${event.start.slice(11, 16)}–${event.end.slice(11, 16)}`}
                  </td>
                  <td>{TYPE_LABELS[event.type]}</td>
                  <td className="text-right">{formatDuration(eventMinutes(event))}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-slate-600 border-t font-mono text-slate-100">
              <tr>
                <td className="py-1.5 font-semibold" colSpan={4}>
                  Totale
                </td>
                <td className="text-right font-semibold">{formatDuration(totalMinutes)}</td>
              </tr>
            </tfoot>
          </table>
        </section>
      ) : (
        <p className="text-slate-500 text-xs">
          Il report è disponibile dalle 09:00 dell'ultimo giorno lavorativo fino a martedì alle 10:00 della
          settimana successiva.
        </p>
      )}
      <div aria-hidden="true" style={{ position: 'fixed', left: -10000, top: 0, width: 794 }}>
        <div
          ref={printRef}
          style={{
            background: '#fff',
            color: '#111827',
            padding: 24,
            fontFamily: 'Inter, Segoe UI, sans-serif',
            fontSize: 12,
          }}
        >
          <h1 style={{ fontSize: 20, margin: 0 }}>Task completati</h1>
          <p style={{ margin: '4px 0 14px', color: '#475569' }}>
            Settimana {weekLabel} · {completed.length} task ·{' '}
            {formatDuration(completed.reduce((sum, row) => sum + (row.minutes ?? 0), 0))} stimate
          </p>
          {[...new Set(completed.map((row) => row.project))].sort().map((project) => {
            const rows = completed.filter((row) => row.project === project)
            return (
              <div key={project} style={{ marginBottom: 14, breakInside: 'avoid' }}>
                <h2
                  style={{
                    fontSize: 14,
                    margin: '0 0 4px',
                    borderBottom: '1px solid #cbd5e1',
                    paddingBottom: 3,
                  }}
                >
                  {project} <span style={{ fontWeight: 400, color: '#64748b' }}>({rows.length})</span>
                </h2>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: '#f1f5f9', textAlign: 'left' }}>
                      {['Task', 'Sprint', 'Priorità', 'Completato', 'Ore'].map((head) => (
                        <th key={head} style={{ padding: '4px 6px', fontWeight: 600 }}>
                          {head}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={{ padding: '4px 6px' }}>{row.title}</td>
                        <td style={{ padding: '4px 6px' }}>{row.sprint || '—'}</td>
                        <td style={{ padding: '4px 6px' }}>{row.priority}</td>
                        <td style={{ padding: '4px 6px' }}>
                          {new Date(row.completedAt).toLocaleDateString('it-IT')}
                        </td>
                        <td style={{ padding: '4px 6px' }}>
                          {row.minutes ? formatDuration(row.minutes) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
