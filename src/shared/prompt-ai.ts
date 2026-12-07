// Prompt di sistema, schemi dei tool e lettura delle risposte del generatore e del miglioramento. Testata.
import { cleanVariableList, PROMPT_KIND_LABEL, PROMPT_TEXT_MAX, PROMPT_TITLE_MAX } from './prompts'
import type { PromptKind } from './types'

export const PROMPT_MAX_QUESTIONS = 3
export const PROMPT_RUN_MAX_TOKENS = 4096

export const PROMPT_GEN_SYSTEM = `Scrivi prompt efficaci per Claude, in italiano.
Il prompt che produci deve essere specifico per l'obiettivo dato: né lungo né generico.
Struttura il prompt con sezioni separate da tag XML, tra queste solo quelle utili:
<ruolo>, <contesto>, <compito>, <vincoli>, <formato_uscita>.
Usa i segnaposto {{nome}} per le parti che cambiano a ogni uso (lettere, cifre e trattino basso);
ogni segnaposto va elencato in "variables". Non scrivere nomi di modelli.`

export const PROMPT_QUESTIONS_SYSTEM = `Decidi se servono domande di chiarimento per scrivere un buon prompt.
Se l'obiettivo è già chiaro, restituisci una lista vuota.
Altrimenti restituisci al massimo ${PROMPT_MAX_QUESTIONS} domande brevi e indispensabili, in italiano.`

export const PROMPT_IMPROVE_SYSTEM = `Migliora un prompt esistente secondo l'indicazione data, in italiano.
Mantieni i segnaposto {{nome}} già presenti, salvo che l'indicazione chieda di cambiarli.
Restituisci il testo completo del prompt migliorato e l'elenco delle sue variabili.`

const str = (description: string) => ({ type: 'string' as const, description })
const strings = (description: string) => ({
  type: 'array' as const,
  items: { type: 'string' as const },
  description,
})

export const QUESTIONS_TOOL = {
  name: 'submit_prompt_questions',
  description: 'Consegna le domande di chiarimento, oppure una lista vuota se non servono.',
  input_schema: {
    type: 'object' as const,
    properties: { questions: strings(`Al massimo ${PROMPT_MAX_QUESTIONS} domande.`) },
    required: ['questions'],
  },
}

export const DRAFT_TOOL = {
  name: 'submit_prompt',
  description: 'Consegna il prompt completo, con titolo e variabili.',
  input_schema: {
    type: 'object' as const,
    properties: {
      title: str('Titolo breve (massimo 8 parole)'),
      text: str('Testo completo del prompt, con sezioni XML e segnaposto {{nome}}'),
      variables: strings('Nomi dei segnaposto usati nel testo'),
    },
    required: ['title', 'text', 'variables'],
  },
}

export const IMPROVE_TOOL = {
  name: 'submit_prompt_improve',
  description: 'Consegna il testo migliorato del prompt e le sue variabili.',
  input_schema: {
    type: 'object' as const,
    properties: {
      text: str('Testo completo del prompt migliorato'),
      variables: strings('Nomi dei segnaposto usati nel testo'),
    },
    required: ['text', 'variables'],
  },
}

const obj = (raw: unknown): Record<string, unknown> =>
  raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}

export function parseQuestions(raw: unknown): string[] {
  const list = Array.isArray(obj(raw).questions) ? (obj(raw).questions as unknown[]) : []
  return list
    .filter((q): q is string => typeof q === 'string')
    .map((q) => q.trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, PROMPT_MAX_QUESTIONS)
}

const readText = (raw: unknown): string => {
  const text = typeof obj(raw).text === 'string' ? (obj(raw).text as string).trim() : ''
  if (!text) throw new Error("L'AI non ha restituito il testo del prompt: riprova.")
  if (text.length > PROMPT_TEXT_MAX)
    throw new Error('Il prompt generato è troppo lungo: chiedi una versione più breve.')
  return text
}

export function parseDraft(raw: unknown): { title: string; text: string; variables: string[] } {
  const title =
    typeof obj(raw).title === 'string' ? (obj(raw).title as string).trim().slice(0, PROMPT_TITLE_MAX) : ''
  return { title, text: readText(raw), variables: cleanVariableList(obj(raw).variables) }
}

export function parseImproved(raw: unknown): { text: string; variables: string[] } {
  return { text: readText(raw), variables: cleanVariableList(obj(raw).variables) }
}

export function generateUserPrompt(input: {
  kind: PromptKind
  goal: string
  answers?: { question: string; answer: string }[]
}): string {
  const parts = [
    `Tipo di prompt: ${PROMPT_KIND_LABEL[input.kind]}`,
    `<obiettivo>\n${input.goal.trim()}\n</obiettivo>`,
  ]
  if (input.answers?.length) {
    parts.push(
      `<chiarimenti>\n${input.answers.map((a) => `Domanda: ${a.question}\nRisposta: ${a.answer.trim()}`).join('\n\n')}\n</chiarimenti>`,
    )
  }
  return parts.join('\n\n')
}

export function improveUserPrompt(input: { text: string; feedback: string }): string {
  return `<prompt_attuale>\n${input.text}\n</prompt_attuale>\n\n<indicazione>\n${input.feedback.trim()}\n</indicazione>`
}

/** Esito di un passo del generatore: domande (se servono) oppure il prompt pronto. */
export type PromptStep =
  | { kind: 'questions'; questions: string[] }
  | { kind: 'draft'; title: string; text: string; variables: string[] }

export interface PromptRunResult {
  text: string
  model: string
  inputTokens: number
  outputTokens: number
}

export type PromptContextSource = 'task' | 'document' | 'note' | 'diff'

export interface PromptContextResult {
  text: string
  /** File del diff lasciati fuori (esclusi per regola o per un possibile segreto), con il motivo. */
  excluded: string[]
  /** Dati oscurati per tipo, come nelle email. */
  redactions: Record<string, number>
  truncated: boolean
}
