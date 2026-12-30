/**
 * LM Studio: server locale compatibile con l'API OpenAI (Impostazioni → Intelligenza artificiale).
 * Logica pura: costruzione della richiesta, lettura della risposta, normalizzazione delle impostazioni.
 */

export const LM_STUDIO_DEFAULT_URL = 'http://localhost:1234/v1'
export const LM_STUDIO_DEFAULT_CONTEXT = 32_000
export const LM_STUDIO_MIN_CONTEXT = 4_096
export const LM_STUDIO_MAX_CONTEXT = 1_000_000
/** Un modello locale può impiegare parecchio: il tempo massimo per risposta è più largo di quello dell'API. */
export const LOCAL_TIMEOUT_DEFAULT_MINUTES = 10
export const LOCAL_TIMEOUT_MIN_MINUTES = 1
export const LOCAL_TIMEOUT_MAX_MINUTES = 180

/** Tempo massimo per risposta dei motori locali, in minuti (scelto dall'utente). */
export function normalizeLocalTimeout(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return LOCAL_TIMEOUT_DEFAULT_MINUTES
  return Math.min(LOCAL_TIMEOUT_MAX_MINUTES, Math.max(LOCAL_TIMEOUT_MIN_MINUTES, Math.round(n)))
}
const MAX_MODEL_LENGTH = 200

/** Indirizzo del server: solo http/https, senza credenziali né query. Altrimenti torna quello predefinito. */
export function normalizeLmStudioUrl(value: unknown): string {
  if (typeof value !== 'string') return LM_STUDIO_DEFAULT_URL
  const text = value.trim().replace(/\/+$/, '')
  if (!text) return LM_STUDIO_DEFAULT_URL
  try {
    const url = new URL(text)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return LM_STUDIO_DEFAULT_URL
    if (url.username || url.password || url.search || url.hash) return LM_STUDIO_DEFAULT_URL
    return url.toString().replace(/\/+$/, '')
  } catch {
    return LM_STUDIO_DEFAULT_URL
  }
}

export function normalizeLmStudioModel(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, MAX_MODEL_LENGTH) : ''
}

/** Finestra di contesto del modello locale, in token (non c'è modo affidabile di leggerla dal server). */
export function normalizeLmStudioContext(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return LM_STUDIO_DEFAULT_CONTEXT
  return Math.min(LM_STUDIO_MAX_CONTEXT, Math.max(LM_STUDIO_MIN_CONTEXT, Math.round(n)))
}

/** Token riservati a istruzioni e risposta: il diff prende solo ciò che resta della finestra di contesto. */
export const LOCAL_PROMPT_RESERVE_TOKENS = 4_500
const LOCAL_MIN_DIFF_TOKENS = 1_000

/** Token massimi per il diff inviato a un modello locale con questa finestra di contesto. */
export const localDiffBudget = (context: number): number =>
  Math.max(LOCAL_MIN_DIFF_TOKENS, context - LOCAL_PROMPT_RESERVE_TOKENS)

/** Stima dei token da una lunghezza in caratteri (circa 3,5 per token, come nel resto dell'app). */
export const estimateLocalTokens = (chars: number): number => Math.ceil(chars / 3.5)

export interface LmChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface LmSchema {
  name: string
  schema: unknown
}

/** Corpo di POST /chat/completions. Con uno schema, LM Studio restituisce un JSON che rispetta lo schema. */
export function buildChatBody(options: {
  model: string
  messages: LmChatMessage[]
  maxTokens: number
  schema?: LmSchema
}): Record<string, unknown> {
  const { model, messages, maxTokens, schema } = options
  return {
    model,
    messages,
    max_tokens: maxTokens,
    stream: false,
    ...(schema
      ? {
          response_format: { type: 'json_schema', json_schema: { name: schema.name, schema: schema.schema } },
        }
      : {}),
  }
}

export interface LmChatResult {
  text: string
  finishReason: string
  inputTokens: number
  outputTokens: number
  /** Il server ha dichiarato il consumo: senza, il consumo non va registrato come misura. */
  hasUsage: boolean
}

type Json = Record<string, unknown>
const asObject = (value: unknown): Json => (value && typeof value === 'object' ? (value as Json) : {})
const count = (value: unknown): number => (typeof value === 'number' && value > 0 ? Math.round(value) : 0)

/** Legge la prima scelta della risposta; campi mancanti o di tipo errato diventano valori vuoti. */
export function parseChatResponse(raw: unknown): LmChatResult {
  const root = asObject(raw)
  const choices = Array.isArray(root.choices) ? root.choices : []
  const first = asObject(choices[0])
  const message = asObject(first.message)
  const usage = asObject(root.usage)
  return {
    text: typeof message.content === 'string' ? message.content : '',
    finishReason: typeof first.finish_reason === 'string' ? first.finish_reason : '',
    inputTokens: count(usage.prompt_tokens),
    outputTokens: count(usage.completion_tokens),
    hasUsage: root.usage !== undefined && root.usage !== null,
  }
}

/**
 * Il testo di un modello locale può arrivare con le recinzioni Markdown o con parole prima e dopo il JSON:
 * si prende il contenuto tra la prima «{» e l'ultima «}» e si legge come JSON.
 */
export function parseStructured(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  const candidate = start >= 0 && end > start ? text.slice(start, end + 1) : text.trim()
  try {
    return JSON.parse(candidate) as unknown
  } catch {
    throw new Error(
      'Il modello locale non ha restituito un JSON valido: riprova, o scegli un modello più capace.',
    )
  }
}

/** Nomi dei modelli da GET /models (campo `data[].id`). */
export function parseModelList(raw: unknown): string[] {
  const data = Array.isArray(asObject(raw).data) ? (asObject(raw).data as unknown[]) : []
  const ids = data.flatMap((item) => {
    const id = asObject(item).id
    return typeof id === 'string' && id ? [id] : []
  })
  return [...new Set(ids)]
}
