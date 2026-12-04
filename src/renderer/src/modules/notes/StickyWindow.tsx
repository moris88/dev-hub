import type { Note } from '@shared/types'
import { ChevronDown, ChevronUp, ListTodo, Pencil, Trash2, Type, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { askConfirm, Tag } from '../../components/ui'
import { displayTitle, NOTE_BG } from '../../store/notes'

const btn = 'p-1.5 hover:bg-black/10 disabled:opacity-40'

/**
 * Post-it sul desktop: finestra senza bordi, sempre in primo piano, con barra del titolo
 * trascinabile e pulsanti per modificare, trasformare in task, eliminare, ridurre e chiudere.
 */
export function StickyWindow({ noteId }: { noteId: string }) {
  const [note, setNote] = useState<Note | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const skipTitleSave = useRef(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const all = await window.desktop.notes.list()
    setNote(all.find((n) => n.id === noteId && !n.deletedAt) ?? null)
    setLoaded(true)
  }, [noteId])

  useEffect(() => {
    void load()
    void window.desktop.sticky.isCollapsed().then(setCollapsed)
    // Se la nota cambia altrove (finestra principale o altro post-it) si ricarica.
    return window.desktop.onNotesChanged(() => void load())
  }, [load])

  // Finché non si scrive, la bozza segue il contenuto della nota.
  useEffect(() => {
    if (!editing && note) setDraft(note.content)
  }, [note, editing])

  const bg = NOTE_BG[note?.color ?? 'sand']

  if (!loaded) return <div className="h-screen" style={{ background: NOTE_BG.sand }} />
  if (!note)
    return (
      <div
        className="flex h-screen flex-col items-center justify-center gap-2 p-3 text-center text-[#292921] text-sm"
        style={{ background: bg }}
      >
        <p>Nota non trovata.</p>
        <button type="button" onClick={() => window.close()} className="underline">
          Chiudi
        </button>
      </div>
    )

  const fail = (action: string, err: unknown) =>
    setError(`${action} non riuscito: ${err instanceof Error ? err.message : String(err)}`)
  const finishEditing = async () => {
    setEditing(false)
    if (draft === note.content) return
    try {
      setNote(await window.desktop.notes.save({ ...note, content: draft }))
      setError(null)
    } catch (err) {
      fail('Salvataggio', err)
    }
  }
  const startEditingTitle = () => {
    if (collapsed) void toggleCollapse()
    skipTitleSave.current = false
    setTitleDraft(note.title)
    setEditingTitle(true)
  }
  const finishEditingTitle = async () => {
    setEditingTitle(false)
    const title = titleDraft.trim()
    if (skipTitleSave.current || title === note.title) return
    try {
      setNote(await window.desktop.notes.save({ ...note, title }))
      setError(null)
    } catch (err) {
      fail('Salvataggio', err)
    }
  }
  const toggleCollapse = async () => setCollapsed(await window.desktop.sticky.toggleCollapse())
  const startEditing = () => {
    if (collapsed) void toggleCollapse()
    setEditing(true)
  }

  return (
    <div
      className="flex h-screen flex-col overflow-hidden border border-[#292921] text-[#292921] shadow-lg"
      style={{ background: bg }}
    >
      <header className="drag-region flex h-11 shrink-0 items-center gap-1 border-[#292921] border-b px-2">
        {editingTitle ? (
          <input
            autoFocus
            aria-label="Titolo della nota"
            value={titleDraft}
            maxLength={200}
            placeholder="Titolo (vuoto = prima riga della nota)"
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={() => void finishEditingTitle()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') {
                skipTitleSave.current = true
                e.currentTarget.blur()
              }
            }}
            className="no-drag min-w-0 flex-1 bg-black/5 px-1 font-bold text-sm outline-none"
          />
        ) : (
          <h1 className="min-w-0 flex-1 truncate font-bold text-sm">{displayTitle(note)}</h1>
        )}
        <div className="no-drag flex shrink-0 gap-0.5">
          <button
            type="button"
            className={btn}
            title="Modifica il titolo"
            aria-label="Modifica il titolo"
            onClick={startEditingTitle}
          >
            <Type size={15} />
          </button>
          <button
            type="button"
            className={btn}
            title="Modifica la nota"
            aria-label="Modifica la nota"
            onClick={startEditing}
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            className={btn}
            title={note.taskId ? 'Già trasformata in task' : 'Trasforma in task'}
            aria-label="Trasforma in task"
            disabled={Boolean(note.taskId)}
            onClick={() =>
              void window.desktop.sticky.convertToTask(note.id).catch((e) => fail('Apertura', e))
            }
          >
            <ListTodo size={15} />
          </button>
          <button
            type="button"
            className={btn}
            title="Sposta la nota nel cestino"
            aria-label="Sposta la nota nel cestino"
            onClick={() => {
              void askConfirm({
                title: 'Sposta nel cestino',
                text: `Spostare la nota «${displayTitle(note)}» nel cestino?`,
                confirmLabel: 'Sposta',
                danger: true,
              }).then((ok) => {
                if (ok)
                  void window.desktop.notes
                    .save({ ...note, deletedAt: new Date().toISOString() })
                    .catch((e) => fail('Eliminazione', e))
              })
            }}
          >
            <Trash2 size={15} />
          </button>
          <button
            type="button"
            className={btn}
            title={collapsed ? 'Espandi' : 'Riduci al solo titolo'}
            aria-label={collapsed ? 'Espandi la nota' : 'Riduci al solo titolo'}
            onClick={() => void toggleCollapse()}
          >
            {collapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          </button>
          <button
            type="button"
            className={btn}
            title="Chiudi il post-it"
            aria-label="Chiudi il post-it"
            onClick={() => window.close()}
          >
            <X size={15} />
          </button>
        </div>
      </header>
      {!collapsed && (
        <div className="flex min-h-0 flex-1 flex-col px-3 pb-3">
          {error && (
            <p role="alert" className="mb-1 text-rose-800 text-xs">
              {error}
            </p>
          )}
          {editing ? (
            <textarea
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => void finishEditing()}
              aria-label="Testo della nota"
              className="min-h-0 flex-1 resize-none bg-transparent pt-2 font-mono text-sm outline-none"
            />
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={startEditing}
              onKeyDown={(e) => e.key === 'Enter' && startEditing()}
              className="md md-note min-h-0 flex-1 cursor-text overflow-auto"
            >
              {note.content.trim() ? (
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{note.content}</ReactMarkdown>
              ) : (
                <p>Clicca per scrivere…</p>
              )}
            </div>
          )}
          {note.tags.length > 0 && (
            <footer className="mt-2 flex shrink-0 flex-wrap gap-1 text-xs">
              {note.tags.map((t) => (
                <Tag key={t} onNote>
                  #{t}
                </Tag>
              ))}
            </footer>
          )}
        </div>
      )}
    </div>
  )
}
