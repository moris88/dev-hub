import { spawn } from 'node:child_process'
import { readFile, rm } from 'node:fs/promises'
import { parseWhisperJson, type TranscriptSegment } from '../../../shared/transcribe'

/**
 * Binario whisper.cpp fissato alla release ufficiale ggml-org/whisper.cpp.
 * Il checksum è quello pubblicato da GitHub per l'asset: va verificato prima del primo uso.
 */
export const WHISPER_BINARY = {
  release: 'b5907',
  asset: 'whisper-bin-x64.zip',
  url: 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip',
  sha256: 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b',
  /** Percorso dell'eseguibile dentro lo zip: la release lo mette in una sottocartella `Release`. */
  exeInArchive: 'Release/whisper-cli.exe',
} as const

export interface WhisperRun {
  /** Percorso assoluto di whisper-cli.exe. */
  binPath: string
  /** Modello ggml in formato .bin. */
  modelPath: string
  /** WAV 16 kHz mono. */
  wavPath: string
  /** Base del file di output: whisper scrive `<outBase>.json`. */
  outBase: string
  /** Codice lingua a due lettere o `auto`. */
  language: string
  threads: number
  signal?: AbortSignal
}

const LANGUAGE = /^(auto|[a-z]{2})$/
const MAX_THREADS = 64

/** Argomenti di whisper-cli: nessuna stringa dell'utente finisce nella shell, solo valori validati. */
export function whisperArgs(run: Omit<WhisperRun, 'binPath' | 'signal'>): string[] {
  if (!LANGUAGE.test(run.language)) throw new Error('Lingua di trascrizione non valida.')
  if (!Number.isInteger(run.threads) || run.threads < 1 || run.threads > MAX_THREADS) {
    throw new Error('Numero di thread non valido.')
  }
  return [
    '-m',
    run.modelPath,
    '-f',
    run.wavPath,
    '-l',
    run.language,
    '-t',
    String(run.threads),
    '-oj',
    '-of',
    run.outBase,
    '-np',
  ]
}

/** Esegue whisper-cli su un WAV e restituisce i segmenti. Il file JSON temporaneo viene sempre rimosso. */
export function runWhisper(run: WhisperRun): Promise<TranscriptSegment[]> {
  const args = whisperArgs(run)
  const jsonPath = `${run.outBase}.json`
  return new Promise((resolve, reject) => {
    if (run.signal?.aborted) return reject(new Error('Trascrizione annullata.'))
    const child = spawn(run.binPath, args, {
      windowsHide: true,
      stdio: 'ignore',
    })
    const onAbort = () => child.kill()
    run.signal?.addEventListener('abort', onAbort, { once: true })

    child.on('error', () => {
      run.signal?.removeEventListener('abort', onAbort)
      reject(new Error('Impossibile avviare il motore di trascrizione.'))
    })

    child.on('close', (code) => {
      run.signal?.removeEventListener('abort', onAbort)
      if (run.signal?.aborted) return reject(new Error('Trascrizione annullata.'))
      if (code !== 0) return reject(new Error('Trascrizione non riuscita.'))
      readOutput(jsonPath).then(resolve, reject)
    })
  })
}

async function readOutput(jsonPath: string): Promise<TranscriptSegment[]> {
  try {
    const raw: unknown = JSON.parse(await readFile(jsonPath, 'utf8'))
    return parseWhisperJson(raw)
  } catch {
    throw new Error('Il motore di trascrizione non ha prodotto un risultato leggibile.')
  } finally {
    await rm(jsonPath, { force: true })
  }
}
