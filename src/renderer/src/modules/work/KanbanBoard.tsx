import { isOverdue, localDateKey } from '@shared/dates'
import { formatMinutes, isRunning, trackedMinutes } from '@shared/time'
import type { Project, Status, Task } from '@shared/types'
import { CalendarClock, Columns3, EyeOff, Paperclip, Play, Square, StickyNote } from 'lucide-react'
import { useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { Badge, btnSecondary } from '../../components/ui'
import { PRIORITY_COLOR, PRIORITY_LABEL, STATUS_LABEL } from '../../lib/labels'

const COLUMNS: Status[] = ['backlog', 'todo', 'progress', 'review', 'testing', 'blocked', 'paused', 'done']

const HIDDEN_KEY = 'devhub.kanban.hidden'

function loadHidden(): Status[] {
  try {
    const raw = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((s): s is Status => COLUMNS.includes(s)) : []
  } catch {
    return []
  }
}

/** Bacheca per stato: si trascina una scheda su un'altra colonna per cambiarne lo stato. */
export function KanbanBoard({
  tasks,
  projectById,
  onOpen,
  onMove,
  onToggleTimer,
  onToNote,
}: {
  tasks: Task[]
  projectById: Map<string, Project>
  onOpen: (task: Task) => void
  onMove: (task: Task, status: Status) => void
  onToggleTimer: (task: Task) => void
  onToNote: (task: Task) => void
}) {
  const [dragId, setDragId] = useState<string | null>(null)
  const [over, setOver] = useState<Status | null>(null)
  const today = localDateKey()
  const [hidden, setHidden] = useState<Status[]>(loadHidden)
  const visible = COLUMNS.filter((c) => !hidden.includes(c))
  const update = (next: Status[]) => {
    setHidden(next)
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(next))
    } catch {
      // preferenza solo comoda: se non si può salvare vale per questa sessione
    }
  }
  const toggle = (status: Status) =>
    update(hidden.includes(status) ? hidden.filter((h) => h !== status) : [...hidden, status])
  const hiddenTasks = tasks.filter((t) => hidden.includes(t.status)).length

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <details className="relative">
          <summary className={`${btnSecondary} cursor-pointer list-none`}>
            <Columns3 size={15} /> Colonne ({visible.length}/{COLUMNS.length})
          </summary>
          <div className="absolute z-20 mt-1 w-56 border border-slate-700 bg-slate-900 p-2 shadow-xl">
            {COLUMNS.map((status) => (
              <label
                key={status}
                className="flex cursor-pointer items-center gap-2 px-2 py-1 text-sm hover:bg-slate-800"
              >
                <Checkbox checked={!hidden.includes(status)} onChange={() => toggle(status)} />
                {STATUS_LABEL[status]}
                <span className="ml-auto text-slate-500 text-xs">
                  {tasks.filter((t) => t.status === status).length}
                </span>
              </label>
            ))}
            <button
              type="button"
              className="mt-1 w-full px-2 py-1 text-left text-emerald-300 text-xs hover:underline disabled:opacity-40"
              disabled={hidden.length === 0}
              onClick={() => update([])}
            >
              Mostra tutte
            </button>
          </div>
        </details>
        {hidden.length > 0 && (
          <span className="text-slate-500 text-xs">
            Nascoste: {hidden.map((h) => STATUS_LABEL[h]).join(', ')}
            {hiddenTasks > 0 && ` (${hiddenTasks} task non visibili)`}
          </span>
        )}
      </div>
      {visible.length === 0 ? (
        <p className="border border-slate-800 p-6 text-center text-slate-500 text-sm">
          Hai nascosto tutte le colonne: riattivane almeno una da «Colonne».
        </p>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-3" role="list" aria-label="Bacheca dei task">
          {visible.map((status) => {
            const cards = tasks.filter((t) => t.status === status)
            const minutes = cards.reduce((sum, t) => sum + (t.estimateMinutes ?? 0), 0)
            return (
              <section
                key={status}
                role="listitem"
                aria-label={`${STATUS_LABEL[status]}: ${cards.length} task`}
                onDragOver={(e) => {
                  if (!dragId) return
                  e.preventDefault()
                  setOver(status)
                }}
                onDragLeave={() => setOver((o) => (o === status ? null : o))}
                onDrop={(e) => {
                  e.preventDefault()
                  const task = tasks.find((t) => t.id === dragId)
                  if (task && task.status !== status) onMove(task, status)
                  setDragId(null)
                  setOver(null)
                }}
                className={`flex w-64 shrink-0 flex-col border bg-slate-900/40 ${over === status ? 'border-emerald-400' : 'border-slate-800'}`}
              >
                <header className="flex items-baseline justify-between border-slate-800 border-b px-3 py-2">
                  <h3 className="font-semibold text-slate-200 text-sm">{STATUS_LABEL[status]}</h3>
                  <span className="flex items-center gap-2 text-slate-500 text-xs tabular-nums">
                    <span>
                      {cards.length}
                      {minutes > 0 && ` · ${formatMinutes(minutes)}`}
                    </span>
                    <button
                      type="button"
                      className="hover:text-white"
                      title={`Nascondi la colonna ${STATUS_LABEL[status]}`}
                      aria-label={`Nascondi la colonna ${STATUS_LABEL[status]}`}
                      onClick={() => toggle(status)}
                    >
                      <EyeOff size={13} />
                    </button>
                  </span>
                </header>
                <ul className="flex min-h-24 flex-1 flex-col gap-2 p-2">
                  {cards.map((t) => {
                    const project = t.projectId ? projectById.get(t.projectId) : undefined
                    const overdue = !t.completed && isOverdue(t.dueDate, today)
                    return (
                      <li
                        key={t.id}
                        draggable
                        onDragStart={(e) => {
                          setDragId(t.id)
                          e.dataTransfer.effectAllowed = 'move'
                          e.dataTransfer.setData('text/plain', t.id)
                        }}
                        onDragEnd={() => {
                          setDragId(null)
                          setOver(null)
                        }}
                        className={`cursor-grab border border-slate-700 bg-slate-900 p-2.5 text-sm hover:border-slate-500 ${dragId === t.id ? 'opacity-40' : ''}`}
                        style={{ borderLeft: `3px solid ${PRIORITY_COLOR[t.priority]}` }}
                      >
                        <button
                          type="button"
                          className="block w-full text-left text-slate-100"
                          onClick={() => onOpen(t)}
                        >
                          <span className={t.completed ? 'text-slate-500 line-through' : ''}>{t.title}</span>
                        </button>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                          {project && <Badge color={project.color}>{project.name}</Badge>}
                          <Badge color={PRIORITY_COLOR[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge>
                          {t.attachments.length > 0 && (
                            <span className="flex items-center gap-0.5 text-slate-400">
                              <Paperclip size={11} />
                              {t.attachments.length}
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 flex items-center gap-2 text-slate-400 text-xs">
                          {t.dueDate && (
                            <span className={`flex items-center gap-1 ${overdue ? 'text-red-300' : ''}`}>
                              <CalendarClock size={12} />
                              {new Date(`${t.dueDate}T00:00`).toLocaleDateString('it-IT', {
                                day: '2-digit',
                                month: 'short',
                              })}
                            </span>
                          )}
                          {(t.timeEntries.length > 0 || t.estimateMinutes !== null) && (
                            <span className="tabular-nums">
                              {formatMinutes(trackedMinutes(t))}
                              {t.estimateMinutes !== null && ` / ${formatMinutes(t.estimateMinutes)}`}
                            </span>
                          )}
                          <button
                            type="button"
                            className="ml-auto p-1 hover:text-white"
                            aria-label={`Copia ${t.title} in una nota adesiva`}
                            title="Copia in nota adesiva"
                            onClick={() => onToNote(t)}
                          >
                            <StickyNote size={13} />
                          </button>
                          {!t.completed && (
                            <button
                              type="button"
                              className={`p-1 hover:text-white ${isRunning(t) ? 'text-emerald-300' : ''}`}
                              aria-label={
                                isRunning(t)
                                  ? `Ferma il cronometro di ${t.title}`
                                  : `Avvia il cronometro su ${t.title}`
                              }
                              onClick={() => onToggleTimer(t)}
                            >
                              {isRunning(t) ? <Square size={13} /> : <Play size={13} />}
                            </button>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
