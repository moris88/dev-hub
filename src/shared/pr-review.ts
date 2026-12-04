/** Review di una pull request dentro l'app: dettaglio, diff per file, commenti sulle righe e invio della review. Codice puro. */

type Raw = Record<string, unknown>
const obj = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Raw) : {})
const s = (v: unknown): string => (typeof v === 'string' ? v : '')
const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const login = (v: unknown): string => s(obj(v).login) || 'sconosciuto'

export type PrFileStatus = 'added' | 'removed' | 'modified' | 'renamed' | 'other'

export interface PrReviewFile {
  path: string
  previousPath: string | null
  status: PrFileStatus
  additions: number
  deletions: number
  /** Diff unificato del file; null se GitHub non lo dà (file binario o troppo grande). */
  patch: string | null
}

export type CommentSide = 'LEFT' | 'RIGHT'

export interface PrReviewComment {
  id: number
  author: string
  body: string
  createdAt: string
  path: string
  /** Riga nel file (nuova per RIGHT, vecchia per LEFT); null se il commento non è più ancorato (outdated). */
  line: number | null
  side: CommentSide
  inReplyTo: number | null
}

export interface PrReviewDetail {
  number: number
  title: string
  body: string
  state: 'open' | 'closed' | 'merged'
  draft: boolean
  author: string
  head: string
  base: string
  /** Commit su cui si commenta. */
  headSha: string
  url: string
  files: PrReviewFile[]
  comments: PrReviewComment[]
}

export type ReviewEvent = 'COMMENT' | 'APPROVE' | 'REQUEST_CHANGES'
export const REVIEW_EVENTS: { id: ReviewEvent; label: string }[] = [
  { id: 'COMMENT', label: 'Commenta' },
  { id: 'APPROVE', label: 'Approva' },
  { id: 'REQUEST_CHANGES', label: 'Richiedi modifiche' },
]

/** Commento scritto ma non ancora inviato: parte con la review, come le «pending comments» di GitHub. */
export interface PendingComment {
  path: string
  line: number
  side: CommentSide
  body: string
}

export interface ReviewSubmitInput {
  number: number
  event: ReviewEvent
  body: string
  comments: PendingComment[]
}

export const MAX_REVIEW_COMMENTS = 100
export const MAX_COMMENT = 20_000

// ───────── Mapper ─────────

const STATUS: Record<string, PrFileStatus> = {
  added: 'added',
  removed: 'removed',
  modified: 'modified',
  changed: 'modified',
  renamed: 'renamed',
}

export function mapPrFile(raw: unknown): PrReviewFile {
  const o = obj(raw)
  return {
    path: s(o.filename),
    previousPath: s(o.previous_filename) || null,
    status: STATUS[s(o.status)] ?? 'other',
    additions: n(o.additions),
    deletions: n(o.deletions),
    patch: typeof o.patch === 'string' ? o.patch : null,
  }
}

export function mapReviewComment(raw: unknown): PrReviewComment {
  const o = obj(raw)
  return {
    id: n(o.id),
    author: login(o.user),
    body: s(o.body),
    createdAt: s(o.created_at),
    path: s(o.path),
    // GitHub mette line = null quando il commento non è più ancorato al codice (outdated).
    line: typeof o.line === 'number' ? o.line : null,
    side: o.side === 'LEFT' ? 'LEFT' : 'RIGHT',
    inReplyTo: typeof o.in_reply_to_id === 'number' ? o.in_reply_to_id : null,
  }
}

export function mapPrDetail(
  raw: unknown,
  files: PrReviewFile[],
  comments: PrReviewComment[],
): PrReviewDetail {
  const o = obj(raw)
  return {
    number: n(o.number),
    title: s(o.title),
    body: s(o.body),
    state: o.merged_at ? 'merged' : o.state === 'closed' ? 'closed' : 'open',
    draft: o.draft === true,
    author: login(o.user),
    head: s(obj(o.head).ref),
    base: s(obj(o.base).ref),
    headSha: s(obj(o.head).sha),
    url: s(o.html_url),
    files,
    comments,
  }
}

// ───────── Diff ─────────

export interface DiffLine {
  kind: 'hunk' | 'add' | 'del' | 'ctx' | 'note'
  text: string
  oldLine: number | null
  newLine: number | null
}

/** Righe del diff unificato di un file, con i numeri di riga vecchi e nuovi (serve a ancorare i commenti). */
export function parsePatch(patch: string): DiffLine[] {
  const out: DiffLine[] = []
  let oldN = 0
  let newN = 0
  for (const line of patch.split('\n')) {
    const h = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)
    if (h) {
      oldN = Number(h[1])
      newN = Number(h[2])
      out.push({ kind: 'hunk', text: line, oldLine: null, newLine: null })
    } else if (line.startsWith('\\')) {
      out.push({ kind: 'note', text: line, oldLine: null, newLine: null })
    } else if (line.startsWith('+')) {
      out.push({ kind: 'add', text: line.slice(1), oldLine: null, newLine: newN++ })
    } else if (line.startsWith('-')) {
      out.push({ kind: 'del', text: line.slice(1), oldLine: oldN++, newLine: null })
    } else if (out.length > 0 || line.startsWith(' ')) {
      out.push({ kind: 'ctx', text: line.slice(1), oldLine: oldN++, newLine: newN++ })
    }
  }
  // Una riga vuota finale del patch non è una riga di contesto.
  const last = out[out.length - 1]
  if (last?.kind === 'ctx' && last.text === '' && patch.endsWith('\n')) out.pop()
  return out
}

/** Dove si ancora un commento su una riga: lato e numero (aggiunte e contesto a destra, eliminazioni a sinistra). */
export function anchorOf(line: DiffLine): { side: CommentSide; line: number } | null {
  if (line.kind === 'del' && line.oldLine !== null) return { side: 'LEFT', line: line.oldLine }
  if ((line.kind === 'add' || line.kind === 'ctx') && line.newLine !== null)
    return { side: 'RIGHT', line: line.newLine }
  return null
}

export interface CommentThread {
  root: PrReviewComment
  replies: PrReviewComment[]
}

/** Commenti raggruppati in conversazioni (radice + risposte in ordine di data). */
export function groupThreads(comments: PrReviewComment[]): CommentThread[] {
  const byId = new Map(comments.map((c) => [c.id, c]))
  const rootOf = (c: PrReviewComment): PrReviewComment => {
    let cur = c
    for (let i = 0; i < 50 && cur.inReplyTo !== null; i++) {
      const parent = byId.get(cur.inReplyTo)
      if (!parent) break
      cur = parent
    }
    return cur
  }
  const threads = new Map<number, CommentThread>()
  for (const c of [...comments].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id)) {
    const root = rootOf(c)
    const t = threads.get(root.id) ?? { root, replies: [] }
    if (c.id !== root.id) t.replies.push(c)
    threads.set(root.id, t)
  }
  return [...threads.values()]
}

/** Conversazioni di un file ancorate a una riga e a un lato; quelle senza riga (non più valide) restano a parte. */
export function threadsFor(
  threads: CommentThread[],
  path: string,
  side: CommentSide,
  line: number,
): CommentThread[] {
  return threads.filter((t) => t.root.path === path && t.root.side === side && t.root.line === line)
}

export const orphanThreads = (threads: CommentThread[], path: string): CommentThread[] =>
  threads.filter((t) => t.root.path === path && t.root.line === null)

// ───────── Invio ─────────

export const isReviewEvent = (v: unknown): v is ReviewEvent =>
  v === 'COMMENT' || v === 'APPROVE' || v === 'REQUEST_CHANGES'

/** Controlla la review ricevuta dal renderer: l'evento, il testo e i commenti sulle righe. */
export function parseReviewInput(raw: unknown): ReviewSubmitInput {
  const o = obj(raw)
  const number = typeof o.number === 'number' && Number.isInteger(o.number) && o.number > 0 ? o.number : 0
  if (!number) throw new Error('Pull request non valida.')
  if (!isReviewEvent(o.event)) throw new Error('Scegli se commentare, approvare o richiedere modifiche.')
  const body = typeof o.body === 'string' ? o.body.trim().slice(0, MAX_COMMENT) : ''
  const list = Array.isArray(o.comments) ? o.comments : []
  if (list.length > MAX_REVIEW_COMMENTS)
    throw new Error(`Al massimo ${MAX_REVIEW_COMMENTS} commenti per review.`)
  const comments = list.map((entry): PendingComment => {
    const c = obj(entry)
    const text = typeof c.body === 'string' ? c.body.trim().slice(0, MAX_COMMENT) : ''
    const path = s(c.path)
    const line = typeof c.line === 'number' && Number.isInteger(c.line) && c.line > 0 ? c.line : 0
    if (!text || !path || !line) throw new Error('Un commento non è valido: servono file, riga e testo.')
    return { path, line, side: c.side === 'LEFT' ? 'LEFT' : 'RIGHT', body: text }
  })
  if (o.event === 'REQUEST_CHANGES' && !body && comments.length === 0)
    throw new Error('Per richiedere modifiche scrivi un commento o un riepilogo.')
  if (o.event === 'COMMENT' && !body && comments.length === 0)
    throw new Error('Scrivi un riepilogo o almeno un commento sulle righe.')
  return { number, event: o.event, body, comments }
}

/** Corpo della richiesta a GitHub per `POST /pulls/{n}/reviews`. */
export function reviewRequestBody(input: ReviewSubmitInput, headSha: string): Record<string, unknown> {
  return {
    ...(headSha ? { commit_id: headSha } : {}),
    event: input.event,
    ...(input.body ? { body: input.body } : {}),
    ...(input.comments.length
      ? { comments: input.comments.map((c) => ({ path: c.path, line: c.line, side: c.side, body: c.body })) }
      : {}),
  }
}
