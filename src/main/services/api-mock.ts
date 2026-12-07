import http from 'node:http'
import {
  checkApiKey,
  corsHeaders,
  findMock,
  MAX_LOG,
  MOCK_HOST,
  type MockLogEntry,
  type MockServerState,
  matchRoute,
  parseTrigger,
  resolveReply,
  validPort,
} from '@shared/api-mock'
import type { ApiMock } from '@shared/types'
import { getStorage } from './app-config'

const MAX_MOCK_WAIT_MS = 10_000

type LogDraft = Omit<MockLogEntry, 'at' | 'ms'>

let server: http.Server | null = null
let port = 0
const log: MockLogEntry[] = []

function remember(entry: LogDraft, started: number): void {
  log.unshift({ ...entry, at: new Date().toISOString(), ms: Date.now() - started })
  if (log.length > MAX_LOG) log.length = MAX_LOG
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

function sendJson(
  res: http.ServerResponse,
  status: number,
  headers: Record<string, string>,
  payload: unknown,
): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers })
  res.end(JSON.stringify(payload))
}

/** Gestisce una richiesta: CORS, API key, route, errore richiesto, ritardo, risposta e registro. */
async function handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  req.resume()
  const started = Date.now()
  const note = (entry: LogDraft) => remember(entry, started)
  const url = new URL(req.url ?? '/', `http://${MOCK_HOST}`)
  const method = (req.method ?? 'GET').toUpperCase()
  const mocks: ApiMock[] = await getStorage().listApiMocks()
  const found = findMock(mocks, url.pathname)
  if (!found) {
    sendJson(res, 404, {}, { error: 'Nessun mock per questo indirizzo.' })
    note({
      mockId: '',
      method,
      path: url.pathname,
      query: url.search,
      status: 404,
      mock: '',
      route: null,
      error: true,
    })
    return
  }
  const { mock, rest } = found
  const base = { mockId: mock.id, method, path: rest, query: url.search, mock: mock.name }
  const cors = corsHeaders(mock)

  if (method === 'OPTIONS' && mock.cors) {
    res.writeHead(204, cors)
    res.end()
    note({ ...base, status: 204, route: null, error: false })
    return
  }
  if (!checkApiKey(mock, req.headers)) {
    sendJson(res, 401, cors, { error: `API key mancante o errata (header ${mock.apiKey.header}).` })
    note({ ...base, status: 401, route: null, error: true })
    return
  }
  const hit = matchRoute(mock.routes, method, rest)
  if (!hit) {
    sendJson(res, 404, cors, { error: `Nessuna route per ${method} ${rest}.` })
    note({ ...base, status: 404, route: null, error: true })
    return
  }
  const trigger = parseTrigger(url.searchParams, req.headers as Record<string, string | string[] | undefined>)
  const reply = resolveReply(hit.route, trigger)
  if (reply.delayMs > 0) await sleep(Math.min(reply.delayMs, MAX_MOCK_WAIT_MS))
  const headers: Record<string, string> = { ...cors, 'Content-Type': reply.contentType }
  for (const [k, v] of reply.headers) headers[k] = v
  res.writeHead(reply.status, headers)
  res.end(reply.body)
  note({ ...base, status: reply.status, route: hit.route.path, error: reply.error })
}

export function mockServerState(): MockServerState {
  return { running: server !== null, port, log: [...log] }
}

/** Svuota il registro delle richieste (resta in memoria, non viene salvato). */
export function clearMockLog(): MockServerState {
  log.length = 0
  return mockServerState()
}

/** Avvia il server locale (solo 127.0.0.1) sulla porta indicata. */
export function startMockServer(value: number): Promise<MockServerState> {
  if (server) throw new Error('Il server dei mock è già in funzione.')
  const problem = validPort(value)
  if (problem) throw new Error(problem)
  const instance = http.createServer((req, res) => {
    handle(req, res).catch(() => {
      if (!res.headersSent) sendJson(res, 500, {}, { error: 'Errore interno del mock.' })
      else res.end()
    })
  })
  return new Promise((resolve, reject) => {
    instance.once('error', (e: NodeJS.ErrnoException) => {
      reject(
        new Error(
          e.code === 'EADDRINUSE' ? `La porta ${value} è già in uso.` : `Avvio non riuscito: ${e.message}`,
        ),
      )
    })
    instance.listen(value, MOCK_HOST, () => {
      instance.on('error', () => undefined)
      server = instance
      port = value
      resolve(mockServerState())
    })
  })
}

export function stopMockServer(): Promise<MockServerState> {
  const current = server
  server = null
  port = 0
  if (!current) return Promise.resolve(mockServerState())
  return new Promise((resolve) => {
    current.close(() => resolve(mockServerState()))
    current.closeAllConnections?.()
  })
}
