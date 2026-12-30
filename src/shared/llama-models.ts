/**
 * Modelli GGUF per il motore «llama-server» (Impostazioni → Intelligenza artificiale).
 * Catalogo predefinito con impronta verificata, oppure un URL HTTPS di un file .gguf scelto dall'utente.
 * Logica pura: nessun download qui.
 */

export interface LlamaModel {
  id: string
  label: string
  /** Nome del file nella cartella dei modelli. */
  fileName: string
  url: string
  sizeBytes: number
  /** SHA-256 del file: obbligatorio per il catalogo, verificato dopo il download. */
  sha256: string
  /** RAM di sistema consigliata per usarlo senza rallentamenti. */
  recommendedRamGb: number
  note: string
}

const QWEN_CODER_REPO = 'https://huggingface.co/Qwen'

export const LLAMA_DEFAULT_MODEL_ID = 'qwen2.5-coder-3b-q4km'

export const LLAMA_CATALOG: readonly LlamaModel[] = [
  {
    id: LLAMA_DEFAULT_MODEL_ID,
    label: 'Qwen2.5-Coder 3B (predefinito)',
    fileName: 'qwen2.5-coder-3b-instruct-q4_k_m.gguf',
    url: `${QWEN_CODER_REPO}/Qwen2.5-Coder-3B-Instruct-GGUF/resolve/main/qwen2.5-coder-3b-instruct-q4_k_m.gguf`,
    sizeBytes: 2_104_932_800,
    sha256: '724fb256bec1ff062b2f65e4569e871ad2e95ab2a3989723d1769c54294730b7',
    recommendedRamGb: 8,
    note: 'Specializzato in codice. Adatto a un PC con 8 GB di RAM.',
  },
  {
    id: 'qwen2.5-coder-7b-q4km',
    label: 'Qwen2.5-Coder 7B',
    fileName: 'qwen2.5-coder-7b-instruct-q4_k_m.gguf',
    url: `${QWEN_CODER_REPO}/Qwen2.5-Coder-7B-Instruct-GGUF/resolve/main/qwen2.5-coder-7b-instruct-q4_k_m.gguf`,
    sizeBytes: 4_683_073_536,
    sha256: '509287f78cb4d4cf6b3843734733b914b2c158e43e22a7f4bf5e963800894d3c',
    recommendedRamGb: 16,
    note: 'Più preciso, ma richiede più memoria: consigliato con 16 GB di RAM.',
  },
]

export const LLAMA_MODEL_EXTENSION = '.gguf'
const MAX_URL_LENGTH = 2_000

export type CustomModelUrl = { ok: true; url: string; fileName: string } | { ok: false; error: string }

/** Nome di file sicuro ricavato dall'ultimo segmento del percorso: solo lettere, cifre, punto, trattino e underscore. */
export function safeModelFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? ''
  return base
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^[._]+/, '')
    .slice(0, 120)
}

/**
 * Accetta solo https con un file .gguf nel percorso, senza credenziali, query o frammenti.
 * Il file scaricato non viene verificato da un'impronta nota: l'app ne mostra l'SHA-256 a fine download.
 */
export function customModelUrl(value: unknown): CustomModelUrl {
  if (typeof value !== 'string' || !value.trim()) return { ok: false, error: 'Inserisci un indirizzo.' }
  const text = value.trim()
  if (text.length > MAX_URL_LENGTH) return { ok: false, error: 'Indirizzo troppo lungo.' }
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return { ok: false, error: 'Indirizzo non valido.' }
  }
  if (url.protocol !== 'https:') return { ok: false, error: 'Serve un indirizzo https.' }
  if (url.username || url.password) return { ok: false, error: 'L’indirizzo non può contenere credenziali.' }
  if (url.search || url.hash) return { ok: false, error: 'L’indirizzo non può contenere query o frammenti.' }
  const last = decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() ?? '')
  if (!last.toLowerCase().endsWith(LLAMA_MODEL_EXTENSION))
    return { ok: false, error: 'Il file deve avere estensione .gguf.' }
  const fileName = safeModelFileName(last)
  if (!fileName || fileName === LLAMA_MODEL_EXTENSION)
    return { ok: false, error: 'Nome del file non valido.' }
  return { ok: true, url: url.toString(), fileName }
}

export function findCatalogModel(id: unknown): LlamaModel | null {
  return LLAMA_CATALOG.find((m) => m.id === id) ?? null
}

/** Dimensione leggibile in GB o MB, per mostrarla prima di ogni download. */
export function formatModelSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—'
  return bytes >= 1_000_000_000
    ? `${(bytes / 1_000_000_000).toFixed(2)} GB`
    : `${Math.round(bytes / 1_000_000)} MB`
}
