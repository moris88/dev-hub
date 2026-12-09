import Anthropic from '@anthropic-ai/sdk'
import { featureFromTool } from '@shared/ai-usage'
import { normalizeEstimateResult } from '@shared/estimate'
import type {
  NoteToTaskInput,
  NoteToTaskResult,
  PlanWeekInput,
  PlanWeekResult,
  RefineEstimateInput,
  RetrospectiveInput,
} from '@shared/ipc'
import { type ClaudeModel, modelsFromApi } from '@shared/models'
import { mergeSystem } from '@shared/system-prompt'
import type { EstimateInput, EstimateResult, Priority } from '@shared/types'
import { readAiKey } from './ai-key'
import { recordUsage } from './ai-usage'
import { getStorage } from './app-config'
import { readAttachment } from './attachments'
import { createEstimatePrompt } from './prompts'

type Schema = Record<string, unknown>

const str = (description: string): Schema => ({ type: 'string', description })
const strList = (description: string): Schema => ({ type: 'array', items: { type: 'string' }, description })

const ESTIMATE_TOOL = {
  name: 'submit_estimate',
  description: 'Consegna la stima del progetto e la pianificazione per sprint.',
  input_schema: {
    type: 'object' as const,
    properties: {
      objective: str('Obiettivo del progetto, 2-4 frasi'),
      classification: str('Nuovo progetto o evolutivo, con breve motivazione'),
      complexity: str('Livello di complessità individuato'),
      features: strList('Funzionalità principali'),
      tasks: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: str('Id breve univoco, es. t1'),
            title: str('Titolo concreto del task'),
            description: str('Descrizione operativa in Markdown: passaggi e criterio di completamento'),
            hours: { type: 'integer', description: 'Ore stimate (intero)' },
            area: str('Area: Analisi, Setup, Frontend, Backend, Integrazione, Testing, Deploy...'),
          },
          required: ['id', 'title', 'description', 'hours', 'area'],
        },
      },
      bufferHours: { type: 'integer', description: 'Ore di buffer imprevisti' },
      changeRequestHours: { type: 'integer', description: 'Ore per richieste di modifica' },
      totalHours: { type: 'integer', description: 'Totale ore (task + buffer + modifiche)' },
      totalDays: { type: 'integer', description: 'Totale giornate da 8h' },
      assumptions: strList('Vincoli e assunzioni'),
      risks: strList('Criticità e rischi'),
      sprints: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: str('Nome dello sprint'),
            goal: str('Obiettivo della settimana'),
            outcome: str('Risultato verificabile'),
            weekNumber: { type: 'integer', description: '1 = prima settimana' },
            durationWeeks: { type: 'integer', description: 'Durata in settimane (di solito 1)' },
            taskIds: strList('Id dei task di questo sprint'),
          },
          required: ['name', 'goal', 'outcome', 'weekNumber', 'durationWeeks', 'taskIds'],
        },
      },
    },
    required: [
      'objective',
      'classification',
      'complexity',
      'features',
      'tasks',
      'bufferHours',
      'changeRequestHours',
      'totalHours',
      'totalDays',
      'assumptions',
      'risks',
      'sprints',
    ],
  },
}

const NOTE_TOOL = {
  name: 'submit_task',
  description: 'Consegna il task ricavato dalla nota.',
  input_schema: {
    type: 'object' as const,
    properties: {
      title: str('Titolo breve e chiaro del task (imperativo)'),
      description: str('Descrizione in Markdown: contesto, cosa fare, criterio di completamento'),
      priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
      tags: strList('Massimo 4 tag brevi in minuscolo'),
      estimateMinutes: { type: ['integer', 'null'], description: 'Stima in minuti, null se non deducibile' },
      projectId: {
        type: ['string', 'null'],
        description: 'Id del progetto più adatto tra quelli elencati, altrimenti null',
      },
    },
    required: ['title', 'description', 'priority', 'tags', 'estimateMinutes', 'projectId'],
  },
}

export async function client(): Promise<{ anthropic: Anthropic; model: string; userSystem: string }> {
  const settings = await getStorage().readSettings()
  const apiKey = await readAiKey()
  if (!apiKey) throw new Error('Chiave API Anthropic mancante: inseriscila in Impostazioni → AI.')
  return {
    anthropic: new Anthropic({ apiKey }),
    model: settings.ai.model,
    userSystem: settings.ai.systemPrompt,
  }
}

/** Traduce gli errori dell'SDK in messaggi comprensibili. */
export function explain(error: unknown): Error {
  if (error instanceof Anthropic.AuthenticationError) return new Error('Chiave API non valida o revocata.')
  if (error instanceof Anthropic.RateLimitError)
    return new Error('Limite di richieste raggiunto: riprova tra poco.')
  if (error instanceof Anthropic.NotFoundError)
    return new Error('Modello non trovato: controlla il modello scelto nelle impostazioni.')
  if (error instanceof Anthropic.APIConnectionError)
    return new Error('Impossibile contattare Anthropic: controlla la connessione.')
  if (error instanceof Error) return error
  return new Error('Errore AI sconosciuto.')
}

type UserContent = string | Anthropic.ContentBlockParam[]

export async function callTool(
  system: string | undefined,
  prompt: UserContent,
  tool: {
    name: string
    description: string
    input_schema: { type: 'object'; properties: Schema; required: string[] }
  },
  maxTokens: number,
): Promise<{ input: unknown; model: string }> {
  const { anthropic, model, userSystem } = await client()
  const fullSystem = mergeSystem(userSystem, system)
  try {
    const message = await anthropic.messages
      .stream({
        model,
        max_tokens: maxTokens,
        ...(fullSystem ? { system: fullSystem } : {}),
        tools: [tool],
        tool_choice: { type: 'tool', name: tool.name },
        messages: [{ role: 'user', content: prompt }],
      })
      .finalMessage()
    recordUsage(featureFromTool(tool.name), model, message.usage)
    const block = message.content.find((b) => b.type === 'tool_use')
    if (block?.type !== 'tool_use')
      throw new Error("L'AI non ha restituito un risultato strutturato: riprova.")
    if (message.stop_reason === 'max_tokens')
      throw new Error('Risposta troncata: riduci i requisiti o scegli un modello più capiente.')
    return { input: block.input, model }
  } catch (error) {
    throw explain(error)
  }
}

const FIELD_LABEL = {
  existingContext: 'Contesto del progetto esistente',
  requirements: 'Requisiti funzionali e tecnici',
  notes: 'Note aggiuntive',
  similarEstimate: 'Stima precedente MOLTO SIMILE (da usare come base e fare il merge)',
} as const
const MAX_TEXT_CHARS = 60_000
const MAX_PDF_BYTES = 20 * 1024 * 1024

/** Messaggio con il prompt e gli allegati: .md/.txt come testo, .pdf come documento letto direttamente dall'AI. */
async function estimateContent(input: EstimateInput): Promise<UserContent> {
  const prompt = createEstimatePrompt(input)
  const files = input.files ?? []
  if (!files.length || !input.sourceId) return prompt
  const blocks: Anthropic.ContentBlockParam[] = [{ type: 'text', text: prompt }]
  let pdfBytes = 0
  for (const file of files) {
    const label = FIELD_LABEL[file.field] ?? file.field
    const bytes = await readAttachment(input.sourceId, file.id)
    if (/\.pdf$/i.test(file.name)) {
      pdfBytes += bytes.byteLength
      if (pdfBytes > MAX_PDF_BYTES)
        throw new Error('I PDF allegati superano i 20 MB complessivi: riducine il numero.')
      blocks.push(
        { type: 'text', text: `Allegato PDF «${file.name}» — ${label}:` },
        {
          type: 'document',
          source: {
            type: 'base64',
            media_type: 'application/pdf',
            data: Buffer.from(bytes).toString('base64'),
          },
        },
      )
    } else {
      const text = Buffer.from(bytes).toString('utf-8').slice(0, MAX_TEXT_CHARS)
      blocks.push({ type: 'text', text: `Allegato «${file.name}» — ${label}:\n\n${text}` })
    }
  }
  return blocks
}

export async function estimateProject(
  input: EstimateInput,
): Promise<{ result: EstimateResult; model: string }> {
  if (!input.requirements.trim()) throw new Error('Inserisci i requisiti del progetto.')
  const { input: raw, model } = await callTool(undefined, await estimateContent(input), ESTIMATE_TOOL, 16_000)
  const result = normalizeEstimateResult(raw)
  if (!result.tasks.length)
    throw new Error("L'AI non ha prodotto task: riprova con requisiti più dettagliati.")
  return { result, model }
}

/** Modifica una stima esistente: l'AI riceve la stima attuale e restituisce quella aggiornata per intero. */
export async function refineEstimate(
  input: RefineEstimateInput,
): Promise<{ result: EstimateResult; model: string }> {
  const instruction = input.instruction.trim()
  if (!instruction) throw new Error('Scrivi cosa vuoi modificare.')
  const prompt = `Hai già prodotto questa stima di sviluppo software. Applica SOLO la modifica richiesta e restituisci la stima COMPLETA e aggiornata con lo strumento submit_estimate.

Regole:
- Non cambiare ciò che la richiesta non riguarda (task, ore, sprint, assunzioni, rischi restano come sono).
- Mantieni gli id dei task esistenti; usa nuovi id univoci (es. t12) solo per i task aggiunti.
- Ogni task deve stare in uno e un solo sprint; aggiorna taskIds, weekNumber e durationWeeks di conseguenza.
- Ricalcola buffer, richieste di modifica, totale ore e giornate da 8h in modo coerente con le ore dei task.
- Scrivi in italiano, con lo stesso stile della stima attuale.

Stack: ${input.techStack || '(non indicato)'}
Requisiti originali:
${input.requirements.slice(0, 6000)}

Stima attuale (JSON):
${JSON.stringify(input.result)}

Modifica richiesta:
${instruction}`
  const { input: raw, model } = await callTool(undefined, prompt, ESTIMATE_TOOL, 16_000)
  const result = normalizeEstimateResult(raw)
  if (!result.tasks.length) throw new Error("L'AI non ha restituito task: riprova riformulando la richiesta.")
  return { result, model }
}

const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent']

export async function noteToTask(input: NoteToTaskInput): Promise<NoteToTaskResult> {
  const projects = input.projects.map((p) => `- ${p.id}: ${p.name}`).join('\n') || '(nessuno)'
  const prompt = `Riscrivi questa nota adesiva come task di sviluppo chiaro e azionabile, in italiano, mantenendo il significato originale senza inventare requisiti.

Titolo nota: ${input.title || '(senza titolo)'}
Contenuto:
${input.content}

Progetti disponibili:
${projects}`
  const { input: raw } = await callTool(undefined, prompt, NOTE_TOOL, 2_000)
  const r = (raw ?? {}) as Record<string, unknown>
  const projectId =
    typeof r.projectId === 'string' && input.projects.some((p) => p.id === r.projectId) ? r.projectId : null
  return {
    title: typeof r.title === 'string' && r.title.trim() ? r.title.trim() : input.title || 'Nuovo task',
    description: typeof r.description === 'string' ? r.description.trim() : input.content,
    priority: PRIORITIES.includes(r.priority as Priority) ? (r.priority as Priority) : 'medium',
    tags: Array.isArray(r.tags) ? r.tags.filter((t): t is string => typeof t === 'string').slice(0, 4) : [],
    estimateMinutes:
      typeof r.estimateMinutes === 'number' && r.estimateMinutes > 0 ? Math.round(r.estimateMinutes) : null,
    projectId,
  }
}

export async function retrospective(input: RetrospectiveInput): Promise<string> {
  const { anthropic, model, userSystem } = await client()
  const lines = input.events
    .map(
      (e) =>
        `- ${e.start.slice(0, 16).replace('T', ' ')}–${e.end.slice(11, 16)} · ${e.type} · ${e.title}${e.declined ? ' (rifiutato)' : ''}`,
    )
    .join('\n')
  const prompt = `Scrivi una breve nota retrospettiva in italiano (massimo 10 righe, elenco puntato Markdown) sulla settimana ${input.weekLabel}.
Evidenzia cosa è stato fatto, cosa è rimasto fuori dal calendario e cosa portare alla settimana successiva. Non inventare nulla oltre ai dati.

Slot della settimana:
${lines || '(nessuno)'}

Avvisi del piano:
${input.alerts.map((a) => `- ${a}`).join('\n') || '(nessuno)'}

Note già scritte dall'utente:
${input.notes || '(nessuna)'}`
  try {
    const message = await anthropic.messages.create({
      model,
      max_tokens: 1_200,
      ...(userSystem ? { system: userSystem } : {}),
      messages: [{ role: 'user', content: prompt }],
    })
    recordUsage('retrospective', model, message.usage)
    return message.content
      .flatMap((b) => (b.type === 'text' ? [b.text] : []))
      .join('\n')
      .trim()
  } catch (error) {
    throw explain(error)
  }
}

export async function testKey(): Promise<{ ok: boolean; message: string }> {
  try {
    const { anthropic, model } = await client()
    await anthropic.messages.create({ model, max_tokens: 8, messages: [{ role: 'user', content: 'ok' }] })
    return { ok: true, message: `Chiave valida · modello ${model}` }
  } catch (error) {
    return { ok: false, message: explain(error).message }
  }
}

/** Modelli disponibili per la chiave, dall'API `GET /v1/models` (tutte le pagine). Nessun costo in token. */
export async function listModels(): Promise<ClaudeModel[]> {
  try {
    const { anthropic, model } = await client()
    const items: { id: string; display_name: string }[] = []
    for await (const m of anthropic.models.list({ limit: 100 })) items.push(m)
    return modelsFromApi(items, model)
  } catch (error) {
    throw explain(error)
  }
}

const PLAN_WEEK_TOOL = {
  name: 'submit_week_plan',
  description: 'Propone quali task fissare su quali slot di lavoro della settimana.',
  input_schema: {
    type: 'object' as const,
    properties: {
      assignments: {
        type: 'array',
        description:
          'Una voce per ogni slot a cui conviene fissare un task. Gli altri slot restano al piano automatico.',
        items: {
          type: 'object',
          properties: {
            slotId: str('id dello slot, esattamente come fornito'),
            taskId: str('id del task, esattamente come fornito'),
            reason: str('Motivo in una frase breve, in italiano'),
          },
          required: ['slotId', 'taskId', 'reason'],
        },
      },
      summary: str(
        'Riepilogo della settimana in 2-3 frasi, in italiano: cosa viene coperto e cosa resta fuori',
      ),
    },
    required: ['assignments', 'summary'],
  },
}

/** L'AI propone i task da fissare sugli slot; ogni proposta viene validata (slot e task esistono, stesso progetto, nessun doppione). */
export async function planWeek(input: PlanWeekInput): Promise<PlanWeekResult> {
  if (!input.slots.length) throw new Error('Non ci sono slot di progetto da pianificare in questa settimana.')
  if (!input.tasks.length) throw new Error('Non ci sono task aperti nei progetti di questa settimana.')
  const prompt = `Sei un assistente di pianificazione per uno sviluppatore. Oggi è ${input.today}.
Abbina i task agli slot di lavoro della settimana, poi chiama submit_week_plan.

Regole:
- Uno slot può avere AL MASSIMO un task fissato, e un task può stare in AL MASSIMO uno slot. Un task fissato occupa tutto lo slot.
- Un task si può fissare solo su uno slot dello STESSO progetto (projectId uguale).
- Fissa un task solo se ha senso: stima compatibile con la durata dello slot (o poco più corta), oppure scadenza vicina/priorità alta. Se non sei sicuro lascia lo slot libero: sarà distribuito dal piano automatico.
- Ordine di importanza: scadenze imminenti o scadute e priorità urgent/high prima di medium/low; i task già in corso (progress) prima di quelli da iniziare.
- Non inventare id: usa solo quelli forniti.

Slot (JSON):
${JSON.stringify(input.slots)}

Task aperti (JSON):
${JSON.stringify(input.tasks)}`
  const { input: raw } = await callTool(undefined, prompt, PLAN_WEEK_TOOL, 4_000)
  const r = (raw ?? {}) as Record<string, unknown>
  const slotById = new Map(input.slots.map((s) => [s.id, s]))
  const taskById = new Map(input.tasks.map((t) => [t.id, t]))
  const usedSlots = new Set<string>()
  const usedTasks = new Set<string>()
  const assignments: PlanWeekResult['assignments'] = []
  for (const item of Array.isArray(r.assignments) ? r.assignments : []) {
    const a = (item ?? {}) as Record<string, unknown>
    const slot = typeof a.slotId === 'string' ? slotById.get(a.slotId) : undefined
    const task = typeof a.taskId === 'string' ? taskById.get(a.taskId) : undefined
    if (!slot || !task || slot.projectId !== task.projectId) continue
    if (usedSlots.has(slot.id) || usedTasks.has(task.id)) continue
    usedSlots.add(slot.id)
    usedTasks.add(task.id)
    assignments.push({
      slotId: slot.id,
      taskId: task.id,
      reason: typeof a.reason === 'string' ? a.reason.trim() : '',
    })
  }
  return { assignments, summary: typeof r.summary === 'string' ? r.summary.trim() : '' }
}
