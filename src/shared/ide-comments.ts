/** Commenti con marcatore (TODO, FIXME…) raccolti dall'IDE: logica pura, senza accesso al disco. */

export const COMMENT_TAGS = ['TODO', 'FIXME', 'BUG', 'HACK', 'NOTE', 'XXX', 'OPTIMIZE'] as const
export type CommentTag = (typeof COMMENT_TAGS)[number]

/** Ricerca nei file: il marcatore deve seguire l'inizio di un commento (//, #, /*, *, <!--, --). */
export const COMMENT_QUERY = String.raw`(//|#|/\*|\*|<!--|--)\s*(TODO|FIXME|BUG|HACK|NOTE|XXX|OPTIMIZE)\b`

const LINE_RE =
  /(?:\/\/|#|\/\*|\*|<!--|--)\s*(TODO|FIXME|BUG|HACK|NOTE|XXX|OPTIMIZE)\b:?\s*(.*?)\s*(?:\*\/|-->)?\s*$/

export interface CommentItem {
  path: string
  /** Riga (da 1) del commento. */
  line: number
  tag: CommentTag
  /** Testo dopo il marcatore, senza i delimitatori del commento. */
  text: string
  /** Riga intera del file, come appare nell'editor. */
  source: string
}

const isTag = (v: string): v is CommentTag => (COMMENT_TAGS as readonly string[]).includes(v)

/** Marcatore e testo di una riga; null se la riga non ha un commento marcato. */
export function parseCommentLine(source: string): { tag: CommentTag; text: string } | null {
  const m = LINE_RE.exec(source)
  const tag = m?.[1]
  if (!m || !tag || !isTag(tag)) return null
  return { tag, text: (m[2] ?? '').trim() }
}

/** Gruppi non vuoti, nell'ordine di COMMENT_TAGS; dentro ogni gruppo l'ordine dei file resta. */
export function groupComments<T extends CommentItem>(items: T[]): { tag: CommentTag; items: T[] }[] {
  return COMMENT_TAGS.map((tag) => ({
    tag,
    items: items.filter((i) => i.tag === tag),
  })).filter((g) => g.items.length > 0)
}

/** Titolo proposto per la issue (GitHub accetta fino a 256 caratteri). */
export function commentIssueTitle(item: CommentItem): string {
  const base = item.text || `Commento in ${item.path}`
  return `[${item.tag}] ${base}`.slice(0, 200)
}

/** Corpo proposto per la issue: dove si trova il commento e la riga del codice. */
export function commentIssueBody(item: CommentItem): string {
  return [
    `Commento \`${item.tag}\` in \`${item.path}\`, riga ${item.line}:`,
    '',
    '```',
    item.source.trim(),
    '```',
  ].join('\n')
}
