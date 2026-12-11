import { cleanTags } from './tags'
import type { Snippet } from './types'

/** Tempo massimo di esecuzione di uno snippet. */
export const SNIPPET_TIMEOUT_MS = 30_000

/** Limiti di tempo selezionabili in Codice (secondi); 0 = nessun limite. */
export const SNIPPET_TIMEOUTS = [30, 60, 300, 900, 3600, 0] as const

/** Limite valido in millisecondi: solo i valori dell'elenco, altrimenti 30 s. 0 = nessun limite. */
export function snippetTimeoutMs(sec: unknown): number {
  const n = Number(sec)
  return (SNIPPET_TIMEOUTS as readonly number[]).includes(n) ? n * 1000 : SNIPPET_TIMEOUT_MS
}

export const timeoutLabel = (sec: number): string =>
  sec === 0 ? 'Nessun limite' : sec < 60 ? `${sec} secondi` : sec < 3600 ? `${sec / 60} min` : '1 ora'
/** Output massimo (caratteri) prima di interrompere lo snippet. */
export const SNIPPET_MAX_OUTPUT = 1_000_000
export const SNIPPET_MAX_CODE = 500_000

/**
 * Come per `node file.js`: di base CommonJS (require, module.exports). Se il codice usa `import`/`export`
 * o `await` a livello principale (riga non indentata) viene eseguito come modulo ES.
 */
export function needsEsm(code: string): boolean {
  return (
    /^\s*(import\s[^(]|import\s*\{|import\s*\*|export\s)/m.test(code) ||
    /^(?:(?:const|let|var)\s+[\w{}[\],\s:]+=\s*)?await\b/m.test(code)
  )
}

const firstLine = (text: string, max = 50): string => {
  const line = text.split('\n').find((l) => l.trim()) ?? ''
  return line.trim().length > max ? `${line.trim().slice(0, max - 1)}…` : line.trim()
}

export const snippetTitle = (s: Pick<Snippet, 'title' | 'code'>): string =>
  s.title.trim() || firstLine(s.code) || 'Snippet senza titolo'

/** File vecchi o modificati a mano: i campi mancanti o di tipo sbagliato tornano ai valori predefiniti. */
export function normalizeSnippet(raw: Partial<Snippet>): Snippet {
  const text = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback)
  const created = text(raw.createdAt, new Date(0).toISOString())
  return {
    id: text(raw.id, ''),
    title: text(raw.title, ''),
    tags: cleanTags(raw.tags),
    code: text(raw.code, '').slice(0, SNIPPET_MAX_CODE),
    createdAt: created,
    updatedAt: text(raw.updatedAt, created),
    deletedAt: typeof raw.deletedAt === 'string' ? raw.deletedAt : null,
  }
}
