import { splitMatches } from '@shared/transcript-search'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'
import { btnSecondary, field, SectionTitle } from '../../components/ui'

/** Testo completo di un PDF: altezza fissa con scorrimento, ricerca di una parola e pulsante per nasconderlo. */
export function TranscriptText({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const empty = !text
  const { parts, count } = splitMatches(text, query)

  return (
    <section aria-label="Testo della trascrizione" className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <SectionTitle>Testo della trascrizione</SectionTitle>
        <button
          type="button"
          className={btnSecondary}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
          {open ? 'Nascondi testo' : 'Mostra testo'}
        </button>
      </div>
      {open && !empty && (
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            className={`${field} max-w-sm`}
            aria-label="Cerca nel testo della trascrizione"
            placeholder="Cerca una parola nel testo…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query.trim() && (
            <span className="text-slate-400 text-sm">
              {count === 0
                ? 'Nessuna corrispondenza'
                : `${count} ${count === 1 ? 'corrispondenza' : 'corrispondenze'}`}
            </span>
          )}
        </div>
      )}
      {open && (
        <pre className="h-96 overflow-y-auto whitespace-pre-wrap border border-slate-800 bg-canvas p-3 text-sm leading-relaxed">
          {empty
            ? 'Nessun testo da mostrare.'
            : parts.map((part, index) =>
                part.match ? (
                  <mark key={index} className="bg-emerald-400 text-on-accent">
                    {part.text}
                  </mark>
                ) : (
                  <span key={index}>{part.text}</span>
                ),
              )}
        </pre>
      )}
    </section>
  )
}
