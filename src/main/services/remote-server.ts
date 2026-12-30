// Accesso remoto: server HTTP sulla rete locale, protetto da un token generato a ogni avvio.
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { copyFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import http from 'node:http'
import { networkInterfaces } from 'node:os'
import { basename, extname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import {
  isIpv4,
  isTextFileName,
  parseTextSend,
  REMOTE_BLOCK_MS,
  REMOTE_DEFAULT_PORT,
  REMOTE_MAX_FAILS,
  REMOTE_MAX_JSON,
  REMOTE_MAX_TEXT,
  REMOTE_MAX_UPLOAD,
  type RemoteAddress,
  type RemoteFile,
  type RemoteStartInput,
  type RemoteState,
  remoteUrl,
  safeFileName,
  sortAddresses,
  textFileName,
  uniqueName,
  validPort,
} from '@shared/remote'
import { getStorage } from './app-config'
import { handleData } from './remote-api'

type Notify = (channel: string) => void

interface Running {
  server: http.Server
  /** `null` = server senza codice di accesso (solo rete). */
  token: string | null
  address: string
  port: number
}

let current: Running | null = null
const clients = new Map<string, string>()
const fails = new Map<string, { count: number; until: number }>()
let onChange: () => void = () => undefined

export const INBOX_DIR = 'remote-inbox'
export const inboxDir = (): string => join(getStorage().dir, INBOX_DIR)

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'",
}

/** Indirizzi IPv4 non interni (Wi-Fi, Ethernet…) con il nome dell'adattatore, prima quelli reali. */
export function lanAddresses(): RemoteAddress[] {
  const out: RemoteAddress[] = []
  for (const [name, list] of Object.entries(networkInterfaces()))
    for (const n of list ?? []) if (n.family === 'IPv4' && !n.internal) out.push({ address: n.address, name })
  return sortAddresses(out)
}

export function remoteState(): RemoteState {
  return {
    running: current !== null,
    address: current?.address ?? null,
    url: current ? remoteUrl(current.address, current.port, current.token) : null,
    addresses: lanAddresses(),
    port: current?.port ?? REMOTE_DEFAULT_PORT,
    clients: [...clients].map(([ip, lastSeen]) => ({ ip, lastSeen })),
    requireToken: current ? current.token !== null : true,
  }
}

function send(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
  })
  res.end(JSON.stringify(body))
}

function authorized(req: http.IncomingMessage, token: string): boolean {
  const m = /^Bearer ([A-Za-z0-9_-]{16,128})$/.exec(req.headers.authorization ?? '')
  if (!m?.[1]) return false
  const a = Buffer.from(m[1])
  const b = Buffer.from(token)
  return a.length === b.length && timingSafeEqual(a, b)
}

async function readJson(req: http.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > REMOTE_MAX_JSON) throw new Error('Richiesta troppo grande.')
    chunks.push(chunk as Buffer)
  }
  if (!size) return null
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

/** Riceve un testo dal dispositivo e lo salva come file .txt nella cartella di scambio. */
async function handleText(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  if (req.method !== 'POST') return send(res, 405, { error: 'Operazione non disponibile.' })
  let text: string
  try {
    text = parseTextSend(await readJson(req))
  } catch (e) {
    return send(res, 400, {
      error: e instanceof Error ? e.message : 'Testo non valido.',
    })
  }
  const dir = inboxDir()
  await mkdir(dir, { recursive: true })
  const taken = new Set((await readdir(dir)).map((n) => n.toLowerCase()))
  const name = uniqueName(textFileName(new Date()), taken)
  await writeFile(join(dir, name), text, { encoding: 'utf8', flag: 'wx' })
  onChange()
  send(res, 200, { name })
}

/** Legge un testo ricevuto per «Copia testo» sul PC: solo .txt nella cartella di scambio. */
export async function readInboxText(raw: string): Promise<string> {
  const safe = safeFileName(raw)
  if (!safe || !isTextFileName(safe)) throw new Error('File di testo non valido.')
  const file = (await listInbox()).find((f) => f.name === safe)
  if (!file) throw new Error('File non trovato.')
  if (file.size > REMOTE_MAX_TEXT) throw new Error('Testo troppo grande per essere copiato.')
  return readFile(join(inboxDir(), safe), 'utf8')
}

export async function listInbox(): Promise<RemoteFile[]> {
  const dir = inboxDir()
  await mkdir(dir, { recursive: true })
  const out: RemoteFile[] = []
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (!e.isFile() || e.name.endsWith('.part')) continue
    const s = await stat(join(dir, e.name))
    out.push({ name: e.name, size: s.size, modifiedAt: s.mtime.toISOString() })
  }
  return out.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))
}

async function handleFiles(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  name: string | undefined,
): Promise<void> {
  const dir = inboxDir()
  await mkdir(dir, { recursive: true })
  if (req.method === 'GET' && !name) return send(res, 200, await listInbox())
  if (req.method === 'GET' && name) {
    const safe = safeFileName(decodeURIComponent(name))
    const files = safe ? await listInbox() : []
    const file = files.find((f) => f.name === safe)
    if (!safe || !file) return send(res, 404, { error: 'File non trovato.' })
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': 'application/octet-stream',
      'Content-Length': file.size,
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(safe)}`,
    })
    await pipeline(createReadStream(join(dir, safe)), res)
    return
  }
  if (req.method === 'POST' && !name) {
    const header = req.headers['x-file-name']
    const raw = typeof header === 'string' ? decodeURIComponent(header) : ''
    const safe = safeFileName(raw)
    if (!safe) return send(res, 400, { error: 'Nome file non valido.' })
    const length = Number(req.headers['content-length'] ?? 0)
    if (length > REMOTE_MAX_UPLOAD) return send(res, 413, { error: 'File troppo grande (max 50 MB).' })
    const taken = new Set((await readdir(dir)).map((n) => n.toLowerCase()))
    const final = uniqueName(safe, taken)
    const part = join(dir, `${randomBytes(8).toString('hex')}.part`)
    let size = 0
    req.on('data', (c: Buffer) => {
      size += c.length
      if (size > REMOTE_MAX_UPLOAD) req.destroy(new Error('File troppo grande (max 50 MB).'))
    })
    try {
      await pipeline(req, createWriteStream(part, { flags: 'wx' }))
      await rename(part, join(dir, final))
    } catch (e) {
      await rm(part, { force: true })
      if (!res.headersSent)
        send(res, 400, {
          error: e instanceof Error ? e.message : 'Upload non riuscito.',
        })
      return
    }
    onChange()
    return send(res, 200, { name: final })
  }
  send(res, 405, { error: 'Operazione non disponibile.' })
}

/** Statici della SPA: in produzione da out/renderer, in sviluppo dal dev server di Vite. */
async function serveStatic(res: http.ServerResponse, path: string): Promise<void> {
  const devUrl = process.env.ELECTRON_RENDERER_URL
  const target = path === '/' ? '/remote.html' : path
  if (devUrl) {
    const upstream = await fetch(new URL(target, devUrl)).catch(() => null)
    if (!upstream?.ok) return send(res, 404, { error: 'Non trovato.' })
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      // Il dev server usa script inline per React Refresh: in sviluppo la CSP si allenta.
      'Content-Security-Policy': "default-src 'self' 'unsafe-inline'",
      'Content-Type': upstream.headers.get('content-type') ?? 'application/octet-stream',
    })
    res.end(Buffer.from(await upstream.arrayBuffer()))
    return
  }
  const root = join(__dirname, '../renderer')
  // Solo percorsi semplici: niente `..`, barre rovesciate o caratteri strani.
  if (!/^\/[A-Za-z0-9._/-]*$/.test(target) || target.includes('..')) return send(res, 404, {})
  const allowed = target === '/remote.html' || target.startsWith('/assets/')
  if (!allowed) return send(res, 404, { error: 'Non trovato.' })
  const file = join(root, target)
  const s = await stat(file).catch(() => null)
  if (!s?.isFile()) return send(res, 404, { error: 'Non trovato.' })
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
    'Content-Length': s.size,
  })
  await pipeline(createReadStream(file), res)
}

function handler(notify: Notify) {
  return async (req: http.IncomingMessage, res: http.ServerResponse) => {
    const run = current
    if (!run) return send(res, 503, {})
    const ip = req.socket.remoteAddress ?? '?'
    try {
      const url = new URL(req.url ?? '/', 'http://localhost')
      if (!url.pathname.startsWith('/api/')) return await serveStatic(res, url.pathname)

      const block = fails.get(ip)
      if (block && block.until > Date.now()) return send(res, 429, { error: 'Troppi tentativi.' })
      if (run.token !== null && !authorized(req, run.token)) {
        const count = (block?.count ?? 0) + 1
        fails.set(ip, {
          count,
          until: count >= REMOTE_MAX_FAILS ? Date.now() + REMOTE_BLOCK_MS : 0,
        })
        return send(res, 401, {
          error: 'Accesso non autorizzato: inquadra di nuovo il QR code.',
        })
      }
      fails.delete(ip)
      const isNew = !clients.has(ip)
      clients.set(ip, new Date().toISOString())
      if (isNew) onChange()

      const parts = url.pathname.slice('/api/'.length).split('/').filter(Boolean)
      if (parts[0] === 'ping') return send(res, 200, { ok: true })
      if (parts[0] === 'files') return await handleFiles(req, res, parts[1])
      if (parts[0] === 'text') return await handleText(req, res)
      const method = req.method ?? 'GET'
      const body = method === 'POST' || method === 'PATCH' ? await readJson(req) : null
      const result = await handleData(method, parts, url.searchParams, body, notify)
      send(res, result.status, result.body)
    } catch (e) {
      if (!res.headersSent)
        send(res, 500, {
          error: e instanceof Error ? e.message : 'Errore interno.',
        })
      else res.destroy()
    }
  }
}

export async function startRemote(input: RemoteStartInput, notify: Notify): Promise<RemoteState> {
  if (current) return remoteState()
  if (!isIpv4(input?.address) || !lanAddresses().some((a) => a.address === input.address))
    throw new Error('Indirizzo di rete non valido.')
  if (!validPort(input.port)) throw new Error('Porta non valida (1024-65535).')
  getStorage()
  const server = http.createServer(handler(notify))
  server.requestTimeout = 10 * 60_000
  await new Promise<void>((resolve, reject) => {
    server.once('error', (e: NodeJS.ErrnoException) =>
      reject(new Error(e.code === 'EADDRINUSE' ? `La porta ${input.port} è già in uso.` : e.message)),
    )
    server.listen(input.port, input.address, resolve)
  })
  current = {
    server,
    token: input.requireToken === false ? null : randomBytes(32).toString('base64url'),
    address: input.address,
    port: input.port,
  }
  clients.clear()
  fails.clear()
  return remoteState()
}

export async function stopRemote(): Promise<RemoteState> {
  const run = current
  current = null
  clients.clear()
  if (run) {
    run.server.closeAllConnections()
    await new Promise<void>((resolve) => run.server.close(() => resolve()))
  }
  return remoteState()
}

/** Copia file scelti sul PC nella cartella di scambio (nomi resi unici). */
export async function copyToInbox(paths: string[]): Promise<void> {
  const dir = inboxDir()
  await mkdir(dir, { recursive: true })
  const taken = new Set((await readdir(dir)).map((n) => n.toLowerCase()))
  for (const p of paths) {
    const safe = safeFileName(basename(p))
    if (!safe) continue
    const name = uniqueName(safe, taken)
    taken.add(name.toLowerCase())
    await copyFile(p, join(dir, name))
  }
  onChange()
}

export async function removeFromInbox(name: string): Promise<void> {
  const safe = safeFileName(name)
  if (!safe) throw new Error('Nome file non valido.')
  await rm(join(inboxDir(), safe), { force: true })
}

/**
 * Scollega un dispositivo: il token in uso viene sostituito, quindi tutti i dispositivi
 * devono inquadrare il nuovo QR code per rientrare (il token è unico per avvio).
 */
export function revokeClient(ip: string): RemoteState {
  // Senza codice di accesso non c'è niente da revocare: il dispositivo resta libero.
  if (!current || current.token === null) return remoteState()
  current.token = randomBytes(32).toString('base64url')
  clients.delete(ip)
  onChange()
  return remoteState()
}

/** Avvisa la UI desktop quando cambiano dispositivi o file ricevuti. */
export function setRemoteListener(listener: () => void): void {
  onChange = listener
}
