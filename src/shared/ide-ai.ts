import { defaultExcludeReason } from './git-diff'

/** «Modifica con AI» nell'IDE: solo il file aperto, il risultato passa da un diff prima di entrare nell'editor. */

export type IdeAiEngine = 'api' | 'claude-code'

export const IDE_AI_MAX_CHARS = 150_000
export const IDE_AI_MAX_REQUEST = 4_000

export const IDE_AI_SYSTEM = [
  'Sei uno sviluppatore senior. Ricevi un solo file e una richiesta di modifica.',
  'Restituisci il file COMPLETO modificato, non un estratto né un diff, mantenendo stile, indentazione e a capo.',
  'Cambia solo ciò che serve alla richiesta. Non aggiungere spiegazioni nel codice se non richieste.',
  'Nel riepilogo, in italiano e in poche righe, spiega cosa hai cambiato.',
].join('\n')

/** Schema del risultato, uguale per il tool dell'API e per il `--json-schema` di Claude Code. */
export const IDE_EDIT_SCHEMA = {
  type: 'object' as const,
  properties: {
    content: { type: 'string', description: 'Il contenuto completo del file dopo la modifica.' },
    summary: { type: 'string', description: 'Riepilogo in italiano delle modifiche.' },
  },
  required: ['content', 'summary'],
}

export interface IdeAiRequest {
  root: string
  path: string
  content: string
  request: string
  engine: IdeAiEngine
}

export interface IdeEdit {
  content: string
  summary: string
}

export function ideAiPrompt(path: string, content: string, request: string): string {
  return `File: ${path}\n\nRichiesta:\n${request}\n\nContenuto attuale del file:\n<file>\n${content}\n</file>`
}

/** Valida l'input dal renderer: errori in italiano, file riservati (.env, chiavi…) rifiutati. */
export function parseIdeAiRequest(raw: unknown): IdeAiRequest {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  const req: IdeAiRequest = {
    root: str(o.root),
    path: str(o.path),
    content: str(o.content),
    request: str(o.request).trim(),
    engine: o.engine === 'claude-code' ? 'claude-code' : 'api',
  }
  if (!req.root || !req.path) throw new Error('Apri prima un file.')
  if (!req.request) throw new Error('Scrivi cosa cambiare.')
  if (req.request.length > IDE_AI_MAX_REQUEST) throw new Error('La richiesta è troppo lunga.')
  if (req.content.length > IDE_AI_MAX_CHARS)
    throw new Error(
      `Il file supera ${IDE_AI_MAX_CHARS.toLocaleString('it-IT')} caratteri: troppo grande per l’AI.`,
    )
  const reserved = defaultExcludeReason(req.path)
  if (reserved) throw new Error(`Questo file non si invia all’AI: ${reserved}.`)
  return req
}

/** Risposta dell'AI: deve contenere il file intero; un risultato vuoto su un file non vuoto è un errore. */
export function parseIdeEdit(raw: unknown, original: string): IdeEdit {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  if (typeof o.content !== 'string') throw new Error('L’AI non ha restituito il file modificato.')
  if (!o.content.trim() && original.trim()) throw new Error('L’AI ha restituito un file vuoto: riprova.')
  // Gli a capo del file originale restano quelli: l'AI tende a scrivere solo \n.
  const content = original.includes('\r\n') ? o.content.replace(/\r?\n/g, '\r\n') : o.content
  return { content, summary: typeof o.summary === 'string' ? o.summary.trim() : '' }
}
