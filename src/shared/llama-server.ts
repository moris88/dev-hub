/**
 * Binario di llama.cpp («llama-server») gestito dall'app. Logica pura: nessun download né processo qui.
 */

export const LLAMA_BUILD = 'b13816'
const RELEASE_URL = `https://github.com/ggml-org/llama.cpp/releases/download/${LLAMA_BUILD}`

export interface LlamaBinary {
  platform: 'win32' | 'linux'
  /** Nome dell'asset nella release. */
  fileName: string
  url: string
  sizeBytes: number
  sha256: string
  /** Impronta letta da un download reale su questo sistema. Se false, va verificata prima della distribuzione. */
  verified: boolean
  /** Eseguibile dentro l'archivio estratto. */
  executable: string
}

export const LLAMA_BINARIES: readonly LlamaBinary[] = [
  {
    platform: 'win32',
    fileName: `llama-${LLAMA_BUILD}-bin-win-cpu-x64.zip`,
    url: `${RELEASE_URL}/llama-${LLAMA_BUILD}-bin-win-cpu-x64.zip`,
    sizeBytes: 27_823_313,
    sha256: '1f49881d952e0450dd2718ac75ee618b0c7a2ce2e835a5c4ed27e36d2c9df727',
    verified: true,
    executable: 'llama-server.exe',
  },
  {
    platform: 'linux',
    fileName: `llama-${LLAMA_BUILD}-bin-ubuntu-x64.tar.gz`,
    url: `${RELEASE_URL}/llama-${LLAMA_BUILD}-bin-ubuntu-x64.tar.gz`,
    sizeBytes: 24_880_768,
    sha256: '62055a9a9e32a113010d2de49c3aaf21cc50be28ce66e39d6f45ecf0955ccfb3',
    verified: false,
    executable: 'llama-server',
  },
]

export function binaryFor(platform: string): LlamaBinary | null {
  return LLAMA_BINARIES.find((b) => b.platform === platform) ?? null
}

/** Finestra di contesto di llama-server: circa 0,6 GB di RAM in più per un modello 3B, adatta a un PC medio. */
export const LLAMA_CONTEXT_TOKENS = 16_384
/** Limiti della finestra di contesto scelta dall'utente: sotto 4096 non c'è spazio utile, sopra 128k la RAM non regge. */
export const LLAMA_MIN_CONTEXT = 4_096
export const LLAMA_MAX_CONTEXT = 131_072

/** Finestra di contesto del motore integrato, in token: un valore non valido torna al predefinito. */
export function normalizeLlamaContext(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return LLAMA_CONTEXT_TOKENS
  return Math.min(LLAMA_MAX_CONTEXT, Math.max(LLAMA_MIN_CONTEXT, Math.round(n)))
}
/** Limiti di sicurezza sui download: binario e modello. */
export const LLAMA_MAX_BINARY_BYTES = 200_000_000
export const LLAMA_MAX_MODEL_BYTES = 12_000_000_000

export interface LlamaStatus {
  /** Esiste un binario per questo sistema. */
  supported: boolean
  binaryReady: boolean
  /** File GGUF scelto in Impostazioni (vuoto = predefinito del catalogo). */
  modelFile: string
  modelReady: boolean
  running: boolean
  port: number | null
  /** Ultimo errore di avvio, con il finale dell'output del server (vuoto se nessuno). */
  error: string
}

/** Da dove scaricare un modello: voce del catalogo oppure URL https di un file .gguf. */
export type LlamaDownloadSource = { catalogId: string } | { url: string }

/** Legge la sorgente ricevuta dalla UI; qualunque altra forma è un errore. */
export function parseLlamaSource(value: unknown): LlamaDownloadSource {
  const o = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  if (typeof o.catalogId === 'string' && o.catalogId) return { catalogId: o.catalogId }
  if (typeof o.url === 'string' && o.url) return { url: o.url }
  throw new Error('Scegli un modello del catalogo o incolla un indirizzo .gguf.')
}

export interface LlamaProgress {
  stage: 'binary' | 'model'
  receivedBytes: number
  totalBytes: number | null
}

export const LLAMA_MIN_PORT = 1024
export const LLAMA_MAX_PORT = 65_535

export function validPort(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isInteger(value) && value >= LLAMA_MIN_PORT && value <= LLAMA_MAX_PORT
  )
}

/**
 * Argomenti di llama-server: solo loopback, porta scelta dall'app, finestra di contesto dalle impostazioni.
 * Nessun valore arriva dal testo dell'utente, tranne il percorso del modello già verificato dall'app.
 */
export function llamaServerArgs(options: {
  modelPath: string
  port: number
  contextTokens: number
}): string[] {
  if (!validPort(options.port)) throw new Error('Porta non valida per llama-server.')
  return [
    '-m',
    options.modelPath,
    '--host',
    '127.0.0.1',
    '--port',
    String(options.port),
    '-c',
    String(Math.round(options.contextTokens)),
  ]
}
