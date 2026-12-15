// Riscrittura di titolo, descrizione o sottotask di un task con AI: prompt, schema del tool e lettura della risposta. Puro e testato.

export const TASK_TEXT_KINDS = ['title', 'description', 'subtask'] as const
export type TaskTextKind = (typeof TASK_TEXT_KINDS)[number]

export const TASK_TEXT_LABELS: Record<TaskTextKind, string> = {
  title: 'Titolo',
  description: 'Descrizione',
  subtask: 'Sottotask',
}

const TITLE_MAX = 200
const TEXT_MAX = 6000
const CONTEXT_MAX = 300

export const TASK_TEXT_SYSTEM = `Riscrivi testi di task di sviluppo software in italiano, in modo chiaro e azionabile.
Mantieni il significato originale: non inventare requisiti, numeri, nomi o scadenze che non ci sono.
Rispondi solo con lo strumento submit_task_text.`

export const TASK_TEXT_TOOL = {
  name: 'submit_task_text',
  description: 'Consegna il testo riscritto (solo il testo richiesto, senza commenti).',
  input_schema: {
    type: 'object' as const,
    properties: {
      text: { type: 'string' as const, description: 'Il testo riscritto' },
    },
    required: ['text'],
  },
}

export interface TaskTextInput {
  kind: TaskTextKind
  title: string
  description: string
  /** Testo attuale da riscrivere (titolo, descrizione o sottotask). */
  current: string
}

const obj = (raw: unknown): Record<string, unknown> =>
  raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
const cut = (s: string, max: number) => (s.length > max ? s.slice(0, max) : s)

/** Input dal renderer: tipo noto, titolo obbligatorio, testi tagliati. */
export function parseTaskTextInput(raw: unknown): TaskTextInput {
  const o = obj(raw)
  const kind = TASK_TEXT_KINDS.find((k) => k === o.kind)
  if (!kind) throw new Error('Tipo di riscrittura non valido.')
  const title = typeof o.title === 'string' ? cut(o.title.trim(), CONTEXT_MAX) : ''
  if (!title) throw new Error('Scrivi prima il titolo del task.')
  const current = typeof o.current === 'string' ? o.current.trim() : ''
  if (!current) throw new Error('Non c’è nessun testo da riscrivere.')
  return {
    kind,
    title,
    description: typeof o.description === 'string' ? cut(o.description.trim(), TEXT_MAX) : '',
    current: cut(current, TEXT_MAX),
  }
}

const KIND_INSTRUCTIONS: Record<TaskTextKind, string> = {
  title:
    'Riscrivi il titolo: una sola riga, massimo 80 caratteri, verbo all’infinito o frase breve e precisa.',
  description:
    'Riscrivi la descrizione in Markdown: obiettivo, contesto e criteri di accettazione se servono. Se mancano dati, scrivili come domande aperte invece di inventarli.',
  subtask:
    'Riscrivi questo sottotask: una sola riga, concreta e verificabile, nello stesso spirito dell’originale.',
}

/** Testo per l'AI: tipo di riscrittura, contesto del task e testo attuale. */
export function buildTaskTextPrompt(input: TaskTextInput): string {
  const context = [`Titolo del task: ${input.title}`]
  if (input.kind !== 'description' && input.description)
    context.push(`Descrizione del task:\n${input.description}`)
  return [
    KIND_INSTRUCTIONS[input.kind],
    `<contesto>\n${context.join('\n')}\n</contesto>`,
    `<testo_attuale>\n${input.current}\n</testo_attuale>`,
  ].join('\n\n')
}

/** Testo riscritto, pulito: una riga per titolo e sottotask, senza virgolette o prefissi inseriti dall'AI. */
export function parseTaskText(kind: TaskTextKind, raw: unknown): string {
  const value = obj(raw).text
  const text = typeof value === 'string' ? value.trim() : ''
  if (!text) throw new Error('L’AI non ha restituito un testo. Riprova.')
  if (kind === 'description') return cut(text, TEXT_MAX)
  const oneLine = text
    .replace(/\s+/g, ' ')
    .replace(/^["«“'`]+|["»”'`]+$/g, '')
    .trim()
  return cut(oneLine, kind === 'title' ? TITLE_MAX : CONTEXT_MAX)
}
