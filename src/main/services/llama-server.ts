import { type ChildProcess, execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createWriteStream, promises as fs } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'
import {
  customModelUrl,
  findCatalogModel,
  LLAMA_DEFAULT_MODEL_ID,
  LLAMA_MODEL_EXTENSION,
} from '@shared/llama-models'
import {
  binaryFor,
  LLAMA_MAX_BINARY_BYTES,
  LLAMA_MAX_MODEL_BYTES,
  type LlamaDownloadSource,
  type LlamaProgress,
  type LlamaStatus,
  llamaServerArgs,
  normalizeLlamaContext,
} from '@shared/llama-server'
import { app } from 'electron'
import { aiLog } from './ai-log'
import { getStorage } from './app-config'
import { extractZip } from './zip-file'

const execFileAsync = promisify(execFile)

/** Attesa massima perché il server carichi il modello e risponda a /health. */
const READY_TIMEOUT_MS = 180_000
const READY_POLL_MS = 500
const STDERR_KEEP = 2_000

const rootDir = () => path.join(app.getPath('userData'), 'llama')
const binDir = () => path.join(rootDir(), 'bin')
const modelsDir = () => path.join(rootDir(), 'models')

/** Eseguibile dentro la cartella del binario, secondo il sistema. */
function binPath(): string | null {
  const bin = binaryFor(process.platform)
  return bin ? path.join(binDir(), bin.executable) : null
}

async function isFile(file: string): Promise<boolean> {
  try {
    return (await fs.stat(file)).isFile()
  } catch {
    return false
  }
}

/** File del modello scelto: quello in Impostazioni, o il predefinito del catalogo. */
async function chosenModelFile(): Promise<string> {
  const stored = (await getStorage().readSettings()).ai.llamaModelFile
  return stored || (findCatalogModel(LLAMA_DEFAULT_MODEL_ID)?.fileName ?? '')
}

export async function listLlamaModels(): Promise<string[]> {
  const names = await fs.readdir(modelsDir()).catch(() => [] as string[])
  return names.filter((n) => n.toLowerCase().endsWith(LLAMA_MODEL_EXTENSION)).sort()
}

/** Stato per l'interfaccia: binario, modello, processo ed eventuale errore dell'ultimo avvio. */
export async function llamaStatus(): Promise<LlamaStatus> {
  const bin = binPath()
  const modelFile = await chosenModelFile()
  return {
    supported: binaryFor(process.platform) !== null,
    binaryReady: bin !== null && (await isFile(bin)),
    modelFile,
    modelReady: modelFile !== '' && (await isFile(path.join(modelsDir(), modelFile))),
    running: child !== null && port !== null,
    port,
    error: lastError,
  }
}

/* ───────────── download ───────────── */

/** Blocchi di uno stream HTTP, letti con un reader esplicito (come nel motore di trascrizione). */
async function* chunksOf(body: ReadableStream<Uint8Array>): AsyncGenerator<Uint8Array> {
  const reader = body.getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      yield value
    }
  } finally {
    reader.releaseLock()
  }
}

/** Scarica in un file temporaneo e restituisce il SHA-256; il file finale esiste solo se il download è completo. */
async function downloadFile(
  url: string,
  dest: string,
  maxBytes: number,
  onProgress: (receivedBytes: number, totalBytes: number | null) => void,
): Promise<string> {
  await fs.mkdir(path.dirname(dest), { recursive: true })
  const partPath = `${dest}.part`
  try {
    const response = await fetch(url).catch(() => {
      throw new Error('Download non riuscito: controlla la connessione.')
    })
    if (!response.ok || !response.body) throw new Error(`Download non riuscito (HTTP ${response.status}).`)
    const totalBytes = Number(response.headers.get('content-length')) || null
    if (totalBytes !== null && totalBytes > maxBytes)
      throw new Error('Il file è più grande del limite consentito.')
    const hash = createHash('sha256')
    let received = 0
    const counter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        received += chunk.length
        if (received > maxBytes) {
          callback(new Error('Il file è più grande del limite consentito.'))
          return
        }
        hash.update(chunk)
        onProgress(received, totalBytes)
        callback(null, chunk)
      },
    })
    await pipeline(Readable.from(chunksOf(response.body)), counter, createWriteStream(partPath))
    const digest = hash.digest('hex')
    await fs.rename(partPath, dest)
    return digest
  } catch (error) {
    await fs.rm(partPath, { force: true })
    throw error
  }
}

/** Installa il binario di llama.cpp per questo sistema, con impronta verificata. */
export async function installLlamaBinary(onProgress?: (p: LlamaProgress) => void): Promise<void> {
  const bin = binaryFor(process.platform)
  if (!bin)
    throw new Error('Il motore integrato non è disponibile per questo sistema: usa LM Studio o l’API.')
  const archive = path.join(rootDir(), bin.fileName)
  const digest = await downloadFile(bin.url, archive, LLAMA_MAX_BINARY_BYTES, (receivedBytes, totalBytes) =>
    onProgress?.({ stage: 'binary', receivedBytes, totalBytes }),
  )
  try {
    if (digest !== bin.sha256)
      throw new Error('Il file scaricato non corrisponde al checksum atteso: non è stato installato.')
    await fs.rm(binDir(), { recursive: true, force: true })
    if (bin.fileName.endsWith('.zip')) await extractZip(archive, binDir())
    else await execFileAsync('tar', ['-xzf', archive, '-C', binDir()], { windowsHide: true })
    if (process.platform !== 'win32') await fs.chmod(path.join(binDir(), bin.executable), 0o755)
  } finally {
    await fs.rm(archive, { force: true })
  }
  if (!(await isFile(path.join(binDir(), bin.executable))))
    throw new Error('Il motore scaricato non contiene l’eseguibile atteso.')
}

/**
 * Scarica un modello: dal catalogo (impronta obbligatoria) oppure da un URL https personalizzato.
 * Il file personalizzato non ha un’impronta nota: si restituisce il SHA-256 calcolato, da mostrare all'utente.
 */
export async function downloadLlamaModel(
  source: LlamaDownloadSource,
  onProgress?: (p: LlamaProgress) => void,
): Promise<{ fileName: string; sha256: string }> {
  let url: string
  let fileName: string
  let expected: string | null = null
  if ('catalogId' in source) {
    const catalog = findCatalogModel(source.catalogId)
    if (!catalog) throw new Error('Modello non presente nel catalogo.')
    url = catalog.url
    fileName = catalog.fileName
    expected = catalog.sha256
  } else {
    const checked = customModelUrl(source.url)
    if (!checked.ok) throw new Error(checked.error)
    url = checked.url
    fileName = checked.fileName
  }
  const target = path.join(modelsDir(), fileName)
  const digest = await downloadFile(url, target, LLAMA_MAX_MODEL_BYTES, (receivedBytes, totalBytes) =>
    onProgress?.({ stage: 'model', receivedBytes, totalBytes }),
  )
  if (expected && digest !== expected) {
    await fs.rm(target, { force: true })
    throw new Error('Il modello scaricato non corrisponde al checksum atteso: è stato eliminato.')
  }
  return { fileName, sha256: digest }
}

/** Sceglie il modello da usare; accetta solo file già presenti nella cartella dei modelli. */
export async function setLlamaModel(fileName: unknown): Promise<void> {
  if (typeof fileName !== 'string' || !fileName) throw new Error('Modello non valido.')
  if (!(await listLlamaModels()).includes(fileName)) throw new Error('Il modello non è ancora scaricato.')
  await stopLlama()
  await getStorage().patchSettings({ aiLlamaModelFile: fileName })
}

/* ───────────── processo ───────────── */

let child: ChildProcess | null = null
let port: number | null = null
let starting: Promise<number> | null = null
let lastError = ''
let stderrTail = ''

/** Porta libera sul loopback, scelta dal sistema. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.unref()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      server.close(() =>
        address && typeof address === 'object'
          ? resolve(address.port)
          : reject(new Error('Porta non disponibile.')),
      )
    })
  })
}

async function healthy(p: number): Promise<boolean> {
  try {
    const res = await fetch(`http://127.0.0.1:${p}/health`, { signal: AbortSignal.timeout(2_000) })
    return res.ok
  } catch {
    return false
  }
}

async function waitReady(p: number, proc: ChildProcess): Promise<void> {
  const deadline = Date.now() + READY_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (proc.exitCode !== null)
      throw new Error(`llama-server si è fermato: ${stderrTail.trim().slice(-400) || 'nessun messaggio.'}`)
    if (await healthy(p)) return
    await new Promise((r) => setTimeout(r, READY_POLL_MS))
  }
  throw new Error('llama-server non è pronto in tempo: il modello è troppo grande per questo computer?')
}

/** Avvia llama-server con il modello scelto (una sola istanza). Ritorna la porta. */
export function startLlama(): Promise<number> {
  if (child && port !== null) return Promise.resolve(port)
  if (starting) return starting
  starting = (async () => {
    lastError = ''
    const exe = binPath()
    const modelFile = await chosenModelFile()
    if (!exe || !(await isFile(exe)))
      throw new Error('Motore integrato non installato: installalo dalle impostazioni.')
    const modelPath = path.join(modelsDir(), modelFile)
    if (!modelFile || !(await isFile(modelPath)))
      throw new Error('Modello non scaricato: scaricalo dalle impostazioni.')
    const p = await freePort()
    const contextTokens = normalizeLlamaContext((await getStorage().readSettings()).ai.llamaContextTokens)
    stderrTail = ''
    const proc = spawn(exe, llamaServerArgs({ modelPath, port: p, contextTokens }), {
      cwd: binDir(),
      windowsHide: true,
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'ignore', 'pipe'],
    })
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderrTail = (stderrTail + chunk.toString('utf8')).slice(-STDERR_KEEP)
    })
    proc.on('exit', (code, signal) => {
      // Uno stop voluto azzera «child» prima di uscire: qui resta solo il caso in cui il motore si chiude da solo.
      if (child === proc) {
        child = null
        port = null
        aiLog('llama', `il motore si è fermato da solo (${signal ?? `codice ${code}`})`)
        lastError = `Il motore si è fermato da solo (${signal ?? `codice ${code}`}): ${stderrTail.trim().slice(-400) || 'nessun messaggio dal motore.'}`
      }
    })
    child = proc
    port = p
    aiLog('llama', `avvio llama-server sulla porta ${p}, contesto ${contextTokens} token`)
    try {
      await waitReady(p, proc)
      aiLog('llama', 'llama-server pronto')
      return p
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error)
      aiLog('llama', `avvio non riuscito: ${lastError}`)
      await stopLlama()
      throw new Error(lastError)
    }
  })().finally(() => {
    starting = null
  })
  return starting
}

/** Ferma il processo (albero intero su Windows, gruppo di processi su Linux). */
export async function stopLlama(): Promise<void> {
  const proc = child
  child = null
  port = null
  if (!proc || proc.pid === undefined) return
  if (process.platform === 'win32') {
    await execFileAsync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true }).catch(
      () => undefined,
    )
  } else {
    try {
      process.kill(-proc.pid, 'SIGTERM')
    } catch {
      proc.kill('SIGTERM')
    }
  }
}

/** Indirizzo dell'endpoint OpenAI-compatibile; avvia il server se non è già in funzione. */
/** Ultimo errore noto del motore (anche se si è fermato da solo), per spiegare un collegamento caduto. */
export function llamaFailureDetail(): string {
  return lastError
}

export async function llamaBaseUrl(): Promise<string> {
  return `http://127.0.0.1:${await startLlama()}/v1`
}
