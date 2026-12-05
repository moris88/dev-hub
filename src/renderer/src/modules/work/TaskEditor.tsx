import { newId, nowIso } from '@shared/factories'
import { RECURRENCE_LABEL } from '@shared/time'
import type { Attachment, Priority, Recurrence, Status, Task } from '@shared/types'
import { useAtomValue } from 'jotai'
import { Eye, Pencil, Plus, StickyNote, Trash2 } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { AttachmentsField } from '../../components/Attachments'
import {
  Badge,
  btnDanger,
  btnPrimary,
  btnSecondary,
  field,
  fieldFixed,
  iconBtn,
  Label,
  Markdown,
  Modal,
} from '../../components/ui'
import { PRIORITIES, PRIORITY_LABEL, STATUS_LABEL, STATUSES } from '../../lib/labels'
import { projectsAtom, sprintsAtom, tasksAtom } from '../../store/atoms'
import { useWork } from '../../store/work'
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
  const [comment, setComment] = useState('')
  const [hours, setHours] = useState(task.estimateMinutes === null ? '' : String(task.estimateMinutes / 60))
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
    setDraft((d) => ({ ...d, attachments: d.attachments.filter((x) => x.id !== a.id) }))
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

  /** Il task com'è ora nel modulo, modifiche non ancora salvate comprese. */
  const current = (): Task => {
    const minutes = hours.trim() === '' ? null : Math.max(0, Math.round(Number(hours.replace(',', '.')) * 60))
    return {
      ...draft,
      timeEntries: stored?.timeEntries ?? draft.timeEntries,
      title: draft.title.trim(),
      estimateMinutes: minutes !== null && Number.isFinite(minutes) ? minutes : null,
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
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Label text="Progetto">
            <select
              className={field}
              value={draft.projectId ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, projectId: e.target.value || null, sprintId: null }))}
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
              onChange={(e) => set('dueDate', e.target.value || null)}
            />
          </Label>
          <Label text="Ore stimate (alimentano il piano settimanale)">
            <input
              className={field}
              inputMode="decimal"
              placeholder="es. 3,5"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
            />
          </Label>
        </div>
        <Label text="Tag (separati da virgola)">
          <input className={field} value={tags} onChange={(e) => setTags(e.target.value)} />
        </Label>
        <label className="flex items-center gap-2 text-slate-300 text-sm">
          <input type="checkbox" checked={draft.notify} onChange={(e) => set('notify', e.target.checked)} />
          Avvisami quando è in scadenza o scaduto
        </label>

        <fieldset className="flex flex-wrap items-center gap-3 text-slate-300 text-sm">
          <legend className="sr-only">Ripetizione</legend>
          <label className="flex items-center gap-2">
            Ripeti
            <select
              className={`${fieldFixed} w-56`}
              value={
                draft.recurrence
                  ? `${draft.recurrence.every}${draft.recurrence.workdaysOnly ? '-work' : ''}`
                  : ''
              }
              onChange={(e) => {
                const v = e.target.value
                const rule: Recurrence | null = !v
                  ? null
                  : v === 'daily-work'
                    ? { every: 'daily', interval: 1, workdaysOnly: true }
                    : { every: v as Recurrence['every'], interval: draft.recurrence?.interval ?? 1 }
                set('recurrence', rule)
              }}
            >
              <option value="">Non si ripete</option>
              <option value="daily">Ogni giorno</option>
              <option value="daily-work">Ogni giorno lavorativo</option>
              <option value="weekly">Ogni settimana</option>
              <option value="monthly">Ogni mese</option>
            </select>
          </label>
          {draft.recurrence && !draft.recurrence.workdaysOnly && (
            <label className="flex items-center gap-2">
              ogni
              <input
                type="number"
                min={1}
                max={60}
                className={`${fieldFixed} w-20`}
                value={draft.recurrence.interval}
                onChange={(e) =>
                  set('recurrence', {
                    ...draft.recurrence,
                    every: draft.recurrence?.every ?? 'weekly',
                    interval: Math.max(1, Number(e.target.value) || 1),
                  })
                }
              />
            </label>
          )}
          {draft.recurrence && (
            <span className="text-slate-500 text-xs">
              {RECURRENCE_LABEL(draft.recurrence)}: alla chiusura nasce il prossimo task con scadenza
              successiva.
            </span>
          )}
        </fieldset>

        <section>
          <h3 className="mb-2 font-medium text-slate-400 text-xs">
            Sottotask ({draft.subtasks.filter((s) => s.completed).length}/{draft.subtasks.length})
          </h3>
          <ul className="space-y-1">
            {draft.subtasks.map((s) => (
              <li key={s.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={s.completed}
                  onChange={() =>
                    setDraft((d) => ({
                      ...d,
                      subtasks: d.subtasks.map((x) =>
                        x.id === s.id
                          ? { ...x, completed: !x.completed, completedAt: x.completed ? null : nowIso() }
                          : x,
                      ),
                    }))
                  }
                />
                <span className={`flex-1 ${s.completed ? 'text-slate-500 line-through' : ''}`}>
                  {s.title}
                </span>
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
                { id: newId(), title: subtask.trim(), completed: false, completedAt: null },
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
        {(draft.noteId || draft.estimateId) && (
          <div className="flex gap-2">
            {draft.noteId && <Badge>Nato da una nota</Badge>}
            {draft.estimateId && <Badge>Nato da una stima AI</Badge>}
          </div>
        )}
      </div>
    </Modal>
  )
}
