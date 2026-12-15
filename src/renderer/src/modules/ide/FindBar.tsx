import { buildMatcher, findMatches, replaceAll, type SearchOptions } from '@shared/ide-search'
import { ArrowDown, ArrowUp, Replace, ReplaceAll, X } from 'lucide-react'
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { field, iconBtn } from '../../components/ui'
import { SearchOptionsBar } from './SearchOptionsBar'

/** Seleziona il testo nella textarea e lo porta in vista (il focus fa scorrere fino al cursore). */
export function selectInEditor(el: HTMLTextAreaElement | null, start: number, end: number) {
  if (!el) return
  el.blur()
  el.setSelectionRange(start, end)
  el.focus()
}

/** Cerca e sostituisci nel file aperto (Ctrl+F): le sostituzioni restano nell'editor finché non si salva. */
export function FindBar({
  content,
  onReveal,
  onChange,
  onClose,
}: {
  content: string
  /** Porta la corrispondenza in vista nell'editor; il focus resta qui. */
  onReveal: (match: { start: number; end: number }) => void
  onChange: (content: string) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [opts, setOpts] = useState<SearchOptions>({
    matchCase: false,
    wholeWord: false,
    regex: false,
  })
  const [index, setIndex] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])

  const { re, error } = useMemo(() => {
    try {
      return { re: buildMatcher(query, opts), error: '' }
    } catch (e) {
      return { re: null, error: e instanceof Error ? e.message : String(e) }
    }
  }, [query, opts])
  const matches = useMemo(() => (re ? findMatches(content, re) : []), [content, re])
  const current = matches.length ? Math.min(index, matches.length - 1) : -1

  const go = (step: number) => {
    if (!matches.length) return
    const next = (current + step + matches.length) % matches.length
    setIndex(next)
    const m = matches[next]
    if (m) onReveal({ start: m.start, end: m.end })
  }

  const replaceOne = () => {
    const m = matches[current]
    if (!m || !re) return
    const piece = replaceAll(content.slice(m.start, m.end), re, replacement, opts).text
    onChange(content.slice(0, m.start) + piece + content.slice(m.end))
  }

  const replaceEvery = () => {
    if (re) onChange(replaceAll(content, re, replacement, opts).text)
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') onClose()
    else if (e.key === 'Enter') go(e.shiftKey ? -1 : 1)
  }

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-slate-800 border-b bg-slate-900 px-3 py-1.5">
      <div className="flex min-w-48 flex-1 items-center gap-1">
        <input
          ref={input}
          aria-label="Trova nel file"
          placeholder="Trova"
          className={`${field} py-1 text-xs`}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setIndex(0)
          }}
          onKeyDown={onKey}
        />
        <SearchOptionsBar value={opts} onChange={setOpts} />
      </div>
      <span className="w-20 text-slate-400 text-xs tabular-nums" role="status">
        {error ? (
          <span className="text-red-300">{error}</span>
        ) : query ? (
          `${current + 1} di ${matches.length}`
        ) : (
          ''
        )}
      </span>
      <button
        type="button"
        className={iconBtn}
        aria-label="Precedente"
        title="Precedente (Maiusc+Invio)"
        onClick={() => go(-1)}
      >
        <ArrowUp size={14} />
      </button>
      <button
        type="button"
        className={iconBtn}
        aria-label="Successivo"
        title="Successivo (Invio)"
        onClick={() => go(1)}
      >
        <ArrowDown size={14} />
      </button>
      <div className="flex min-w-48 flex-1 items-center gap-1">
        <input
          aria-label="Sostituisci con"
          placeholder="Sostituisci"
          className={`${field} py-1 text-xs`}
          value={replacement}
          onChange={(e) => setReplacement(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && onClose()}
        />
        <button
          type="button"
          className={iconBtn}
          aria-label="Sostituisci"
          title="Sostituisci questa"
          disabled={current < 0}
          onClick={replaceOne}
        >
          <Replace size={14} />
        </button>
        <button
          type="button"
          className={iconBtn}
          aria-label="Sostituisci tutto"
          title="Sostituisci tutte nel file"
          disabled={!matches.length}
          onClick={replaceEvery}
        >
          <ReplaceAll size={14} />
        </button>
      </div>
      <button
        type="button"
        className={iconBtn}
        aria-label="Chiudi la ricerca"
        title="Chiudi (Esc)"
        onClick={onClose}
      >
        <X size={14} />
      </button>
    </div>
  )
}
