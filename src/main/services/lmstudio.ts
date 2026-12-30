import http from 'node:http'
import { isLocalEngine } from '@shared/ai-engine'
import { normalizeLlamaContext } from '@shared/llama-server'
import {
  buildChatBody,
  estimateLocalTokens,
  type LmChatMessage,
  type LmChatResult,
  type LmSchema,
  normalizeLmStudioContext,
  normalizeLmStudioModel,
  normalizeLmStudioUrl,
  normalizeLocalTimeout,
  parseChatResponse,
  parseModelList,
} from '@shared/lmstudio'
import { mergeSystem } from '@shared/system-prompt'
import { defaultEngine } from './ai-engine-default'
import { aiLog } from './ai-log'
import { recordUsage } from './ai-usage'
import { getStorage } from './app-config'
import { llamaBaseUrl, llamaFailureDetail } from './llama-server'

/** Client dei server locali (LM Studio o llama-server): API compatibile OpenAI, nessuna chiave. */

interface LmConfig {
  url: string
  model: string
  context: number
  userSystem: string
  timeoutMs: number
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
      timeoutMs: normalizeLocalTimeout(ai.localTimeoutMinutes) * 60_000,
    }
  }
  return {
    url: normalizeLmStudioUrl(ai.lmStudioUrl),
    model: normalizeLmStudioModel(ai.lmStudioModel),
    context: normalizeLmStudioContext(ai.lmStudioContextTokens),
    userSystem: ai.systemPrompt,
    timeoutMs: normalizeLocalTimeout(ai.localTimeoutMinutes) * 60_000,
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

/** Causa tecnica di un errore di rete (es. ECONNREFUSED), per il log. */
function causeOf(error: unknown): string {
  if (!(error instanceof Error)) return String(error)
  const cause = error.cause
  if (cause instanceof Error)
    return `${error.message} (${cause.message}${'code' in cause ? ` ${String(cause.code)}` : ''})`
  return error.message
}

/** Messaggio d'errore del server, se c'è: il testo viene tagliato per non riempire la UI. */
function serverDetail(body: string): string {
  try {
    const error = (JSON.parse(body) as { error?: { message?: unknown } | string }).error
    const text = typeof error === 'string' ? error : typeof error?.message === 'string' ? error.message : body
    return text.trim().slice(0, 300)
  } catch {
    return body.trim().slice(0, 300)
  }
}

/** Il server non ha risposto entro il tempo scelto dall'utente (nessun dato per tutto quel tempo). */
class SlowReply extends Error {}

interface RawReply {
  status: number
  text: string
}

/**
 * Richiesta HTTP al server locale. Usa node:http invece di fetch: fetch interrompe da solo dopo 5 minuti
 * senza intestazioni, mentre un modello locale su CPU può impiegare di più a leggere un prompt grande.
 * Qui il limite è quello configurato in Impostazioni.
 */
function send(
  url: string,
  path: string,
  init: { method: 'GET' | 'POST'; body?: string },
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<RawReply> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      new URL(`${url}${path}`),
      {
        method: init.method,
        headers: init.body
          ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(init.body) }
          : {},
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (chunk: Buffer) => chunks.push(chunk))
        res.on('error', reject)
        res.on('end', () =>
          resolve({ status: res.statusCode ?? 0, text: Buffer.concat(chunks).toString('utf8') }),
        )
      },
    )
    req.on('timeout', () => req.destroy(new SlowReply('timeout')))
    req.on('error', reject)
    signal?.addEventListener('abort', () => req.destroy(new Error('aborted')), { once: true })
    req.end(init.body)
  })
}

async function request(
  url: string,
  path: string,
  init: { method: 'GET' | 'POST'; body?: string },
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<unknown> {
  const began = Date.now()
  let reply: RawReply
  try {
    reply = await send(url, path, init, timeoutMs, signal)
  } catch (error) {
    aiLog(
      'rete',
      `${path} non raggiunto dopo ${Math.round((Date.now() - began) / 100) / 10} s: ${causeOf(error)}`,
    )
    if (signal?.aborted) throw new Error('Richiesta interrotta.')
    if (error instanceof SlowReply)
      throw new Error(
        `${localLabel()} non ha risposto in tempo (limite di ${Math.round(timeoutMs / 60_000)} minuti): aumenta il tempo massimo in Impostazioni → Intelligenza artificiale o riduci il materiale inviato.`,
      )
    if (defaultEngine() === 'llama') {
      const detail = llamaFailureDetail()
      throw new Error(
        `Il motore integrato non risponde: riavvialo dalle impostazioni (Impostazioni → Intelligenza artificiale).${detail ? ` Motivo: ${detail}` : ''}`,
      )
    }
    throw new Error(
      `LM Studio non risponde su ${url}: avvia il server locale (scheda Developer → Start Server).`,
    )
  }
  if (reply.status < 200 || reply.status > 299) throw new LmHttpError(reply.status, serverDetail(reply.text))
  try {
    return JSON.parse(reply.text) as unknown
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
  aiLog(
    options.feature,
    `richiesta a ${defaultEngine() === 'llama' ? 'motore integrato' : 'LM Studio'} (modello ${cfg.model}, massimo ${options.maxTokens} token in risposta, limite ${Math.round(cfg.timeoutMs / 60_000)} minuti)`,
  )
  const startedAt = Date.now()
  const send = (schema: LmSchema | undefined, system: string) =>
    request(
      cfg.url,
      '/chat/completions',
      {
        method: 'POST',
        body: JSON.stringify(
          buildChatBody({
            model: cfg.model,
            messages: [...(system ? [{ role: 'system' as const, content: system }] : []), ...options.turns],
            maxTokens: options.maxTokens,
            schema,
          }),
        ),
      },
      cfg.timeoutMs,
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
  aiLog(
    options.feature,
    `risposta di ${localLabel()} dopo ${Math.round((Date.now() - startedAt) / 1000)} s (${result.outputTokens} token in uscita)`,
  )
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
  return parseModelList(await request(cfg.url, '/models', { method: 'GET' }, cfg.timeoutMs))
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
