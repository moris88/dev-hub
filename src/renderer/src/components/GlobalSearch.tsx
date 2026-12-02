import { isImageAttachment } from '@shared/types'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { FolderKanban, ListTodo, Paperclip, Search, Sparkles, StickyNote } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  estimatesAtom,
  focusEstimateAtom,
  focusNoteAtom,
  focusProjectAtom,
  focusTaskAtom,
  notesAtom,
  projectsAtom,
  searchOpenAtom,
  tasksAtom,
  viewAtom,
} from '../store/atoms'
import { displayTitleOf } from '../store/notes'

interface Hit {
  key: string
  group: string
  title: string
  detail?: string
  icon: typeof ListTodo
  go: () => void
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Palette Ctrl+K: cerca in task, progetti, note, stime e nomi degli allegati. */
export function GlobalSearch() {
  const [open, setOpen] = useAtom(searchOpenAtom)
  const tasks = useAtomValue(tasksAtom)
  const projects = useAtomValue(projectsAtom)
  const notes = useAtomValue(notesAtom)
  const estimates = useAtomValue(estimatesAtom)
  const setView = useSetAtom(viewAtom)
  const setFocusTask = useSetAtom(focusTaskAtom)
  const setFocusNote = useSetAtom(focusNoteAtom)
  const setFocusEstimate = useSetAtom(focusEstimateAtom)
  const setFocusProject = useSetAtom(focusProjectAtom)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setOpen])

  useEffect(() => {
    if (open) {
      setQuery('')
      setIndex(0)
      setTimeout(() => input.current?.focus(), 0)
    }
  }, [open])

  const hits = useMemo<Hit[]>(() => {
    const q = norm(query.trim())
    if (!q) return []
    const projectName = new Map(projects.map((p) => [p.id, p.name]))
    const match = (...parts: string[]) => norm(parts.join(' ')).includes(q)
    const out: Hit[] = []
    for (const t of tasks) {
      if (t.deletedAt) continue
      const files = t.attachments.filter((a) => norm(a.name).includes(q))
      if (
        match(t.title, t.description, t.tags.join(' '), t.comments.map((c) => c.text).join(' ')) ||
        files.length
      ) {
        out.push({
          key: `t-${t.id}`,
          group: 'Task',
          title: t.title,
          detail: [
            t.projectId ? projectName.get(t.projectId) : '',
            files.length ? `allegato: ${files[0]?.name}` : '',
          ]
            .filter(Boolean)
            .join(' · '),
          icon:
            files.length && !match(t.title)
              ? files[0] && isImageAttachment(files[0])
                ? Paperclip
                : Paperclip
              : ListTodo,
          go: () => {
            setFocusTask(t.id)
            setView('work')
          },
        })
      }
    }
    for (const p of projects) {
      if (!p.deletedAt && match(p.name, p.description)) {
        out.push({
          key: `p-${p.id}`,
          group: 'Progetti',
          title: p.name,
          detail: 'Mostra i task del progetto',
          icon: FolderKanban,
          go: () => {
            setFocusProject(p.id)
            setView('work')
          },
        })
      }
    }
    for (const n of notes) {
      if (!n.deletedAt && match(n.title, n.content, n.tags.join(' '))) {
        out.push({
          key: `n-${n.id}`,
          group: 'Note',
          title: displayTitleOf(n),
          detail: n.content.slice(0, 80).replace(/\s+/g, ' '),
          icon: StickyNote,
          go: () => {
            setFocusNote(n.id)
            setView('notes')
          },
        })
      }
    }
    for (const e of estimates) {
      if (!e.deletedAt && match(e.name, e.result.objective, e.input.requirements)) {
        out.push({
          key: `e-${e.id}`,
          group: 'Stime AI',
          title: e.name,
          detail: `${e.result.totalHours} h`,
          icon: Sparkles,
          go: () => {
            setFocusEstimate(e.id)
            setView('estimates')
          },
        })
      }
    }
    return out.slice(0, 30)
  }, [
    query,
    tasks,
    projects,
    notes,
    estimates,
    setFocusTask,
    setFocusNote,
    setFocusEstimate,
    setFocusProject,
    setView,
  ])

  if (!open) return null
  const choose = (hit: Hit | undefined) => {
    if (!hit) return
    setOpen(false)
    hit.go()
  }

  let lastGroup = ''
  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 p-4 pt-[12vh]"
      role="presentation"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Chiudi ricerca"
        className="absolute inset-0 cursor-default"
        onClick={() => setOpen(false)}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ricerca globale"
        className="relative flex max-h-[70vh] w-full max-w-2xl flex-col border border-slate-600 bg-slate-900 shadow-2xl"
      >
        <div className="flex items-center gap-3 border-slate-700 border-b px-4 py-3">
          <Search size={18} className="text-slate-500" />
          <input
            ref={input}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setIndex(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setOpen(false)
              else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setIndex((i) => Math.min(hits.length - 1, i + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setIndex((i) => Math.max(0, i - 1))
              } else if (e.key === 'Enter') choose(hits[index])
            }}
            placeholder="Cerca task, progetti, note, stime, allegati…"
            aria-label="Cerca"
            className="flex-1 bg-transparent text-slate-100 outline-none placeholder:text-slate-600"
          />
          <kbd className="border border-slate-700 px-1.5 text-slate-500 text-xs">Esc</kbd>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {query.trim() && hits.length === 0 && (
            <p className="px-4 py-8 text-center text-slate-500 text-sm">Nessun risultato.</p>
          )}
          {!query.trim() && (
            <p className="px-4 py-8 text-center text-slate-500 text-sm">
              Scrivi per cercare. Usa ↑ ↓ per scorrere e Invio per aprire.
            </p>
          )}
          <ul aria-label="Risultati">
            {hits.map((hit, i) => {
              const header = hit.group !== lastGroup
              lastGroup = hit.group
              return (
                <li key={hit.key} role="presentation">
                  {header && (
                    <div className="bg-slate-950/60 px-4 py-1 font-semibold text-[11px] text-slate-500 uppercase">
                      {hit.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setIndex(i)}
                    onClick={() => choose(hit)}
                    className={`flex w-full items-center gap-3 px-4 py-2 text-left ${i === index ? 'bg-slate-800' : ''}`}
                  >
                    <hit.icon size={15} className="shrink-0 text-slate-500" />
                    <span className="min-w-0 flex-1 truncate text-slate-100 text-sm">{hit.title}</span>
                    {hit.detail && (
                      <span className="max-w-[45%] truncate text-slate-500 text-xs">{hit.detail}</span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </div>
  )
}
