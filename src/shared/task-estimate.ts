// Stima di un singolo task con AI: prompt, schema del tool e lettura della risposta. Puro e testato.
import type { Estimate, Project } from './types'

export const TASK_ESTIMATE_MAX_HOURS = 200
/** Lo sviluppo è sempre affiancato dall'AI: la stima tradizionale dell'AI viene ridotta di questo fattore. */
export const AI_ASSIST_FACTOR = 0.5
const TEXT_MAX = 6000
const LIST_MAX = 40

export const TASK_ESTIMATE_SYSTEM = `Stimi in ore il lavoro di un singolo task di sviluppo software, in italiano.
Basati su titolo, descrizione, sottotask, progetto e, se presente, la stima di progetto da cui il task è nato
(usala come riferimento di scala, senza copiarla se il task è cambiato). Considera sviluppo, test e revisione.
Stima il tempo di uno sviluppo tradizionale: la riduzione per lo sviluppo assistito dall'AI la applica l'app.
Arrotonda a multipli di 0,25 ore. Se le informazioni sono scarse, stima comunque e dichiaralo nelle assunzioni.`

export const TASK_ESTIMATE_TOOL = {
  name: 'submit_task_estimate',
  description: 'Consegna la stima del task in ore, con motivazione e assunzioni.',
  input_schema: {
    type: 'object' as const,
    properties: {
      hours: { type: 'number' as const, description: 'Ore stimate (multipli di 0,25)' },
      reasoning: { type: 'string' as const, description: 'Motivazione in due o tre frasi' },
      assumptions: {
        type: 'array' as const,
        items: { type: 'string' as const },
        description: 'Assunzioni fatte (al massimo 5)',
      },
    },
    required: ['hours', 'reasoning', 'assumptions'],
  },
}

export interface TaskEstimateInput {
  title: string
  description: string
  subtasks: string[]
  projectId: string | null
  estimateId: string | null
}

export interface TaskEstimateResult {
  /** Già ridotti di `AI_ASSIST_FACTOR`. */
  minutes: number
  /** Stima tradizionale dell'AI, prima della riduzione. */
  rawMinutes: number
  reasoning: string
  assumptions: string[]
}

const obj = (raw: unknown): Record<string, unknown> =>
  raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max)}…` : s)

/** Input dal renderer: rifiuta un task senza titolo, taglia testi e liste troppo lunghi. */
export function parseTaskEstimateInput(raw: unknown): TaskEstimateInput {
  const o = obj(raw)
  const title = typeof o.title === 'string' ? o.title.trim().slice(0, 300) : ''
  if (!title) throw new Error('Scrivi il titolo del task prima di chiedere la stima.')
  const id = (v: unknown) => (typeof v === 'string' && v ? v : null)
  return {
    title,
    description: typeof o.description === 'string' ? cut(o.description.trim(), TEXT_MAX) : '',
    subtasks: (Array.isArray(o.subtasks) ? o.subtasks : [])
      .filter((s): s is string => typeof s === 'string' && s.trim() !== '')
      .map((s) => s.trim().slice(0, 300))
      .slice(0, LIST_MAX),
    projectId: id(o.projectId),
    estimateId: id(o.estimateId),
  }
}

/** Testo per l'AI: task, progetto e stima collegata (obiettivo, voce corrispondente, elenco voci). */
export function buildTaskEstimatePrompt(
  task: TaskEstimateInput,
  project: Pick<Project, 'name' | 'description'> | null,
  estimate: Pick<Estimate, 'name' | 'result'> | null,
): string {
  const parts = [`<task>\nTitolo: ${task.title}`]
  if (task.description) parts[0] += `\nDescrizione:\n${task.description}`
  if (task.subtasks.length) parts[0] += `\nSottotask:\n${task.subtasks.map((s) => `- ${s}`).join('\n')}`
  parts[0] += '\n</task>'
  if (project)
    parts.push(
      `<progetto>\nNome: ${project.name}${project.description ? `\nDescrizione: ${cut(project.description, 2000)}` : ''}\n</progetto>`,
    )
  if (estimate) {
    const r = estimate.result
    const same = r.tasks.find((t) => t.title.trim().toLowerCase() === task.title.toLowerCase())
    const lines = [
      `Nome: ${estimate.name}`,
      r.objective ? `Obiettivo: ${cut(r.objective, 1500)}` : '',
      `Totale stimato: ${r.totalHours} h`,
      same ? `Voce corrispondente a questo task: ${same.title} = ${same.hours} h` : '',
      'Voci della stima:',
      ...r.tasks.slice(0, LIST_MAX).map((t) => `- ${t.title}: ${t.hours} h`),
    ].filter(Boolean)
    parts.push(`<stima_collegata>\n${lines.join('\n')}\n</stima_collegata>`)
  }
  return parts.join('\n\n')
}

export function parseTaskEstimate(raw: unknown): TaskEstimateResult {
  const o = obj(raw)
  const hours = typeof o.hours === 'number' ? o.hours : Number.NaN
  if (!Number.isFinite(hours) || hours <= 0 || hours > TASK_ESTIMATE_MAX_HOURS)
    throw new Error("L'AI non ha restituito una stima valida: riprova.")
  const quarter = (m: number) => Math.max(15, Math.round(m / 15) * 15)
  return {
    minutes: quarter(hours * 60 * AI_ASSIST_FACTOR),
    rawMinutes: quarter(hours * 60),
    reasoning: typeof o.reasoning === 'string' ? o.reasoning.trim().slice(0, 1000) : '',
    assumptions: (Array.isArray(o.assumptions) ? o.assumptions : [])
      .filter((a): a is string => typeof a === 'string' && a.trim() !== '')
      .map((a) => a.trim().slice(0, 300))
      .slice(0, 5),
  }
}
