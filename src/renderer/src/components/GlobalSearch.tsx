import { requestTitle } from '@shared/api'
import { docTitle } from '@shared/documents'
import { emailTitle } from '@shared/email/titles'
import { promptTitle } from '@shared/prompts'
import { DEFAULT_SHORTCUTS, matchesShortcut } from '@shared/shortcuts'
import { snippetTitle } from '@shared/snippets'
import { isImageAttachment } from '@shared/types'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import {
  FileText,
  FolderKanban,
  Globe,
  ListTodo,
  Mail,
  Paperclip,
  Search,
  Sparkles,
  SquareTerminal,
  StickyNote,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  docsAtom,
  emailsAtom,
  estimatesAtom,
  focusDocAtom,
  focusEmailAtom,
  focusEstimateAtom,
  focusNoteAtom,
  focusProjectAtom,
  focusPromptAtom,
  focusRequestAtom,
  focusSnippetAtom,
  focusTaskAtom,
  notesAtom,
  projectsAtom,
  promptsAtom,
  requestsAtom,
  searchOpenAtom,
  settingsAtom,
  snippetsAtom,
  tasksAtom,
  viewAtom,
} from '../store/atoms'
import { displayTitleOf } from '../store/notes'
import { type Hit, norm } from './searchTypes'
import { useCodeHits } from './useCodeHits'
import { useCommandHits } from './useCommandHits'
import { useExtraHits } from './useExtraHits'

/** Palette Ctrl+K: cerca in tutti i dati dell'app; con «/» esegue i comandi. */
export function GlobalSearch() {
  const [open, setOpen] = useAtom(searchOpenAtom)
  const searchShortcut = useAtomValue(settingsAtom).shortcuts?.search ?? DEFAULT_SHORTCUTS.search
  const tasks = useAtomValue(tasksAtom)
  const projects = useAtomValue(projectsAtom)
  const notes = useAtomValue(notesAtom)
  const docs = useAtomValue(docsAtom)
  const emails = useAtomValue(emailsAtom)
  const setFocusEmail = useSetAtom(focusEmailAtom)
  const setFocusDoc = useSetAtom(focusDocAtom)
  const snippets = useAtomValue(snippetsAtom)
  const prompts = useAtomValue(promptsAtom)
  const setFocusPrompt = useSetAtom(focusPromptAtom)
  const requests = useAtomValue(requestsAtom)
  const setFocusSnippet = useSetAtom(focusSnippetAtom)
  const setFocusRequest = useSetAtom(focusRequestAtom)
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
      if (matchesShortcut(e, searchShortcut)) {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setOpen, searchShortcut])

  useEffect(() => {
    if (open) {
      setQuery('')
      setIndex(0)
      setTimeout(() => input.current?.focus(), 0)
    }
  }, [open])

  const commandHits = useCommandHits(query)
  const extraHits = useExtraHits(query, open)
  const codeHits = useCodeHits(query, open)
  const dataHits = useMemo<Hit[]>(() => {
    const q = norm(query.trim())
    if (!q || q.startsWith('/')) return []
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
    for (const d of docs) {
      if (!d.deletedAt && match(d.title, d.content, d.tags.join(' '))) {
        out.push({
          key: `d-${d.id}`,
          group: 'Documenti',
          title: docTitle(d),
          detail: d.content.slice(0, 80).replace(/\s+/g, ' '),
          icon: FileText,
          go: () => {
            setFocusDoc(d.id)
            setView('docs')
          },
        })
      }
    }
    for (const m of emails) {
      if (!m.deletedAt && match(m.title, m.subject, m.context, m.draft, m.result, m.tags?.join(' ') ?? '')) {
        out.push({
          key: `m-${m.id}`,
          group: 'Email',
          title: emailTitle(m),
          detail: (m.subject || m.context).slice(0, 80).replace(/\s+/g, ' '),
          icon: Mail,
          go: () => {
            setFocusEmail(m.id)
            setView('email')
          },
        })
      }
    }
    for (const pr of prompts) {
      if (!pr.deletedAt && match(promptTitle(pr), pr.text, pr.tags.join(' '))) {
        out.push({
          key: `p-${pr.id}`,
          group: 'Prompt',
          title: promptTitle(pr),
          detail: pr.text.slice(0, 80).replace(/\s+/g, ' '),
          icon: Sparkles,
          go: () => {
            setFocusPrompt(pr.id)
            setView('prompts')
          },
        })
      }
    }
    for (const s of snippets) {
      if (!s.deletedAt && match(s.title, s.code, s.tags?.join(' ') ?? '')) {
        out.push({
          key: `c-${s.id}`,
          group: 'Snippets',
          title: snippetTitle(s),
          detail: s.code.slice(0, 80).replace(/\s+/g, ' '),
          icon: SquareTerminal,
          go: () => {
            setFocusSnippet(s.id)
            setView('code')
          },
        })
      }
    }
    for (const r of requests) {
      if (!r.deletedAt && match(r.title, r.url, r.tags?.join(' ') ?? '')) {
        out.push({
          key: `r-${r.id}`,
          group: 'API',
          title: requestTitle({ ...r, title: r.title || r.url }),
          detail: `${r.method} ${r.url}`.slice(0, 80),
          icon: Globe,
          go: () => {
            setFocusRequest(r.id)
            setView('api')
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
    docs,
    emails,
    snippets,
    prompts,
    requests,
    setFocusPrompt,
    setFocusSnippet,
    setFocusRequest,
    setFocusEmail,
    estimates,
    setFocusDoc,
    setFocusTask,
    setFocusNote,
    setFocusEstimate,
    setFocusProject,
    setView,
  ])

  const isCommand = query.trimStart().startsWith('/')
  const hits = isCommand ? commandHits : [...dataHits, ...codeHits, ...extraHits]

  if (!open) return null
  const choose = (hit: Hit | undefined) => {
    if (!hit) return
    if (hit.fill !== undefined) {
      setQuery(hit.fill)
      setIndex(0)
      input.current?.focus()
      return
    }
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
            placeholder="Cerca in tutta l’app, oppure / per i comandi…"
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
              Scrivi per cercare in tutta l’app, oppure «/» per i comandi (es. /task, /apri git, /timer 25).
              Usa ↑ ↓ per scorrere e Invio per aprire.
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
