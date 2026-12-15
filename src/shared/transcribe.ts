/**
 * Trascrizione diretta delle riunioni: logica pura, senza Electron né file.
 * Il motore è whisper.cpp in locale (vedi PLAN.md); qui si leggono e si formattano i suoi risultati.
 */

export const WHISPER_MODELS = ['base', 'small'] as const
export type WhisperModel = (typeof WHISPER_MODELS)[number]
export const DEFAULT_WHISPER_MODEL: WhisperModel = 'base'

/** Sotto questa durata una registrazione non ha nulla da trascrivere. */
export const MIN_RECORDING_MS = 3000
/** Tetto di sicurezza per una singola registrazione: 4 ore. */
export const MAX_RECORDING_MS = 4 * 60 * 60 * 1000

/** Un pezzo di trascrizione con orario di inizio e fine, in millisecondi dall'inizio dell'audio. */
export interface TranscriptSegment {
  startMs: number
  endMs: number
  text: string
}

/** Stato del motore di trascrizione: serve alla UI per decidere cosa mostrare. */
export interface EngineStatus {
  /** Motivo per cui il motore non è disponibile su questo sistema, o null. */
  unavailableReason: string | null
  binaryReady: boolean
  modelReady: boolean
}

/** Avanzamento dell'installazione: quale file è in scaricamento e quanti byte sono arrivati. */
export interface EngineProgress {
  stage: 'binary' | 'model'
  receivedBytes: number
  /** Dimensione totale se il server la dichiara, altrimenti null (barra indeterminata). */
  totalBytes: number | null
}

/** Lingue offerte in Impostazioni → Trascrizione; `auto` lascia rilevare la lingua a whisper.cpp. */
export const TRANSCRIBE_LANGUAGES = [
  { code: 'auto', label: 'Rilevata automaticamente' },
  { code: 'it', label: 'Italiano' },
  { code: 'en', label: 'Inglese' },
  { code: 'fr', label: 'Francese' },
  { code: 'de', label: 'Tedesco' },
  { code: 'es', label: 'Spagnolo' },
] as const
export type TranscribeLanguage = (typeof TRANSCRIBE_LANGUAGES)[number]['code']

/** Scelte di modello con la dimensione del download, mostrate in Impostazioni. */
export const WHISPER_MODEL_OPTIONS: Record<WhisperModel, { label: string; download: string }> = {
  base: { label: 'Base: più veloce, meno preciso', download: 'circa 160 MB' },
  small: { label: 'Small: più preciso, più lento', download: 'circa 500 MB' },
}

export interface TranscribeSettings {
  model: WhisperModel
  language: TranscribeLanguage
  /** Id del microfono scelto (`deviceId` del browser); stringa vuota = microfono predefinito. */
  microphoneId: string
}

export const DEFAULT_TRANSCRIBE_SETTINGS: TranscribeSettings = {
  model: DEFAULT_WHISPER_MODEL,
  language: 'auto',
  microphoneId: '',
}

/** Valori salvati letti in modo difensivo: modello o lingua sconosciuti tornano ai predefiniti. */
export function normalizeTranscribeSettings(
  raw: Partial<TranscribeSettings> | undefined,
): TranscribeSettings {
  const language = TRANSCRIBE_LANGUAGES.find((item) => item.code === raw?.language)?.code ?? 'auto'
  const microphoneId = typeof raw?.microphoneId === 'string' ? raw.microphoneId.slice(0, MAX_DEVICE_ID) : ''
  return {
    model: parseWhisperModel(raw?.model) ?? DEFAULT_WHISPER_MODEL,
    language,
    microphoneId,
  }
}

/** Lunghezza massima di un deviceId salvato (quelli del browser sono hash di 64 caratteri). */
const MAX_DEVICE_ID = 300

/** Percentuale 0–100 dell'avanzamento, o null se la dimensione totale non è nota. */
export function progressPercent(progress: EngineProgress): number | null {
  if (!progress.totalBytes || progress.totalBytes <= 0) return null
  return Math.min(100, Math.round((progress.receivedBytes / progress.totalBytes) * 100))
}

export function parseWhisperModel(raw: unknown): WhisperModel | null {
  return WHISPER_MODELS.find((model) => model === raw) ?? null
}

/** Motivo per cui la registrazione non è disponibile su questo sistema, o null se lo è. */
export function recordingUnavailableReason(platform: string): string | null {
  return platform === 'win32' ? null : 'La registrazione è disponibile solo su Windows.'
}

/** Errore sulla durata di una registrazione appena fermata, o null se è valida. */
export function recordingDurationError(durationMs: number): string | null {
  if (!Number.isFinite(durationMs)) return 'Durata della registrazione non valida.'
  if (durationMs < MIN_RECORDING_MS) return 'Registrazione troppo breve: non c’è nulla da trascrivere.'
  if (durationMs > MAX_RECORDING_MS) return 'Registrazione oltre il limite di 4 ore.'
  return null
}

/** Orologio hh:mm:ss a partire da millisecondi. */
export function formatClock(ms: number): string {
  const total = Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
}

/** Marcatori che whisper inserisce al posto del parlato: non vanno nella trascrizione. */
const NOISE_MARKERS = /\[(?:BLANK_AUDIO|SILENCE)\]/gi

/** Toglie i marcatori di silenzio e normalizza gli spazi. */
export function cleanText(text: string): string {
  return text.replace(NOISE_MARKERS, ' ').replace(/\s+/g, ' ').trim()
}

function segmentOf(item: unknown): TranscriptSegment | null {
  if (typeof item !== 'object' || item === null) return null
  if (!('offsets' in item) || !('text' in item)) return null
  const { offsets, text } = item
  if (typeof text !== 'string' || typeof offsets !== 'object' || offsets === null) return null
  if (!('from' in offsets) || !('to' in offsets)) return null
  const { from, to } = offsets
  if (typeof from !== 'number' || typeof to !== 'number') return null
  const clean = cleanText(text)
  if (!clean) return null
  return { startMs: from, endMs: to, text: clean }
}

/**
 * Legge l'output JSON di whisper.cpp (`transcription[].offsets` in millisecondi).
 * Ignora i pezzi malformati e quelli senza parlato.
 */
export function parseWhisperJson(raw: unknown): TranscriptSegment[] {
  if (typeof raw !== 'object' || raw === null || !('transcription' in raw)) return []
  const list = raw.transcription
  if (!Array.isArray(list)) return []
  return list.flatMap((item) => {
    const segment = segmentOf(item)
    return segment ? [segment] : []
  })
}

/** Testo della trascrizione: una riga per segmento, con l'orario d'inizio tra parentesi quadre. */
export function segmentsToText(segments: TranscriptSegment[]): string {
  return [...segments]
    .sort((a, b) => a.startMs - b.startMs)
    .filter((segment) => segment.text)
    .map((segment) => `[${formatClock(segment.startMs)}] ${segment.text}`)
    .join('\n')
}
