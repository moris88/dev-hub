import { stripAnsi } from '@shared/ansi'
import { formatDuration } from '@shared/api'
import { newSnippet } from '@shared/factories'
import type { SnippetRunResult } from '@shared/ipc'
import { matchesShortcut, shortcutLabel } from '@shared/shortcuts'
import { SNIPPET_TIMEOUTS, snippetTimeoutMs, snippetTitle, timeoutLabel } from '@shared/snippets'
import { hasTag, matchesSearch } from '@shared/tags'
import type { Snippet } from '@shared/types'
import { useAtom } from 'jotai'
import { AlignLeft, ChevronDown, ChevronRight, Copy, Eraser, Play, Plus, Square, Trash2 } from 'lucide-react'
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { CodeEditor } from '../../components/CodeEditor'
import { PromptToCode } from '../../components/PromptToCode'
import { TagFilter, TagInput, useTagFilter } from '../../components/tags'
import {
  btnPrimary,
  btnSecondary,
  confirmTrash,
  Empty,
  field,
  fieldFixed,
  iconBtn,
  ListRow,
  listBox,
  PageHeader,
  useToast,
} from '../../components/ui'
import { formatCode } from '../../lib/format-code'
import { useAutosave } from '../../lib/useAutosave'
import { useShortcuts } from '../../lib/useShortcuts'
import { focusSnippetAtom } from '../../store/atoms'
import { useSnippets } from '../../store/codeApi'

const fmtDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

interface Segment {
  stream: 'stdout' | 'stderr'
  text: string
}

interface RunState {
  runId: string
  running: boolean
  segments: Segment[]
  result: SnippetRunResult | null
}

/** Limite di tempo scelto, per questo computer. */
const TIMEOUT_KEY = 'devhub.code.timeout'
const readTimeout = (): number => {
  try {
    return snippetTimeoutMs(localStorage.getItem(TIMEOUT_KEY) ?? 30) / 1000
  } catch {
    return 30
  }
}

function statusText(run: RunState): string {
  if (run.running) return 'In esecuzione…'
  const r = run.result
  if (!r) return ''
  const time = formatDuration(r.durationMs)
  if (r.error) return `Non avviato: ${r.error}`
  if (r.timedOut) return `Fermato: tempo massimo superato (${time})`
  if (r.stopped) return `Interrotto (${time})`
  if (r.truncated) return `Fermato: troppo output (${time})`
  return `Terminato con codice ${r.exitCode} · ${time}`
}

/** Editor di uno snippet con salvataggio automatico, esecuzione con Node e output in diretta. */
function SnippetEditor({
  snippet,
  onSave,
  onDelete,
}: {
  snippet: Snippet
  onSave: (s: Snippet) => Promise<Snippet>
  onDelete: () => void
}) {
  const shortcuts = useShortcuts()
  const toast = useToast()
  const { local, update, flush } = useAutosave(snippet, onSave, () =>
    toast('error', 'Salvataggio non riuscito.'),
  )
  const [run, setRun] = useState<RunState | null>(null)
  const [outOpen, setOutOpen] = useState(true)
  const [timeout, setTimeoutSec] = useState<number>(readTimeout)
  const runId = useRef('')
  const area = useRef<HTMLTextAreaElement>(null)
  const out = useRef<HTMLPreElement>(null)

  // L'output arriva a pezzi mentre il codice gira.
  useEffect(
    () =>
      window.desktop.snippets.onOutput((e) => {
        if (e.runId !== runId.current) return
        setRun((r) => {
          if (!r) return r
          const last = r.segments.at(-1)
          const segments =
            last && last.stream === e.stream
              ? [...r.segments.slice(0, -1), { stream: e.stream, text: last.text + e.text }]
              : [...r.segments, { stream: e.stream, text: e.text }]
          return { ...r, segments }
        })
      }),
    [],
  )

  // Chiudendo lo snippet (o la sezione) un'esecuzione in corso viene fermata: niente processi orfani.
  useEffect(
    () => () => {
      if (runId.current) void window.desktop.snippets.stop(runId.current)
    },
    [],
  )

  // biome-ignore lint/correctness/useExhaustiveDependencies: l'output va in fondo a ogni nuovo pezzo
  useEffect(() => {
    const el = out.current
    if (el) el.scrollTop = el.scrollHeight
  }, [run?.segments])

  const execute = async () => {
    if (run?.running) return
    if (!local.code.trim()) {
      toast('error', 'Scrivi del codice da eseguire.')
      return
    }
    await flush()
    setOutOpen(true)
    const id = crypto.randomUUID()
    runId.current = id
    setRun({ runId: id, running: true, segments: [], result: null })
    try {
      const result = await window.desktop.snippets.run(id, local.code, timeout)
      setRun((r) => (r && r.runId === id ? { ...r, running: false, result } : r))
      notifyEnd(local.title, result)
    } catch (e) {
      const message = (e instanceof Error ? e.message : String(e)).replace(
        /^Error invoking remote method '[^']+': (Error: )?/,
        '',
      )
      setRun((r) =>
        r && r.runId === id
          ? {
              ...r,
              running: false,
              segments: [...r.segments, { stream: 'stderr', text: `${message}\n` }],
              result: { exitCode: null, timedOut: false, stopped: false, truncated: false, durationMs: 0 },
            }
          : r,
      )
    }
  }

  const stop = () => {
    if (run?.running) void window.desktop.snippets.stop(run.runId)
  }

  const format = async () => {
    if (!local.code.trim()) return
    const result = await formatCode(local.code)
    if (!result.ok) {
      toast('error', `Impossibile formattare: ${result.error}`)
      return
    }
    if (result.code !== local.code) update({ code: result.code })
    toast('success', 'Codice formattato.')
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.shiftKey && e.altKey && e.key.toLowerCase() === 'f') {
      e.preventDefault()
      void format()
      return
    }
    if (matchesShortcut(e, shortcuts.run)) {
      e.preventDefault()
      void execute()
    } else if (matchesShortcut(e, shortcuts.save)) {
      e.preventDefault()
      void flush()
    } else if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey) {
      // Il Tab inserisce due spazi invece di spostare il focus.
      e.preventDefault()
      const el = e.currentTarget
      const { selectionStart: a, selectionEnd: b } = el
      update({ code: `${local.code.slice(0, a)}  ${local.code.slice(b)}` })
      requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2))
    }
  }

  const copyOutput = async () => {
    const text = stripAnsi(run?.segments.map((s) => s.text).join('') ?? '')
    try {
      await navigator.clipboard.writeText(text)
      toast('success', 'Output copiato.')
    } catch {
      toast('error', 'Copia non riuscita.')
    }
  }

  const status = run ? statusText(run) : ''
  const failed = !!run && !run.running && !!run.result && (run.result.exitCode !== 0 || !!run.result.error)

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-slate-800 border-b p-3">
        <input
          aria-label="Titolo dello snippet"
          className={`${field} min-w-0 flex-1`}
          placeholder="Titolo (facoltativo)"
          value={local.title}
          onChange={(e) => update({ title: e.target.value })}
        />
        <TagInput
          label="Tag dello snippet"
          className="w-56"
          tags={local.tags}
          onChange={(tags) => update({ tags })}
        />
        {run?.running ? (
          <button type="button" className={btnSecondary} onClick={stop}>
            <Square size={14} /> Interrompi
          </button>
        ) : (
          <button
            type="button"
            className={btnPrimary}
            title={shortcutLabel(shortcuts.run)}
            onClick={() => void execute()}
          >
            <Play size={14} /> Esegui
          </button>
        )}
        <select
          aria-label="Limite di tempo"
          title="Dopo questo tempo l'esecuzione viene fermata"
          className={`${fieldFixed} w-36`}
          value={timeout}
          disabled={run?.running}
          onChange={(e) => {
            const sec = Number(e.target.value)
            setTimeoutSec(sec)
            try {
              localStorage.setItem(TIMEOUT_KEY, String(sec))
            } catch {
              // vale solo per questa sessione
            }
          }}
        >
          {SNIPPET_TIMEOUTS.map((s) => (
            <option key={s} value={s}>
              {timeoutLabel(s)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={btnSecondary}
          title="Formatta il codice (Maiusc+Alt+F)"
          disabled={!local.code.trim()}
          onClick={() => void format()}
        >
          <AlignLeft size={14} /> Formatta
        </button>
        <button type="button" className={btnSecondary} onClick={onDelete}>
          <Trash2 size={14} /> Elimina
        </button>
      </div>
      <PromptToCode
        placeholder="Descrivi cosa deve fare lo script, es. leggi un CSV e somma la colonna importo"
        current={local.code}
        onApply={(code) => update({ code })}
        generate={(prompt) => window.desktop.textToCode.code({ prompt, current: local.code })}
      />
      <CodeEditor
        textareaRef={area}
        value={local.code}
        onChange={(code) => update({ code })}
        onKeyDown={onKey}
        placeholder="Scrivi o incolla codice JavaScript (Node)…"
      />
      <section
        aria-label="Risultato"
        className={`flex flex-col border-slate-800 border-t ${outOpen ? 'h-2/5 min-h-32' : ''}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-slate-800 border-b px-3 py-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              className={iconBtn}
              aria-expanded={outOpen}
              aria-label={outOpen ? "Chiudi l'output" : "Apri l'output"}
              title={outOpen ? "Chiudi l'output" : "Apri l'output"}
              onClick={() => setOutOpen((o) => !o)}
            >
              {outOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </button>
            <p className={`text-sm ${failed ? 'text-red-300' : 'text-slate-400'}`} role="status">
              {status || `Output: premi Esegui (${shortcutLabel(shortcuts.run)}).`}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className={btnSecondary}
              disabled={!run || run.segments.length === 0}
              onClick={() => void copyOutput()}
            >
              <Copy size={14} /> Copia
            </button>
            <button
              type="button"
              className={btnSecondary}
              disabled={!run || run.running}
              onClick={() => setRun(null)}
            >
              <Eraser size={14} /> Pulisci
            </button>
          </div>
        </div>
        <pre
          ref={out}
          role="log"
          aria-label="Output"
          hidden={!outOpen}
          className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap wrap-break-word p-3 font-mono text-sm"
        >
          {run?.segments.map((s, i) => (
            <span key={i} className={s.stream === 'stderr' ? 'text-red-300' : undefined}>
              {stripAnsi(s.text)}
            </span>
          ))}
        </pre>
      </section>
    </>
  )
}

/** Sezione Snippets: snippet JavaScript che si incollano ed eseguono con Node, come da terminale. */
/** Notifica di sistema a fine esecuzione (anche con l'app in secondo piano). */
function notifyEnd(title: string, r: SnippetRunResult): void {
  const name = title.trim() || 'Snippet'
  const body = r.stopped
    ? 'Interrotto.'
    : r.timedOut
      ? 'Fermato: superato il limite di tempo.'
      : r.exitCode === 0
        ? `Terminato in ${formatDuration(r.durationMs)}.`
        : `Terminato con errore (codice ${r.exitCode ?? '—'}).`
  try {
    window.desktop.app.notify(`Snippet: ${name}`, body).catch(() => undefined)
  } catch {
    // notifiche non disponibili: resta l'esito nel riquadro Risultato
  }
}

export function CodeView() {
  const { snippets, save, trash } = useSnippets()
  const toast = useToast()
  const [focus, setFocus] = useAtom(focusSnippetAtom)
  const [selected, setSelected] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (focus) {
      setSelected(focus)
      setFocus(null)
    }
  }, [focus, setFocus])

  const tagFilter = useTagFilter(snippets)
  const visible = useMemo(
    () =>
      snippets.filter(
        (s) =>
          (!tagFilter.active || hasTag(s.tags, tagFilter.active)) &&
          matchesSearch(query, [s.title, s.code], s.tags),
      ),
    [snippets, query, tagFilter.active],
  )
  const current = snippets.find((s) => s.id === selected) ?? visible[0]

  const create = async () => {
    try {
      const created = await save(newSnippet())
      setSelected(created.id)
      setQuery('')
      tagFilter.clear()
    } catch {
      toast('error', 'Impossibile creare lo snippet.')
    }
  }

  const remove = async (s: Snippet) => {
    try {
      await trash(s)
      setSelected(null)
      toast('success', 'Snippet spostato nel cestino.')
    } catch {
      toast('error', 'Impossibile eliminare lo snippet.')
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <PageHeader
        title="Snippets"
        text="Scrivi o incolla JavaScript ed eseguilo con Node, come da terminale: require, async/await e import funzionano. Il codice gira sul tuo computer, con il limite di tempo scelto accanto a Esegui (30 secondi se non lo cambi)."
      >
        <button type="button" className={btnPrimary} onClick={() => void create()}>
          <Plus size={14} /> Nuovo snippet
        </button>
      </PageHeader>

      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[16rem_1fr]">
        <div className="flex min-h-0 flex-col gap-2">
          <input
            aria-label="Cerca negli snippet"
            placeholder="Cerca per testo o #tag…"
            className={field}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <TagFilter filter={tagFilter} />
          <ul aria-label="Elenco snippet" className={`min-h-0 flex-1 overflow-y-auto ${listBox}`}>
            {visible.map((s) => (
              <ListRow
                key={s.id}
                active={s.id === current?.id}
                title={snippetTitle(s)}
                subtitle={`${fmtDate(s.updatedAt)}${s.tags?.length ? ` · ${s.tags.join(', ')}` : ''}`}
                onSelect={() => setSelected(s.id)}
                onDelete={() => confirmTrash('lo snippet', snippetTitle(s), () => void remove(s))}
              />
            ))}
            {snippets.length > 0 && visible.length === 0 && (
              <li className="px-3 py-2 text-slate-500 text-sm">Nessun risultato.</li>
            )}
          </ul>
        </div>

        <article
          className="flex min-h-0 min-w-0 flex-col border border-slate-800"
          // Lavorando nell’editor l’elemento resta selezionato, anche se esce dal filtro (es. cambiando i tag).
          onFocusCapture={() => current && setSelected(current.id)}
        >
          {current ? (
            <SnippetEditor
              key={current.id}
              snippet={current}
              onSave={save}
              onDelete={() => void remove(current)}
            />
          ) : (
            <div className="p-5">
              <Empty>Nessuno snippet: creane uno con «Nuovo snippet».</Empty>
            </div>
          )}
        </article>
      </div>
    </div>
  )
}
