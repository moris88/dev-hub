/** Traduci e Chiedi all'AI dal tasto destro: richieste, prompt e risposte. Codice puro. */
import { type AiEngine, parseAiEngine } from './ai-engine'

export type AssistKind = 'translate' | 'ask'

export const ASSIST_MAX_TEXT = 20_000
export const ASSIST_MAX_PROMPT = 8_000

export const ASSIST_LANGUAGES = [
  'Italiano',
  'Inglese',
  'Spagnolo',
  'Francese',
  'Tedesco',
  'Portoghese',
  'Olandese',
  'Polacco',
  'Rumeno',
  'Russo',
  'Cinese',
  'Giapponese',
  'Arabo',
] as const

export interface AssistRequest {
  kind: AssistKind
  engine: AiEngine
  /** Testo da tradurre, oppure la domanda. */
  text: string
  /** Solo per la traduzione. */
  language: string
}

/** Valida ciò che arriva dal renderer. */
export function parseAssistRequest(raw: unknown): AssistRequest {
  const r = (raw ?? {}) as Record<string, unknown>
  const kind: AssistKind = r.kind === 'ask' ? 'ask' : 'translate'
  const text = typeof r.text === 'string' ? r.text.trim() : ''
  if (!text) throw new Error(kind === 'ask' ? 'Scrivi una domanda.' : 'Non c’è testo da tradurre.')
  const max = kind === 'ask' ? ASSIST_MAX_PROMPT : ASSIST_MAX_TEXT
  if (text.length > max)
    throw new Error(`Testo troppo lungo: massimo ${max.toLocaleString('it-IT')} caratteri.`)
  const language = typeof r.language === 'string' ? r.language : ''
  if (kind === 'translate' && !(ASSIST_LANGUAGES as readonly string[]).includes(language))
    throw new Error('Lingua non valida.')
  return { kind, engine: parseAiEngine(r.engine), text, language }
}

export const TRANSLATE_SYSTEM =
  'Sei un traduttore professionista. Traduci fedelmente il testo nella lingua richiesta, mantenendo tono, formattazione, a capo, codice e nomi propri. Non aggiungere commenti né spiegazioni.'

export const ASK_SYSTEM =
  'Sei un assistente per uno sviluppatore. Rispondi in italiano, in modo chiaro e conciso, usando Markdown semplice quando aiuta (elenchi, blocchi di codice).'

export const TRANSLATE_TOOL = {
  name: 'submit_translation',
  description: 'Restituisci solo il testo tradotto.',
  input_schema: {
    type: 'object' as const,
    properties: { translation: { type: 'string', description: 'Il testo tradotto' } },
    required: ['translation'],
  },
}

export const ASK_TOOL = {
  name: 'submit_answer',
  description: 'Restituisci la risposta alla domanda.',
  input_schema: {
    type: 'object' as const,
    properties: { answer: { type: 'string', description: 'La risposta, in Markdown semplice' } },
    required: ['answer'],
  },
}

export const assistPrompt = (req: AssistRequest): string =>
  req.kind === 'translate' ? `Traduci in ${req.language} questo testo:\n\n${req.text}` : req.text

/** Testo della risposta dal risultato del tool; vuoto = errore. */
export function parseAssistOutput(kind: AssistKind, input: unknown): string {
  const o = (input ?? {}) as Record<string, unknown>
  const value = kind === 'translate' ? o.translation : o.answer
  if (typeof value !== 'string' || !value.trim())
    throw new Error('L’AI non ha restituito una risposta: riprova.')
  return value.trim()
}
