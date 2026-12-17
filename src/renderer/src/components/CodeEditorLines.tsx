import { memo } from 'react'
import type { Tok } from '../lib/highlight'

/** A capo solo a video: le righe lunghe si spezzano senza aggiungere `\n` al testo. */
export const WRAP = 'whitespace-pre-wrap wrap-break-word'

/** Divide i token per riga logica: un token su più righe (commento, stringa) viene spezzato. */
export function tokenLines(tokens: Tok[]): Tok[][] {
  const lines: Tok[][] = [[]]
  for (const t of tokens) {
    const parts = t.text.split('\n')
    parts.forEach((text, i) => {
      if (i > 0) lines.push([])
      if (text) lines[lines.length - 1]?.push({ text, type: t.type })
    })
  }
  return lines
}

export const renderTokens = (line: Tok[]) =>
  line.map((t, i) =>
    t.type ? (
      <span key={i} className={`tok-${t.type}`}>
        {t.text}
      </span>
    ) : (
      t.text
    ),
  )

/** Firma di una riga: se non cambia, React non la ridisegna (scrivere tocca una riga sola). */
export const signature = (line: Tok[]) => line.map((t) => `${t.type ?? ''}\u0001${t.text}`).join('\u0000')

/** Numero di riga (da 1) in cui cade la posizione del cursore. */
export const lineOf = (text: string, pos: number): number => {
  let n = 1
  for (let i = 0; i < pos && i < text.length; i++) if (text.charCodeAt(i) === 10) n++
  return n
}

export const EditorLine = memo(
  function EditorLine({
    line,
    n,
    gutter,
    active,
    found,
  }: {
    line: Tok[]
    n: number
    gutter: string
    sig: string
    /** Riga dove si trova il cursore: sfondo leggero. */
    active?: boolean
    /** Riga trovata dalla ricerca nel file: evidenziata in ambra. */
    found?: boolean
  }) {
    const tone = found ? 'bg-amber-400/25' : active ? 'bg-slate-800/60' : ''
    return (
      <div className={`relative min-h-5 ${WRAP} ${tone}`}>
        <span
          className="absolute top-0 select-none pr-3 text-right text-slate-500"
          style={{ left: `calc(-1rem - ${gutter})`, width: gutter }}
        >
          {n}
        </span>
        {renderTokens(line)}
      </div>
    )
  },
  (a, b) =>
    a.sig === b.sig && a.n === b.n && a.gutter === b.gutter && a.active === b.active && a.found === b.found,
)

export const MapLine = memo(
  function MapLine({ line }: { line: Tok[]; sig: string }) {
    return <div className="min-h-5">{renderTokens(line)}</div>
  },
  (a, b) => a.sig === b.sig,
)
