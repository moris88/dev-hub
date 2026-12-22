/** Passo Contesto: prompt, strumento e parser di CONTEXT.md (codice puro). */
import { MAX_CONTEXT_CHARS } from './paths'
import { type PromptFile, requirementsText } from './prompts'
import type { PlanningSession } from './types'

export const CONTEXT_SYSTEM = `Sei un analista del codice. Dall'elenco dei file e dai file di configurazione di un progetto scrivi CONTEXT.md: il documento che le fasi successive di pianificazione leggeranno per capire il progetto senza rileggerlo.
Scrivi in Markdown, in italiano, con queste sezioni:
1. Cos'è il progetto e a cosa serve.
2. Stack tecnologico (linguaggi, framework, versioni dichiarate).
3. Architettura e struttura delle cartelle principali, con il ruolo di ciascuna.
4. Come funziona: punti di ingresso e flussi principali.
5. Comandi (installazione, avvio, test, build, lint) presi SOLO dai file di configurazione, senza inventarne.
6. Convenzioni e regole rilevate dai file (es. CLAUDE.md, README).
7. Punti da chiarire.
Non inventare: se un'informazione non si ricava dai file, scrivila in «Punti da chiarire». Se la cartella è vuota o quasi, dillo esplicitamente e descrivi solo ciò che c'è. Non riportare segreti né valori sensibili. Rispondi solo con lo strumento submit_context.`

export const CONTEXT_TOOL = {
  name: 'submit_context',
  description: 'Il contenuto di CONTEXT.md.',
  input_schema: {
    type: 'object' as const,
    properties: { content: { type: 'string', description: 'Markdown di CONTEXT.md.' } },
    required: ['content'],
  },
}

/** Requisiti dell'utente (se ci sono), elenco dei file e contenuto dei file di configurazione. */
export function contextPrompt(session: PlanningSession, tree: string[], files: PromptFile[]): string {
  const blocks = [
    requirementsText(session),
    files.map((f) => `<file path="${f.path}">\n${f.content}\n</file>`).join('\n'),
    `<elenco-file>\n${tree.join('\n')}\n</elenco-file>`,
  ]
  return blocks.filter(Boolean).join('\n\n')
}

/** Il contenuto restituito dall'AI, o un errore in italiano se non è utilizzabile. */
export function parseContext(raw: unknown): string {
  const value = raw && typeof raw === 'object' ? (raw as { content?: unknown }).content : null
  if (typeof value !== 'string' || !value.trim()) throw new Error('L’AI non ha scritto CONTEXT.md: riprova.')
  return `${value.trim().slice(0, MAX_CONTEXT_CHARS)}\n`
}
