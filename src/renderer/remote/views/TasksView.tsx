import type { Priority, Status, Task } from '@shared/types'
import { useCallback, useMemo, useState } from 'react'
import { api } from '../api'
import { btn, btnDanger, btnPrimary, DetailBar, errorText, field, Label, Message, row, useLoad } from '../ui'

interface TasksResponse {
  tasks: Task[]
  projects: { id: string; name: string }[]
}

const PRIORITY: Record<Priority, string> = {
  low: 'Bassa',
  medium: 'Media',
  high: 'Alta',
  urgent: 'Urgente',
}
const STATUS: Record<Status, string> = {
  backlog: 'Backlog',
  todo: 'Da fare',
  progress: 'In corso',
  review: 'Revisione',
  testing: 'Test',
  blocked: 'Bloccato',
  paused: 'In pausa',
  done: 'Fatto',
  archived: 'Archiviato',
}

export function TasksView() {
  const load = useCallback(() => api.get<TasksResponse>('tasks'), [])
  const { data, error, reload } = useLoad(load)
  const [openId, setOpenId] = useState<string | null>(null)
  const [showDone, setShowDone] = useState(false)
  const [search, setSearch] = useState('')
  const [newTitle, setNewTitle] = useState('')

  const projectName = useMemo(() => new Map(data?.projects.map((p) => [p.id, p.name])), [data])
  const visible = (data?.tasks ?? []).filter(
    (t) =>
      (showDone || !t.completed) &&
      t.status !== 'archived' &&
      t.title.toLowerCase().includes(search.trim().toLowerCase()),
  )
  const open = data?.tasks.find((t) => t.id === openId)

  if (open)
    return (
      <TaskDetail
        task={open}
        onClose={() => {
          setOpenId(null)
          reload()
        }}
      />
    )

  const create = async () => {
    if (!newTitle.trim()) return
    const task = await api.post<Task>('tasks', { title: newTitle })
    setNewTitle('')
    reload()
    setOpenId(task.id)
  }

  const toggle = async (t: Task) => {
    await api.patch(`tasks/${t.id}`, { completed: !t.completed })
    reload()
  }

  return (
    <div>
      <div className="space-y-2 border-slate-800 border-b p-3">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void create()
          }}
        >
          <input
            className={`${field} min-w-0 flex-1`}
            placeholder="Nuovo task…"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
          />
          <button type="submit" className={btnPrimary}>
            Aggiungi
          </button>
        </form>
        <div className="flex items-center gap-3">
          <input
            className={`${field} min-w-0 flex-1`}
            placeholder="Cerca"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <label className="flex shrink-0 items-center gap-2 text-slate-400 text-sm">
            <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />{' '}
            Completati
          </label>
        </div>
      </div>
      {error && <Message tone="error">{error}</Message>}
      {data && visible.length === 0 && <Message>Nessun task.</Message>}
      <ul>
        {visible.map((t) => (
          <li key={t.id} className="flex items-center border-slate-800 border-b">
            <input
              type="checkbox"
              aria-label="Completato"
              className="ml-3 h-5 w-5 shrink-0"
              checked={t.completed}
              onChange={() => void toggle(t)}
            />
            <button
              type="button"
              className={`${row} min-w-0 flex-1 border-b-0`}
              onClick={() => setOpenId(t.id)}
            >
              <span className="min-w-0 flex-1">
                <span className={`block truncate ${t.completed ? 'text-slate-500 line-through' : ''}`}>
                  {t.title || '(senza titolo)'}
                </span>
                <span className="block truncate text-slate-500 text-xs">
                  {[
                    STATUS[t.status],
                    PRIORITY[t.priority],
                    t.dueDate && `scade ${t.dueDate}`,
                    t.projectId && projectName.get(t.projectId),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function TaskDetail({ task, onClose }: { task: Task; onClose: () => void }) {
  const [draft, setDraft] = useState(task)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof Task>(k: K, v: Task[K]) => setDraft((d) => ({ ...d, [k]: v }))

  const save = async () => {
    try {
      await api.patch(`tasks/${task.id}`, {
        title: draft.title,
        description: draft.description,
        status: draft.status,
        priority: draft.priority,
        dueDate: draft.dueDate,
        completed: draft.completed,
      })
      onClose()
    } catch (e) {
      setError(errorText(e))
    }
  }

  const trash = async () => {
    if (!confirm('Spostare il task nel cestino?')) return
    await api.del(`tasks/${task.id}`)
    onClose()
  }

  return (
    <div>
      <DetailBar onBack={onClose}>
        <button type="button" className={btnDanger} onClick={() => void trash()}>
          Cestino
        </button>
        <button type="button" className={btnPrimary} onClick={() => void save()}>
          Salva
        </button>
      </DetailBar>
      {error && <Message tone="error">{error}</Message>}
      <div className="space-y-3 p-3">
        <Label text="Titolo">
          <input className={field} value={draft.title} onChange={(e) => set('title', e.target.value)} />
        </Label>
        <div className="grid grid-cols-2 gap-3">
          <Label text="Stato">
            <select
              className={field}
              value={draft.status}
              onChange={(e) => set('status', e.target.value as Status)}
            >
              {Object.entries(STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Label>
          <Label text="Priorità">
            <select
              className={field}
              value={draft.priority}
              onChange={(e) => set('priority', e.target.value as Priority)}
            >
              {Object.entries(PRIORITY).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Label>
        </div>
        <Label text="Scadenza">
          <input
            type="date"
            className={field}
            value={draft.dueDate ?? ''}
            onChange={(e) => set('dueDate', e.target.value || null)}
          />
        </Label>
        <label className="flex items-center gap-2 text-slate-300">
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={draft.completed}
            onChange={(e) => set('completed', e.target.checked)}
          />
          Completato
        </label>
        <Label text="Descrizione (Markdown)">
          <textarea
            className={`${field} font-mono`}
            rows={12}
            value={draft.description}
            onChange={(e) => set('description', e.target.value)}
          />
        </Label>
        <button type="button" className={btn} onClick={onClose}>
          Annulla
        </button>
      </div>
    </div>
  )
}
