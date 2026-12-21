/**
 * Presentazioni da Markdown (puro, senza moduli Node: lo usa anche la SPA).
 *
 * Regole: una slide finisce alla riga `---` (fuori dai blocchi di codice). Le note del relatore
 * stanno dopo il marcatore `<!-- notes -->`, fino alla slide successiva. Un front matter iniziale
 * (righe `chiave: valore` tra due `---`) non è una slide.
 */

/** Riga che separa due slide. */
const SEPARATOR = /^---\s*$/
/** Marcatore delle note del relatore: invisibile agli altri renderer Markdown. */
export const NOTES_MARKER = '<!-- notes -->'
/** Commento HTML: nelle slide diventa nota del relatore (convenzione di Slidev). */
const COMMENT = /<!--([\s\S]*?)-->/g
const FENCE = /^\s*(```|~~~)/
/** Riga `chiave: valore` del frontmatter; le righe indentate (figli di `fonts:`) sono ammesse. */
const FRONT_KEY = /^\s*[A-Za-z][\w-]*\s*:/
/** Chiavi di frontmatter per slide che influiscono sul rendering (le altre restano testo). */
const SLIDE_META_KEYS = /^(layout|class|transition|background|hide|clicks)\s*:/
/** Il front matter, se c'è, non va oltre queste righe. */
const FRONT_MAX_LINES = 40

export interface Slide {
  /** Posizione della slide, da 0. */
  index: number
  /** Markdown della slide, senza le note. */
  markdown: string
  /** Note del relatore (commenti `<!-- -->` e testo dopo `<!-- notes -->`). */
  notes: string
  /** Layout richiesto (es. `cover`, `center`, `end`), se c'è. */
  layout: string | null
  /** Prima riga della slide nel file originale (da 0). */
  startLine: number
}

/** Valori `chiave: valore` del front matter, a partire dalla riga 0; vuoto se non c'è. */
function frontMatter(lines: string[]): { end: number; values: Record<string, string> } {
  const values: Record<string, string> = {}
  if (lines[0]?.trim() !== '---') return { end: 0, values }
  const last = Math.min(lines.length, FRONT_MAX_LINES)
  for (let i = 1; i < last; i++) {
    const line = lines[i] ?? ''
    if (line.trim() === '---') return { end: i + 1, values }
    if (line.trim() === '') continue
    if (!FRONT_KEY.test(line)) return { end: 0, values: {} }
    const at = line.indexOf(':')
    values[line.slice(0, at).trim()] = line
      .slice(at + 1)
      .trim()
      .replace(/^["']|["']$/g, '')
  }
  return { end: 0, values: {} }
}

/**
 * Frontmatter di una singola slide (`---` / `layout: cover` / `---`): vale per la slide successiva.
 * Restituisce null se il gruppo contiene altro testo, così una slide scritta con `Obiettivo: …` resta una slide.
 */
function slideMeta(lines: string[]): Record<string, string> | null {
  const filled = lines.filter((line) => line.trim() !== '')
  if (filled.length === 0 || !filled.every((line) => SLIDE_META_KEYS.test(line))) return null
  const values: Record<string, string> = {}
  for (const line of filled) {
    const at = line.indexOf(':')
    values[line.slice(0, at).trim()] = line
      .slice(at + 1)
      .trim()
      .replace(/^["']|["']$/g, '')
  }
  return values
}

/** Toglie i commenti HTML dal testo, fuori dai blocchi di codice, e li restituisce come note. */
function stripComments(text: string): { markdown: string; notes: string[] } {
  const notes: string[] = []
  const out: string[] = []
  let buffer: string[] = []
  let fence: string | null = null
  const flush = () => {
    if (buffer.length === 0) return
    const text = buffer.join('\n')
    const cleaned = text.replace(COMMENT, (_match, inner: string) => {
      const note = inner.trim()
      if (note) notes.push(note)
      return ''
    })
    // Dove c'era un commento restano righe vuote in più: si riducono, il resto del testo non cambia.
    // Il separatore tra segmenti aggiunge già un a capo: la coda ne tiene uno solo.
    out.push(cleaned === text ? text : cleaned.replace(/\n{3,}/g, '\n\n').replace(/\n{2,}$/, '\n'))
    buffer = []
  }
  for (const line of text.split('\n')) {
    const mark = FENCE.exec(line)?.[1]
    if (fence === null && mark) {
      flush()
      fence = mark
      out.push(line)
    } else if (fence !== null) {
      out.push(line)
      if (mark === fence) fence = null
    } else {
      buffer.push(line)
    }
  }
  flush()
  return { markdown: out.join('\n').trim(), notes }
}

/** Divide il Markdown in slide. Un file senza contenuto dà un elenco vuoto. */
export function splitSlides(source: string): Slide[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const deck = frontMatter(lines)
  const start = deck.end

  const groups: { from: number; lines: string[] }[] = []
  let current: { from: number; lines: string[] } = { from: start, lines: [] }
  let fence: string | null = null
  for (let i = start; i < lines.length; i++) {
    const line = lines[i] ?? ''
    const mark = FENCE.exec(line)?.[1]
    if (mark) {
      if (fence === null) fence = mark
      else if (fence === mark) fence = null
    }
    if (fence === null && SEPARATOR.test(line)) {
      groups.push(current)
      current = { from: i + 1, lines: [] }
      continue
    }
    current.lines.push(line)
  }
  groups.push(current)

  const slides: Slide[] = []
  // Il layout del frontmatter del deck vale per la prima slide.
  let pendingLayout: string | null = deck.values.layout ?? null
  for (const group of groups) {
    const meta = slideMeta(group.lines)
    if (meta) {
      pendingLayout = meta.layout ?? null
      continue
    }
    const at = group.lines.findIndex((line) => line.trim() === NOTES_MARKER)
    const body = at === -1 ? group.lines : group.lines.slice(0, at)
    const afterMarker =
      at === -1
        ? ''
        : group.lines
            .slice(at + 1)
            .filter((line) => line.trim() !== NOTES_MARKER)
            .join('\n')
            .trim()
    const stripped = stripComments(body.join('\n'))
    const notes = [...stripped.notes, afterMarker].filter((note) => note !== '').join('\n\n')
    const markdown = stripped.markdown
    if (!markdown && !notes) continue
    slides.push({ index: slides.length, markdown, notes, layout: pendingLayout, startLine: group.from })
    pendingLayout = null
  }
  return slides
}

/** Indice della slide che contiene la riga `line` (da 0) del file: serve a partire dal cursore. */
export function slideAtLine(slides: Slide[], line: number): number {
  let found = 0
  for (const slide of slides) {
    if (slide.startLine <= line) found = slide.index
    else break
  }
  return found
}

/** Titolo della presentazione: il primo titolo del file, altrimenti il nome del file. */
export function deckTitle(source: string, fallback: string): string {
  for (const line of source.split(/\r?\n/)) {
    const match = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line)
    if (match?.[1]) return match[1]
  }
  return fallback
}

/** Sessione di presentazione: il file, la slide corrente e l'id usato dalle finestre. */
export interface SlideSessionState {
  id: string
  /** Cartella di lavoro (assoluta) che contiene il file. */
  root: string
  /** Percorso del file .md dentro la cartella. */
  rel: string
  /** Slide mostrata da tutte le finestre della sessione (da 0). */
  index: number
}

/** Commento del team su una slide: vive nei dati dell'app, non nel file .md. */
export interface SlideComment {
  id: string
  /** Slide commentata (da 0). */
  slide: number
  text: string
  author: string
  createdAt: string
  resolved: boolean
}

export const SLIDE_COMMENT_MAX = 1000
export const SLIDE_AUTHOR_MAX = 60

/** Dati di un nuovo commento, come li manda la finestra dei commenti. */
export interface SlideCommentInput {
  slide: number
  text: string
  author: string
}

/** Nome del file per una presentazione nuova: dall'argomento, in minuscolo e senza accenti. */
export function slideFileName(topic: string): string {
  const slug = topic
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `${slug || 'presentazione'}.md`
}
