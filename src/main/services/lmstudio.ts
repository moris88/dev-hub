import { isLocalEngine } from '@shared/ai-engine'
import { normalizeLlamaContext } from '@shared/llama-server'
import {
  buildChatBody,
  estimateLocalTokens,
  LM_STUDIO_TIMEOUT_MS,
  type LmChatMessage,
  type LmChatResult,
  type LmSchema,
  normalizeLmStudioContext,
  normalizeLmStudioModel,
  normalizeLmStudioUrl,
  parseChatResponse,
  parseModelList,
} from '@shared/lmstudio'
import { mergeSystem } from '@shared/system-prompt'
import { defaultEngine } from './ai-engine-default'
import { recordUsage } from './ai-usage'
import { getStorage } from './app-config'
import { llamaBaseUrl } from './llama-server'

/** Client dei server locali (LM Studio o llama-server): API compatibile OpenAI, nessuna chiave. */

interface LmConfig {
  url: string
  model: string
  context: number
  userSystem: string
}

async function config(): Promise<LmConfig> {
  const ai = (await getStorage().readSettings()).ai
  // Motore «llama»: il server lo avvia e lo ferma l'app, con il modello scelto e il contesto fisso.
  if (defaultEngine() === 'llama') {
    return {
      url: await llamaBaseUrl(),
      model: ai.llamaModelFile,
      context: normalizeLlamaContext(ai.llamaContextTokens),
      userSystem: ai.systemPrompt,
    }
  }
  return {
    url: normalizeLmStudioUrl(ai.lmStudioUrl),
    model: normalizeLmStudioModel(ai.lmStudioModel),
    context: normalizeLmStudioContext(ai.lmStudioContextTokens),
    userSystem: ai.systemPrompt,
  }
}

/** Nome del motore locale in uso, per i messaggi all'utente. */
function localLabel(): string {
  return defaultEngine() === 'llama' ? 'Il motore integrato' : 'LM Studio'
}

/** Consiglio su come rimediare, diverso per il motore integrato (si riavvia dalle impostazioni). */
function localHint(): string {
  return defaultEngine() === 'llama'
    ? 'Se hai cambiato il contesto, ferma e riavvia il motore integrato dalle impostazioni.'
    : 'Controlla che il modello sia caricato e che la richiesta non superi il contesto.'
}

/** Risposta HTTP di errore del server: lo stato serve a decidere se riprovare senza schema. */
class LmHttpError extends Error {
  constructor(
    readonly status: number,
    detail: string,
  ) {
    super(`${localLabel()} ha risposto con errore ${status}${detail ? `: ${detail}` : ''}. ${localHint()}`)
  }
}

/** Messaggio d'errore del server, se c'è: il testo viene tagliato per non riempire la UI. */
async function serverDetail(response: Response): Promise<string> {
  const body = await response.text().catch(() => '')
  try {
    const error = (JSON.parse(body) as { error?: { message?: unknown } | string }).error
    const text = typeof error === 'string' ? error : typeof error?.message === 'string' ? error.message : body
    return text.trim().slice(0, 300)
  } catch {
    return body.trim().slice(0, 300)
  }
}

async function request(url: string, path: string, init: RequestInit, signal?: AbortSignal): Promise<unknown> {
  const timeout = AbortSignal.timeout(LM_STUDIO_TIMEOUT_MS)
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
  let response: Response
  try {
    response = await fetch(`${url}${path}`, { ...init, signal: combined })
  } catch {
    if (signal?.aborted) throw new Error('Richiesta interrotta.')
    if (timeout.aborted)
      throw new Error(
        `${localLabel()} non ha risposto in tempo: il modello è lento o il testo è troppo lungo.`,
      )
    throw new Error(
      defaultEngine() === 'llama'
        ? `Il motore integrato non risponde: riavvialo dalle impostazioni (Impostazioni → Intelligenza artificiale).`
        : `LM Studio non risponde su ${url}: avvia il server locale (scheda Developer → Start Server).`,
    )
  }
  if (!response.ok) throw new LmHttpError(response.status, await serverDetail(response))
  try {
    return (await response.json()) as unknown
  } catch {
    throw new Error(`${localLabel()} ha restituito una risposta non leggibile.`)
  }
}

/**
 * Una chiamata di chat al modello locale. Il system dell'utente viene anteposto come nelle altre funzioni.
 * Registra il consumo (se il server lo dichiara) con la funzione indicata.
 */
export async function lmStudioChat(options: {
  system: string
  turns: LmChatMessage[]
  maxTokens: number
  feature: string
  schema?: LmSchema
  signal?: AbortSignal
}): Promise<{ result: LmChatResult; model: string }> {
  const cfg = await config()
  if (!cfg.model) throw new Error('Scegli il modello: Impostazioni → Intelligenza artificiale.')
  const merged = mergeSystem(cfg.userSystem, options.system)
  const baseSystem = typeof merged === 'string' ? merged : (merged ?? []).map((b) => b.text).join('\n\n')
  // Il server rifiuta con 400 le richieste più lunghe del contesto: meglio dirlo prima, con i numeri.
  const chars =
    baseSystem.length +
    options.turns.reduce((n, t) => n + t.content.length, 0) +
    (options.schema ? JSON.stringify(options.schema.schema).length : 0)
  const needed = estimateLocalTokens(chars) + options.maxTokens
  if (needed > cfg.context)
    throw new Error(
      `Testo troppo lungo per il contesto del modello locale (circa ${needed} token su ${cfg.context}). Riduci il materiale inviato o aumenta il contesto.`,
    )
  const send = (schema: LmSchema | undefined, system: string) =>
    request(
      cfg.url,
      '/chat/completions',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          buildChatBody({
            model: cfg.model,
            messages: [...(system ? [{ role: 'system' as const, content: system }] : []), ...options.turns],
            maxTokens: options.maxTokens,
            schema,
          }),
        ),
      },
      options.signal,
    )
  let raw: unknown
  try {
    raw = await send(options.schema, baseSystem)
  } catch (error) {
    // Alcuni server o modelli rifiutano il formato con schema (400): si riprova chiedendo il JSON a parole.
    if (!options.schema || !(error instanceof LmHttpError) || error.status !== 400) throw error
    const instruction = `Rispondi solo con un oggetto JSON valido, senza testo prima o dopo, conforme a questo schema:\n${JSON.stringify(options.schema.schema)}`
    raw = await send(undefined, [baseSystem, instruction].filter(Boolean).join('\n\n'))
  }
  const result = parseChatResponse(raw)
  if (result.hasUsage)
    recordUsage(options.feature, cfg.model, {
      input_tokens: result.inputTokens,
      output_tokens: result.outputTokens,
    })
  return { result, model: cfg.model }
}

/** Modelli presenti sul server (GET /models). */
export async function lmStudioModels(): Promise<string[]> {
  const cfg = await config()
  return parseModelList(await request(cfg.url, '/models', { method: 'GET' }))
}

/** Verifica che il server risponda e che il modello scelto sia tra quelli disponibili. */
export async function lmStudioTest(): Promise<{ ok: boolean; message: string }> {
  const cfg = await config()
  const models = await lmStudioModels()
  if (!cfg.model) return { ok: false, message: `${localLabel()} raggiungibile: scegli il modello.` }
  if (!models.includes(cfg.model))
    return { ok: false, message: `Il modello «${cfg.model}» non è tra quelli disponibili sul server.` }
  return { ok: true, message: `${localLabel()} pronto con «${cfg.model}».` }
}

/** Finestra di contesto del motore locale scelto, in token; null se il motore non è locale. */
export async function localContextTokens(): Promise<number | null> {
  if (!isLocalEngine(defaultEngine())) return null
  return (await config()).context
}
