import { newId, nowIso } from '@shared/factories'
import { repoPathOfTask } from '@shared/project-repo'
import { hoursToMinutes, minutesToHours } from '@shared/time'
import type { Attachment, Priority, Status, Task } from '@shared/types'
import { useAtomValue } from 'jotai'
import { Eye, Pencil, Plus, StickyNote, Trash2 } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { AttachmentsField } from '../../components/Attachments'
import { Checkbox } from '../../components/Checkbox'
import {
  Badge,
  btnDanger,
  btnPrimary,
  btnSecondary,
  field,
  iconBtn,
  Label,
  Markdown,
  Modal,
} from '../../components/ui'
import { PRIORITIES, PRIORITY_LABEL, STATUS_LABEL, STATUSES } from '../../lib/labels'
import { projectsAtom, sprintsAtom, tasksAtom } from '../../store/atoms'
import { useWork } from '../../store/work'
import { OpenInGit } from '../ide/OpenInGit'
import { DuePresets } from './DuePresets'
import { TaskAiRewrite } from './TaskAiRewrite'
import { TaskHoursFields } from './TaskHoursFields'
import { TimeSection } from './TimeSection'
import { useTaskToNote } from './useTaskToNote'

export function TaskEditor({
  task,
  isNew,
  onClose,
  onSave,
  onDelete,
}: {
  task: Task
  isNew: boolean
  onClose: () => void
  onSave: (task: Task) => void
  onDelete?: (task: Task) => void
}) {
  const projects = useAtomValue(projectsAtom).filter(
    (p) => !p.deletedAt && (p.status !== 'archived' || p.id === task.projectId),
  )
  const allSprints = useAtomValue(sprintsAtom)
  const work = useWork()
  const toNote = useTaskToNote()
  // Il tempo registrato si salva subito (il cronometro può girare mentre il form è aperto).
  const stored = useAtomValue(tasksAtom).find((t) => t.id === task.id)
  const [draft, setDraft] = useState<Task>(task)
  const [preview, setPreview] = useState(false)
  const [subtask, setSubtask] = useState('')
  const [editingSub, setEditingSub] = useState<{
    id: string
    text: string
  } | null>(null)
  const [comment, setComment] = useState('')
  const [hours, setHours] = useState(minutesToHours(task.estimateMinutes))
  const [tags, setTags] = useState(task.tags.join(', '))

  const sprints = useMemo(
    () => allSprints.filter((s) => !s.deletedAt && s.projectId === draft.projectId),
    [allSprints, draft.projectId],
  )
  // File aggiunti in questa sessione (da cancellare se si annulla) e rimossi (da cancellare solo al salvataggio).
  const added = useRef<Attachment[]>([])
  const removed = useRef<Attachment[]>([])
  const saved = useRef(false)
  const addAttachments = (list: Attachment[]) => {
    added.current.push(...list)
    setDraft((d) => ({ ...d, attachments: [...d.attachments, ...list] }))
  }
  const removeAttachment = (a: Attachment) => {
    setDraft((d) => ({
      ...d,
      attachments: d.attachments.filter((x) => x.id !== a.id),
    }))
    if (added.current.some((x) => x.id === a.id)) {
      added.current = added.current.filter((x) => x.id !== a.id)
      void window.desktop.attachments.remove(task.id, a.id)
    } else removed.current.push(a)
  }
  const close = () => {
    if (!saved.current) for (const a of added.current) void window.desktop.attachments.remove(task.id, a.id)
    onClose()
  }
  const set = <K extends keyof Task>(key: K, value: Task[K]) => setDraft((d) => ({ ...d, [key]: value }))

  // «Avvisami» si attiva da solo quando si mette una scadenza su un task nuovo; senza scadenza non ha effetto.
  const setDueDate = (date: string | null) =>
    setDraft((d) => ({
      ...d,
      dueDate: date,
      notify: date ? (isNew ? true : d.notify) : false,
    }))

  /** Il task com'è ora nel modulo, modifiche non ancora salvate comprese. */
  const current = (): Task => {
    return {
      ...draft,
      timeEntries: stored?.timeEntries ?? draft.timeEntries,
      title: draft.title.trim(),
      estimateMinutes: hoursToMinutes(hours),
      tags: [
        ...new Set(
          tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        ),
      ],
    }
  }
  const submit = () => {
    saved.current = true
    for (const a of removed.current) void window.desktop.attachments.remove(task.id, a.id)
    onSave(current())
    onClose()
  }

  return (
    <Modal
      wide
      title={isNew ? 'Nuovo task' : 'Modifica task'}
      onClose={close}
      footer={
        <>
          {!isNew && onDelete && (
            <button
              type="button"
              className={`${btnDanger} mr-auto`}
              onClick={() => {
                onDelete(task)
                close()
              }}
            >
              <Trash2 size={15} /> Sposta nel cestino
            </button>
          )}
          {!isNew && (
            <button
              type="button"
              className={btnSecondary}
              disabled={!draft.title.trim()}
              onClick={() => void toNote(current())}
              title="Crea una nota adesiva con testo, sottotask, tag e allegati di questo task"
            >
              <StickyNote size={15} /> Copia in nota adesiva
            </button>
          )}
          {repoPathOfTask(projects, draft) && (
            <OpenInGit dir={repoPathOfTask(projects, draft) ?? ''} label="Apri repo" />
          )}
          <button type="button" className={btnSecondary} onClick={close}>
            Annulla
          </button>
          <button type="button" className={btnPrimary} disabled={!draft.title.trim()} onClick={submit}>
            Salva
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Label text="Titolo">
          <input
            className={field}
            value={draft.title}
            autoFocus
            onChange={(e) => set('title', e.target.value)}
          />
        </Label>
        <TaskAiRewrite
          kind="title"
          current={draft.title}
          title={draft.title}
          description={draft.description}
          onApply={(text) => set('title', text)}
        />
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-medium text-slate-400 text-xs">Descrizione (Markdown)</span>
            <button
              type="button"
              className={`${iconBtn} flex items-center gap-1 text-xs`}
              onClick={() => setPreview((p) => !p)}
            >
              {preview ? <Pencil size={13} /> : <Eye size={13} />}
              {preview ? 'Modifica' : 'Anteprima'}
            </button>
          </div>
          {preview ? (
            <div className="min-h-32 border border-slate-800 p-3">
              {draft.description.trim() ? (
                <Markdown>{draft.description}</Markdown>
              ) : (
                <span className="text-slate-600 text-sm">Nessuna descrizione</span>
              )}
            </div>
          ) : (
            <textarea
              className={`${field} min-h-32 resize-y font-mono`}
              rows={6}
              value={draft.description}
              onChange={(e) => set('description', e.target.value)}
            />
          )}
          {!preview && (
            <div className="mt-2">
              <TaskAiRewrite
                kind="description"
                current={draft.description}
                title={draft.title}
                description={draft.description}
                onApply={(text) => set('description', text)}
              />
            </div>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Label text="Progetto">
            <select
              className={field}
              value={draft.projectId ?? ''}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  projectId: e.target.value || null,
                  sprintId: null,
                }))
              }
            >
              <option value="">Nessun progetto</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Label>
          <Label text="Sprint">
            <select
              className={field}
              value={draft.sprintId ?? ''}
              disabled={!draft.projectId}
              onChange={(e) => set('sprintId', e.target.value || null)}
            >
              <option value="">
                {draft.projectId ? 'Nessuno sprint (backlog)' : 'Scegli prima un progetto'}
              </option>
              {sprints.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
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
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
          </Label>
          <Label text="Stato">
            <select
              className={field}
              value={draft.status}
              onChange={(e) => set('status', e.target.value as Status)}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </Label>
          <Label text="Scadenza">
            <input
              type="date"
              className={field}
              value={draft.dueDate ?? ''}
              onChange={(e) => setDueDate(e.target.value || null)}
            />
            <DuePresets current={draft.dueDate} onPick={setDueDate} />
          </Label>
          <TaskHoursFields
            hours={hours}
            onHours={setHours}
            aiInput={() => ({
              title: draft.title.trim(),
              description: draft.description,
              subtasks: draft.subtasks.map((x) => x.title),
              projectId: draft.projectId,
              estimateId: draft.estimateId,
            })}
          />
        </div>
        <Label text="Tag (separati da virgola)">
          <input className={field} value={tags} onChange={(e) => setTags(e.target.value)} />
        </Label>
        <label className="flex items-center gap-2 text-slate-300 text-sm">
          <Checkbox checked={draft.notify} onChange={(v) => set('notify', v)} disabled={!draft.dueDate} />
          Avvisami quando è in scadenza o scaduto (serve una scadenza)
        </label>

        <section>
          <h3 className="mb-2 font-medium text-slate-400 text-xs">
            Sottotask ({draft.subtasks.filter((s) => s.completed).length}/{draft.subtasks.length})
          </h3>
          <ul className="space-y-1">
            {draft.subtasks.map((s) => (
              <li key={s.id} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={s.completed}
                  onChange={() =>
                    setDraft((d) => ({
                      ...d,
                      subtasks: d.subtasks.map((x) =>
                        x.id === s.id
                          ? {
                              ...x,
                              completed: !x.completed,
                              completedAt: x.completed ? null : nowIso(),
                            }
                          : x,
                      ),
                    }))
                  }
                />
                {editingSub?.id === s.id ? (
                  <input
                    className={`${field} flex-1`}
                    aria-label="Testo del sottotask"
                    autoFocus
                    value={editingSub.text}
                    onChange={(e) => setEditingSub({ id: s.id, text: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setEditingSub(null)
                      if (e.key === 'Enter') e.preventDefault()
                    }}
                    onBlur={() => {
                      const text = editingSub.text.trim()
                      setEditingSub(null)
                      if (!text || text === s.title) return
                      setDraft((d) => ({
                        ...d,
                        subtasks: d.subtasks.map((x) => (x.id === s.id ? { ...x, title: text } : x)),
                      }))
                    }}
                  />
                ) : (
                  <span className={`flex-1 ${s.completed ? 'text-slate-500 line-through' : ''}`}>
                    {s.title}
                  </span>
                )}
                <TaskAiRewrite
                  kind="subtask"
                  compact
                  current={s.title}
                  title={draft.title}
                  description={draft.description}
                  onApply={(text) =>
                    set(
                      'subtasks',
                      draft.subtasks.map((x) => (x.id === s.id ? { ...x, title: text } : x)),
                    )
                  }
                />
                <button
                  type="button"
                  className={iconBtn}
                  aria-label="Modifica sottotask"
                  onClick={() => setEditingSub({ id: s.id, text: s.title })}
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  className={iconBtn}
                  aria-label="Rimuovi sottotask"
                  onClick={() =>
                    set(
                      'subtasks',
                      draft.subtasks.filter((x) => x.id !== s.id),
                    )
                  }
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
          <form
            className="mt-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (!subtask.trim()) return
              set('subtasks', [
                ...draft.subtasks,
                {
                  id: newId(),
                  title: subtask.trim(),
                  completed: false,
                  completedAt: null,
                },
              ])
              setSubtask('')
            }}
          >
            <input
              className={field}
              placeholder="Nuovo sottotask"
              value={subtask}
              onChange={(e) => setSubtask(e.target.value)}
            />
            <button type="submit" className={btnSecondary} aria-label="Aggiungi sottotask">
              <Plus size={15} />
            </button>
          </form>
        </section>

        {!isNew && stored && (
          <TimeSection task={stored} onChange={(entries) => work.setTimeEntries(task.id, entries)} />
        )}

        <AttachmentsField
          taskId={task.id}
          value={draft.attachments}
          onAdd={addAttachments}
          onRemove={removeAttachment}
        />

        <section>
          <h3 className="mb-2 font-medium text-slate-400 text-xs">Commenti ({draft.comments.length})</h3>
          <ul className="space-y-2">
            {draft.comments.map((c) => (
              <li key={c.id} className="border border-slate-800 px-3 py-2 text-sm">
                <div className="mb-1 flex items-center justify-between text-slate-500 text-xs">
                  <span>{new Date(c.createdAt).toLocaleString('it-IT')}</span>
                  <button
                    type="button"
                    className={iconBtn}
                    aria-label="Elimina commento"
                    onClick={() =>
                      set(
                        'comments',
                        draft.comments.filter((x) => x.id !== c.id),
                      )
                    }
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <p className="whitespace-pre-wrap">{c.text}</p>
              </li>
            ))}
          </ul>
          <form
            className="mt-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (!comment.trim()) return
              set('comments', [...draft.comments, { id: newId(), text: comment.trim(), createdAt: nowIso() }])
              setComment('')
            }}
          >
            <input
              className={field}
              placeholder="Aggiungi un commento"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
            <button type="submit" className={btnSecondary} aria-label="Aggiungi commento">
              <Plus size={15} />
            </button>
          </form>
        </section>
        {(draft.noteId || draft.estimateId || draft.githubIssue) && (
          <div className="flex flex-wrap gap-2">
            {draft.noteId && <Badge>Nato da una nota</Badge>}
            {draft.estimateId && <Badge>Nato da una stima AI</Badge>}
            {draft.githubIssue && (
              <a
                href={draft.githubIssue.url}
                onClick={(e) => {
                  e.preventDefault()
                  void window.desktop.git.github.open(draft.githubIssue?.url ?? '')
                }}
                className="text-emerald-300 text-xs underline"
              >
                Issue #{draft.githubIssue.number} su GitHub
              </a>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
