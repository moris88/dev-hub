import { newNote } from '@shared/factories'
import { matchesShortcut } from '@shared/shortcuts'
import { type Attachment, NOTE_COLORS, type Note, type NoteColor } from '@shared/types'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import {
  CalendarClock,
  Eye,
  ListTodo,
  Maximize2,
  Minimize2,
  MonitorUp,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AttachmentsField } from '../../components/Attachments'
import { Checkbox } from '../../components/Checkbox'
import { MarkdownToolbar, runMarkdownAction } from '../../components/MarkdownToolbar'
import {
  btnPrimary,
  btnSecondary,
  Confirm,
  Empty,
  field,
  fieldFixed,
  iconBtn,
  Label,
  Markdown,
  Modal,
  PageHeader,
  Tag,
  useToast,
} from '../../components/ui'
import { useShortcuts } from '../../lib/useShortcuts'
import { focusNoteAtom, focusTaskAtom, notesAtom, viewAtom } from '../../store/atoms'
import { displayTitle, NOTE_BG, NOTE_COLOR_LABEL, useNotes } from '../../store/notes'
import { ConvertToTask } from './ConvertToTask'

export function NotesView({
  convertNoteId,
  onConvertHandled,
}: {
  convertNoteId: string | null
  onConvertHandled: () => void
}) {
  const { notes, save, trash } = useNotes()
  const toast = useToast()
  const setView = useSetAtom(viewAtom)
  const setFocusTask = useSetAtom(focusTaskAtom)
  const [search, setSearch] = useState('')
  const [tag, setTag] = useState('')
  const [editing, setEditing] = useState<Note | null>(null)
  const [deleting, setDeleting] = useState<Note | null>(null)
  const [converting, setConverting] = useState<Note | null>(null)
  const [focusNote, setFocusNote] = useAtom(focusNoteAtom)
  useEffect(() => {
    if (!focusNote) return
    const note = notes.find((n) => n.id === focusNote)
    if (note) setEditing(note)
    setFocusNote(null)
  }, [focusNote, notes, setFocusNote])

  // Richiesta di conversione che arriva da un post-it sul desktop.
  useEffect(() => {
    if (!convertNoteId) return
    const note = notes.find((n) => n.id === convertNoteId)
    if (note) setConverting(note)
    onConvertHandled()
  }, [convertNoteId, notes, onConvertHandled])

  const allTags = useMemo(() => [...new Set(notes.flatMap((n) => n.tags))].sort(), [notes])
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return notes
      .filter(
        (n) =>
          (!tag || n.tags.includes(tag)) &&
          (!q || `${n.title} ${n.content} ${n.tags.join(' ')}`.toLowerCase().includes(q)),
      )
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))
  }, [notes, search, tag])

  const openOnDesktop = (n: Note) =>
    void window.desktop.sticky.open(n.id).catch(() => toast('error', 'Impossibile aprire il post-it.'))

  return (
    <div className="h-full overflow-y-auto px-6 py-5">
      <div className="space-y-4">
        <PageHeader
          title="Note adesive"
          text="Tienile qui o sul desktop come post-it sempre in primo piano; ogni nota può diventare un task."
        >
          <button type="button" className={btnPrimary} onClick={() => setEditing(newNote())}>
            <Plus size={16} /> Nuova nota
          </button>
        </PageHeader>
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-60 flex-1">
            <Search size={14} className="pointer-events-none absolute top-3 left-3 text-slate-500" />
            <input
              className={`${field} pl-8`}
              placeholder="Cerca nelle note"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className={`${fieldFixed} w-48`}
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            aria-label="Tag"
          >
            <option value="">Tutti i tag</option>
            {allTags.map((t) => (
              <option key={t} value={t}>
                #{t}
              </option>
            ))}
          </select>
        </div>
        {rows.length === 0 ? (
          <Empty>
            {notes.length
              ? 'Nessuna nota corrisponde alla ricerca.'
              : 'Nessuna nota. Creane una e, se vuoi, portala sul desktop.'}
          </Empty>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {rows.map((n) => (
              <article
                key={n.id}
                className="flex min-h-48 flex-col border border-black/30 p-3 text-[#292921] shadow-lg"
                style={{ background: NOTE_BG[n.color] }}
              >
                <header className="mb-2 flex items-start justify-between gap-2">
                  <h3 className="min-w-0 flex-1 truncate font-bold text-sm">
                    {n.pinned && <Pin size={12} className="mr-1 inline" />}
                    {displayTitle(n)}
                  </h3>
                  <button
                    type="button"
                    aria-label="Modifica nota"
                    className="p-1 hover:bg-black/10"
                    onClick={() => setEditing(n)}
                  >
                    <Pencil size={14} />
                  </button>
                </header>
                <div className="max-h-40 min-h-0 flex-1 overflow-hidden">
                  {n.content.trim() ? (
                    <Markdown className="md-note">{n.content}</Markdown>
                  ) : (
                    <p className="text-sm opacity-60">Nota vuota</p>
                  )}
                </div>
                <footer className="mt-2 space-y-2">
                  {(n.tags.length > 0 || n.dueDate || (n.attachments ?? []).length > 0) && (
                    <div className="flex flex-wrap items-center gap-1 text-xs">
                      {(n.attachments ?? []).length > 0 && (
                        <span className="flex items-center gap-1" title="Allegati">
                          <Paperclip size={12} />
                          {(n.attachments ?? []).length}
                        </span>
                      )}
                      {n.dueDate && (
                        <span className="flex items-center gap-1">
                          <CalendarClock size={12} />
                          {new Date(`${n.dueDate}T00:00`).toLocaleDateString('it-IT')}
                        </span>
                      )}
                      {n.tags.map((t) => (
                        <Tag key={t} onNote>
                          #{t}
                        </Tag>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-1 border-black/20 border-t pt-2 text-xs">
                    <button
                      type="button"
                      className="flex items-center gap-1 px-1.5 py-1 hover:bg-black/10"
                      onClick={() => openOnDesktop(n)}
                      title="Mostra come post-it sul desktop"
                    >
                      <MonitorUp size={13} /> Desktop
                    </button>
                    {n.taskId ? (
                      <button
                        type="button"
                        className="flex items-center gap-1 px-1.5 py-1 hover:bg-black/10"
                        onClick={() => {
                          setFocusTask(n.taskId)
                          setView('work')
                        }}
                      >
                        <ListTodo size={13} /> Apri task
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="flex items-center gap-1 px-1.5 py-1 hover:bg-black/10"
                        onClick={() => setConverting(n)}
                      >
                        <ListTodo size={13} /> In task
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Elimina nota"
                      className="ml-auto p-1 hover:bg-black/10"
                      onClick={() => setDeleting(n)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </footer>
              </article>
            ))}
          </div>
        )}
      </div>
      {editing && (
        <NoteEditor
          note={editing}
          onClose={() => setEditing(null)}
          onSave={async (note) => {
            try {
              await save(note)
            } catch {
              toast('error', 'Salvataggio della nota non riuscito.')
            }
          }}
        />
      )}
      {converting && <ConvertToTask note={converting} onClose={() => setConverting(null)} />}
      {deleting && (
        <Confirm
          danger
          title="Sposta nel cestino"
          confirmLabel="Sposta nel cestino"
          text={`Spostare «${displayTitle(deleting)}» nel cestino? Potrai ripristinarla o eliminarla definitivamente dal Cestino${deleting.taskId ? '; il task collegato resta' : ''}.`}
          onConfirm={() => void trash(deleting).catch(() => toast('error', 'Operazione non riuscita.'))}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  )
}

function NoteEditor({
  note,
  onClose,
  onSave,
}: {
  note: Note
  onClose: () => void
  onSave: (n: Note) => Promise<void>
}) {
  const shortcuts = useShortcuts()
  const [draft, setDraft] = useState(note)
  const [tags, setTags] = useState(note.tags.join(', '))
  const [busy, setBusy] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [preview, setPreview] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (expanded && !preview) area.current?.focus()
  }, [expanded, preview])
  const notesList = useAtomValue(notesAtom)
  const isNew = !notesList.some((n) => n.id === note.id)
  const color = (c: NoteColor) => setDraft((d) => ({ ...d, color: c }))
  // File aggiunti in questa sessione (da cancellare se si annulla) e rimossi (da cancellare solo al salvataggio).
  const added = useRef<Attachment[]>([])
  const removed = useRef<Attachment[]>([])
  const saved = useRef(false)
  const addAttachments = (list: Attachment[]) => {
    added.current.push(...list)
    setDraft((d) => ({ ...d, attachments: [...(d.attachments ?? []), ...list] }))
  }
  const removeAttachment = (a: Attachment) => {
    setDraft((d) => ({ ...d, attachments: (d.attachments ?? []).filter((x) => x.id !== a.id) }))
    if (added.current.some((x) => x.id === a.id)) {
      added.current = added.current.filter((x) => x.id !== a.id)
      void window.desktop.attachments.remove(note.id, a.id)
    } else removed.current.push(a)
  }
  const close = () => {
    if (!saved.current) for (const a of added.current) void window.desktop.attachments.remove(note.id, a.id)
    onClose()
  }

  return (
    <Modal
      wide
      xl={expanded}
      title={isNew ? 'Nuova nota' : 'Modifica nota'}
      onClose={close}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={close}>
            Annulla
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={busy || (!draft.title.trim() && !draft.content.trim())}
            onClick={async () => {
              setBusy(true)
              saved.current = true
              for (const a of removed.current) void window.desktop.attachments.remove(note.id, a.id)
              await onSave({
                ...draft,
                title: draft.title.trim(),
                tags: [
                  ...new Set(
                    tags
                      .split(',')
                      .map((t) => t.trim().replace(/^#/, ''))
                      .filter(Boolean),
                  ),
                ],
              })
              setBusy(false)
              onClose()
            }}
          >
            Salva
          </button>
        </>
      }
    >
      <div className={expanded ? 'flex min-h-0 flex-1 flex-col' : 'space-y-4'}>
        {!expanded && (
          <Label text="Titolo">
            <input
              className={field}
              autoFocus
              maxLength={120}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="Es. Chiamare il cliente"
            />
          </Label>
        )}
        <div className={expanded ? 'flex min-h-0 flex-1 flex-col' : ''}>
          <div className="flex items-center justify-between">
            <label htmlFor="note-text" className="font-medium text-slate-400 text-xs">
              Testo (Markdown)
            </label>
            <span className="flex items-center gap-3">
              <button
                type="button"
                className="flex items-center gap-1 text-slate-400 text-xs hover:text-white"
                aria-pressed={preview}
                onClick={() => setPreview((v) => !v)}
              >
                {preview ? <Pencil size={13} /> : <Eye size={13} />}
                {preview ? 'Modifica' : 'Anteprima'}
              </button>
              <button
                type="button"
                className="flex items-center gap-1 text-slate-400 text-xs hover:text-white"
                aria-pressed={expanded}
                onClick={() => setExpanded((v) => !v)}
              >
                {expanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                {expanded ? 'Riduci' : 'Ingrandisci'}
              </button>
            </span>
          </div>
          {preview ? (
            <div
              className={`mt-1.5 overflow-auto p-3 ${expanded ? 'min-h-0 flex-1' : 'min-h-64'}`}
              style={{ background: NOTE_BG[draft.color] }}
            >
              <Markdown className="md-note">{draft.content || '*Niente da mostrare*'}</Markdown>
            </div>
          ) : (
            <>
              <MarkdownToolbar
                areaRef={area}
                value={draft.content}
                onChange={(content) => setDraft((d) => ({ ...d, content }))}
              />
              <textarea
                id="note-text"
                ref={area}
                className={`${field} mt-1.5 font-mono ${expanded ? 'min-h-0 flex-1 resize-none' : 'min-h-64 resize-y'}`}
                value={draft.content}
                onChange={(e) => setDraft({ ...draft, content: e.target.value })}
                onKeyDown={(e) => {
                  if (matchesShortcut(e, shortcuts.bold) || matchesShortcut(e, shortcuts.italic)) {
                    e.preventDefault()
                    runMarkdownAction(
                      area.current,
                      draft.content,
                      matchesShortcut(e, shortcuts.bold) ? 'bold' : 'italic',
                      (content) => setDraft((d) => ({ ...d, content })),
                    )
                  }
                }}
              />
            </>
          )}
        </div>
        {!expanded && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Label text="Scadenza">
                <input
                  type="date"
                  className={field}
                  value={draft.dueDate ?? ''}
                  onChange={(e) => setDraft({ ...draft, dueDate: e.target.value || null })}
                />
              </Label>
              <Label text="Tag (separati da virgola)">
                <input className={field} value={tags} onChange={(e) => setTags(e.target.value)} />
              </Label>
            </div>
            <AttachmentsField
              taskId={note.id}
              value={draft.attachments ?? []}
              onAdd={addAttachments}
              onRemove={removeAttachment}
            />
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2" role="group" aria-label="Colore">
                {NOTE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={NOTE_COLOR_LABEL[c]}
                    aria-pressed={draft.color === c}
                    onClick={() => color(c)}
                    className={`h-7 w-7 border-2 ${draft.color === c ? 'border-white' : 'border-transparent'}`}
                    style={{ background: NOTE_BG[c] }}
                  />
                ))}
              </div>
              <label className="flex items-center gap-2 text-slate-300 text-sm">
                <Checkbox checked={draft.pinned} onChange={(v) => setDraft({ ...draft, pinned: v })} /> Fissa
                in alto
              </label>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}

export { iconBtn }
