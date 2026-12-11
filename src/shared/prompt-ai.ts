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

export const PROMPT_CHECK_SYSTEM = `Controlla la qualità di un prompt per Claude e dai consigli concreti, in italiano.
Valuta: chiarezza del compito, contesto sufficiente, vincoli, formato di uscita, struttura,
uso dei segnaposto {{nome}}, ambiguità e contraddizioni. Non riscrivere il prompt:
per ogni problema indica dove si trova e come sistemarlo. Se il prompt è già buono, dillo e restituisci pochi consigli.`

export const PROMPT_REGENERATE_SYSTEM = `Riscrivi da capo un prompt esistente per Claude, in italiano, rendendolo più efficace.
Mantieni lo stesso obiettivo e gli stessi segnaposto {{nome}}. Usa sezioni XML utili tra
<ruolo>, <contesto>, <compito>, <vincoli>, <formato_uscita>. Non scrivere nomi di modelli.
Restituisci il testo completo e l'elenco delle variabili.`

export const PROMPT_CHECK_LEVELS = ['alta', 'media', 'bassa'] as const
export type PromptCheckLevel = (typeof PROMPT_CHECK_LEVELS)[number]

export interface PromptCheckItem {
  level: PromptCheckLevel
  problem: string
  suggestion: string
}

export interface PromptCheckResult {
  /** Voto da 1 a 10. */
  score: number
  summary: string
  items: PromptCheckItem[]
}

export const CHECK_TOOL = {
  name: 'submit_prompt_check',
  description: 'Consegna la valutazione del prompt con i consigli per sistemarlo.',
  input_schema: {
    type: 'object' as const,
    properties: {
      score: { type: 'integer' as const, description: 'Voto complessivo da 1 a 10' },
      summary: str('Giudizio in una o due frasi'),
      items: {
        type: 'array' as const,
        description: 'Al massimo 8 problemi, dal più importante',
        items: {
          type: 'object' as const,
          properties: {
            level: { type: 'string' as const, enum: [...PROMPT_CHECK_LEVELS] },
            problem: str('Il problema e dove si trova'),
            suggestion: str('Come sistemarlo, in concreto'),
          },
          required: ['level', 'problem', 'suggestion'],
        },
      },
    },
    required: ['score', 'summary', 'items'],
  },
}

export function parseCheck(raw: unknown): PromptCheckResult {
  const o = obj(raw)
  const summary = typeof o.summary === 'string' ? o.summary.trim().slice(0, 600) : ''
  if (!summary) throw new Error("L'AI non ha restituito la valutazione: riprova.")
  const n = typeof o.score === 'number' && Number.isFinite(o.score) ? Math.round(o.score) : 0
  const items = (Array.isArray(o.items) ? o.items : [])
    .map(obj)
    .map((i) => ({
      level: (PROMPT_CHECK_LEVELS as readonly unknown[]).includes(i.level)
        ? (i.level as PromptCheckLevel)
        : 'media',
      problem: typeof i.problem === 'string' ? i.problem.trim().slice(0, 500) : '',
      suggestion: typeof i.suggestion === 'string' ? i.suggestion.trim().slice(0, 800) : '',
    }))
    .filter((i) => i.problem && i.suggestion)
    .slice(0, 8)
  return { score: Math.min(10, Math.max(1, n || 1)), summary, items }
}

export function checkUserPrompt(input: { kind: PromptKind; text: string }): string {
  return `Tipo di prompt: ${PROMPT_KIND_LABEL[input.kind]}\n\n<prompt_attuale>\n${input.text}\n</prompt_attuale>`
}

/** Per la rigenerazione: il prompt attuale e, se ci sono, i consigli del controllo da applicare. */
export function regenerateUserPrompt(input: { kind: PromptKind; text: string; advice: string[] }): string {
  const parts = [checkUserPrompt(input)]
  if (input.advice.length > 0)
    parts.push(
      `<consigli_da_applicare>\n${input.advice.map((a) => `- ${a}`).join('\n')}\n</consigli_da_applicare>`,
    )
  return parts.join('\n\n')
}
