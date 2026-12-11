import { newTask } from '@shared/factories'
import type { Note, Priority } from '@shared/types'
import { useAtomValue, useSetAtom } from 'jotai'
import { Eye, Loader2, Pencil, Sparkles } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { AiEngineSwitch } from '../../components/AiEngineSwitch'
import { MarkdownToolbar } from '../../components/MarkdownToolbar'
import { btnPrimary, btnSecondary, field, Label, Markdown, Modal, useToast } from '../../components/ui'
import { PRIORITIES, PRIORITY_LABEL } from '../../lib/labels'
import { useAiEngineChoice } from '../../lib/useAiEngineChoice'
import { focusTaskAtom, projectsAtom, settingsAtom, sprintsAtom, viewAtom } from '../../store/atoms'
import { displayTitle, useNotes } from '../../store/notes'
import { useWork } from '../../store/work'

/** Trasforma una nota in task. Con la chiave Anthropic il testo si può riscrivere con l'AI prima di salvare. */
export function ConvertToTask({ note, onClose }: { note: Note; onClose: () => void }) {
  const work = useWork()
  const [preview, setPreview] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)
  const { save: saveNote } = useNotes()
  const toast = useToast()
  const setView = useSetAtom(viewAtom)
  const setFocusTask = useSetAtom(focusTaskAtom)
  const [engine, setEngine] = useAiEngineChoice('devhub.notes.aiEngine')
  const hasKey = useAtomValue(settingsAtom).ai.hasKey || engine === 'claude-code'
  const projects = useAtomValue(projectsAtom).filter((p) => !p.deletedAt && p.status !== 'archived')
  const allSprints = useAtomValue(sprintsAtom)

  const [title, setTitle] = useState(note.title.trim() || displayTitle(note))
  const [description, setDescription] = useState(note.content)
  const [priority, setPriority] = useState<Priority>('medium')
  const [projectId, setProjectId] = useState('')
  const [sprintId, setSprintId] = useState('')
  const [dueDate, setDueDate] = useState(note.dueDate ?? '')
  const [hours, setHours] = useState('')
  const [tags, setTags] = useState(note.tags.join(', '))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [aiDone, setAiDone] = useState(false)
  const sprints = useMemo(
    () => allSprints.filter((s) => !s.deletedAt && s.projectId === projectId),
    [allSprints, projectId],
  )

  const rewrite = async () => {
    setBusy(true)
    setError('')
    try {
      const r = await window.desktop.ai.noteToTask(
        {
          title: note.title,
          content: note.content,
          projects: projects.map((p) => ({ id: p.id, name: p.name })),
        },
        engine,
      )
      setTitle(r.title)
      setDescription(r.description)
      setPriority(r.priority)
      setTags(r.tags.join(', '))
      if (r.estimateMinutes) setHours(String(Math.round((r.estimateMinutes / 60) * 100) / 100))
      if (r.projectId) {
        setProjectId(r.projectId)
        setSprintId('')
      }
      setAiDone(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Riscrittura non riuscita.')
    } finally {
      setBusy(false)
    }
  }

  const create = async () => {
    const minutes = hours.trim() ? Math.round(Number(hours.replace(',', '.')) * 60) : null
    const task = work.saveTask(
      newTask({
        title: title.trim(),
        description,
        priority,
        projectId: projectId || null,
        sprintId: sprintId || null,
        dueDate: dueDate || null,
        estimateMinutes: minutes !== null && Number.isFinite(minutes) && minutes > 0 ? minutes : null,
        tags: [
          ...new Set(
            tags
              .split(',')
              .map((t) => t.trim().replace(/^#/, ''))
              .filter(Boolean),
          ),
        ],
        noteId: note.id,
      }),
    )
    try {
      await saveNote({ ...note, taskId: task.id })
    } catch {
      toast('error', 'Task creato, ma il collegamento con la nota non è stato salvato.')
    }
    toast('success', 'Task creato dalla nota.')
    onClose()
    setFocusTask(null)
    setView('work')
  }

  return (
    <Modal
      wide
      title="Trasforma la nota in task"
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={!title.trim() || busy}
            onClick={() => void create()}
          >
            Crea task
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={btnSecondary}
            disabled={busy || !hasKey}
            onClick={() => void rewrite()}
            title={hasKey ? undefined : 'Inserisci la chiave API Anthropic nelle Impostazioni'}
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
            {busy ? 'Riscrivo…' : aiDone ? 'Riscrivi di nuovo con AI' : 'Riscrivi con AI'}
          </button>
          <span className="text-slate-500 text-xs">
            {hasKey
              ? 'Facoltativo: puoi sempre modificare il risultato.'
              : 'AI non disponibile: manca la chiave API nelle Impostazioni.'}
          </span>
          <AiEngineSwitch engine={engine} onChange={setEngine} />
        </div>
        {error && (
          <p role="alert" className="border-red-500 border-l-2 bg-red-950/30 px-3 py-2 text-red-200 text-sm">
            {error}
          </p>
        )}
        <Label text="Titolo del task">
          <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Label>
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="task-description" className="font-medium text-slate-400 text-xs">
              Descrizione (Markdown)
            </label>
            <button
              type="button"
              className="flex items-center gap-1 text-slate-400 text-xs hover:text-white"
              aria-pressed={preview}
              onClick={() => setPreview((v) => !v)}
            >
              {preview ? <Pencil size={13} /> : <Eye size={13} />}
              {preview ? 'Modifica' : 'Anteprima'}
            </button>
          </div>
          {preview ? (
            <div className="mt-1.5 min-h-48 border border-slate-800 p-3">
              <Markdown>{description || '*Nessuna descrizione*'}</Markdown>
            </div>
          ) : (
            <>
              <MarkdownToolbar areaRef={area} value={description} onChange={setDescription} />
              <textarea
                id="task-description"
                ref={area}
                className={`${field} mt-1.5 min-h-48 resize-y font-mono`}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Label text="Progetto">
            <select
              className={field}
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value)
                setSprintId('')
              }}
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
              value={sprintId}
              disabled={!projectId}
              onChange={(e) => setSprintId(e.target.value)}
            >
              <option value="">{projectId ? 'Nessuno sprint (backlog)' : 'Scegli prima un progetto'}</option>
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
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
          </Label>
          <Label text="Scadenza">
            <input
              type="date"
              className={field}
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </Label>
          <Label text="Ore stimate">
            <input
              className={field}
              inputMode="decimal"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              placeholder="es. 2"
            />
          </Label>
          <Label text="Tag">
            <input className={field} value={tags} onChange={(e) => setTags(e.target.value)} />
          </Label>
        </div>
      </div>
    </Modal>
  )
}
