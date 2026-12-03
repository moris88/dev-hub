import {
  type ApiResponse,
  buildBody,
  buildHeaders,
  buildRequestUrl,
  MAX_RESPONSE_BYTES,
  MAX_TIMEOUT_SEC,
  METHODS,
  MIN_TIMEOUT_SEC,
  normalizeApiRequest,
} from '@shared/api'
import type { ApiRequest } from '@shared/types'

const pending = new Map<string, AbortController>()

export function cancelRequest(runId: string): void {
  pending.get(runId)?.abort(new Error('cancelled'))
}

const TEXT_TYPE = /(text|json|xml|javascript|html|csv|yaml|x-www-form-urlencoded|svg|graphql)/i

/** Messaggio comprensibile per gli errori di rete più comuni. */
export function explainNetworkError(error: unknown, timeoutSec: number): Error {
  if (error instanceof Error && error.message === 'cancelled') return new Error('Richiesta annullata.')
  const e = error as { name?: string; message?: string; cause?: { code?: string; message?: string } }
  if (e?.name === 'TimeoutError' || e?.name === 'AbortError')
    return new Error(`Nessuna risposta entro ${timeoutSec} s: richiesta interrotta.`)
  const code = e?.cause?.code
  const known: Record<string, string> = {
    ENOTFOUND: 'Indirizzo non trovato (controlla il nome del server).',
    ECONNREFUSED: 'Connessione rifiutata: il server non è raggiungibile su quella porta.',
    ECONNRESET: 'Connessione interrotta dal server.',
    ETIMEDOUT: 'Il server non risponde (timeout di connessione).',
    CERT_HAS_EXPIRED: 'Certificato del server scaduto.',
    DEPTH_ZERO_SELF_SIGNED_CERT: 'Certificato del server autofirmato, non attendibile.',
    UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'Certificato del server non verificabile.',
    ERR_TLS_CERT_ALTNAME_INVALID: 'Il certificato non corrisponde al nome del server.',
  }
  if (code && known[code]) return new Error(known[code])
  return new Error(e?.cause?.message || e?.message || 'Richiesta non riuscita.')
}

/** Legge il corpo fino al limite di dimensione. */
async function readBody(res: Response): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  if (!res.body) return { bytes: new Uint8Array(0), truncated: false }
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  let truncated = false
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (size + value.length > MAX_RESPONSE_BYTES) {
      chunks.push(value.slice(0, MAX_RESPONSE_BYTES - size))
      size = MAX_RESPONSE_BYTES
      truncated = true
      await reader.cancel().catch(() => undefined)
      break
    }
    chunks.push(value)
    size += value.length
  }
  const bytes = new Uint8Array(size)
  let at = 0
  for (const c of chunks) {
    bytes.set(c, at)
    at += c.length
  }
  return { bytes, truncated }
}

/**
 * Invia la richiesta dal processo principale (nessun limite CORS, come Postman). Solo http/https,
 * nessun cookie condiviso, tempo massimo e dimensione massima della risposta.
 */
export async function sendRequest(runId: string, input: ApiRequest): Promise<ApiResponse> {
  if (typeof runId !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(runId))
    throw new Error('Richiesta non valida.')
  if (pending.has(runId)) throw new Error('Questa richiesta è già in corso.')
  const req = normalizeApiRequest(input)
  if (!METHODS.includes(req.method)) throw new Error('Metodo non valido.')
  const url = buildRequestUrl(req.url, req.params, req.pathVars)
  const timeoutSec = Math.min(MAX_TIMEOUT_SEC, Math.max(MIN_TIMEOUT_SEC, req.timeoutSec))

  const headers = new Headers()
  for (const [k, v] of buildHeaders(req)) {
    try {
      headers.append(k, v)
    } catch {
      throw new Error(`Header non valido: ${k}`)
    }
  }
  if (!headers.has('user-agent')) headers.set('User-Agent', 'DevHub')

  const controller = new AbortController()
  pending.set(runId, controller)
  const timer = setTimeout(
    () => controller.abort(new DOMException('timeout', 'TimeoutError')),
    timeoutSec * 1000,
  )
  const startedAt = performance.now()
  try {
    const res = await fetch(url, {
      method: req.method,
      headers,
      body: buildBody(req),
      redirect: req.followRedirects ? 'follow' : 'manual',
      signal: controller.signal,
    })
    const { bytes, truncated } = await readBody(res)
    const durationMs = performance.now() - startedAt
    const contentType = res.headers.get('content-type') ?? ''
    let isText = TEXT_TYPE.test(contentType)
    let body = ''
    if (bytes.length === 0) isText = true
    else if (isText) body = new TextDecoder('utf-8').decode(bytes)
    else if (!contentType) {
      try {
        body = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
        isText = true
      } catch {
        isText = false
      }
    }
    const responseHeaders: [string, string][] = []
    res.headers.forEach((v, k) => {
      responseHeaders.push([k, v])
    })
    return {
      status: res.status,
      statusText: res.statusText,
      durationMs,
      sizeBytes: bytes.length,
      headers: responseHeaders,
      body,
      isText,
      truncated,
      url: res.url || url,
    }
  } catch (error) {
    throw explainNetworkError(
      controller.signal.aborted && !(error instanceof Error && error.message === 'cancelled')
        ? (controller.signal.reason ?? error)
        : error,
      timeoutSec,
    )
  } finally {
    clearTimeout(timer)
    pending.delete(runId)
  }
}
