import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { WhisperModel } from '../../../shared/transcribe'

export interface ModelFile {
  fileName: string
  url: string
  /** Checksum SHA-256 verificato sulla pagina del file. Senza checksum il modello non si scarica. */
  sha256: string | null
  sizeMb: number
}

/** Modelli ggml di whisper.cpp dal repository ufficiale su Hugging Face. */
export const MODEL_FILES: Record<WhisperModel, ModelFile> = {
  base: {
    fileName: 'ggml-base.bin',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin',
    sha256: '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe',
    sizeMb: 148,
  },
  small: {
    fileName: 'ggml-small.bin',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin',
    sha256: '1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b',
    sizeMb: 488,
  },
}

/** Tetto ai byte scaricati: un file più grande del modello previsto viene fermato. */
const MAX_DOWNLOAD_BYTES = 600 * 1024 * 1024

export function modelPathFor(dir: string, model: WhisperModel): string {
  return join(dir, MODEL_FILES[model].fileName)
}

/** Il modello è presente e non vuoto. La verifica del checksum avviene al download, non a ogni avvio. */
export async function modelReady(dir: string, model: WhisperModel): Promise<boolean> {
  try {
    const info = await stat(modelPathFor(dir, model))
    return info.isFile() && info.size > 0
  } catch {
    return false
  }
}

export interface VerifiedDownload {
  url: string
  dest: string
  sha256: string
  signal?: AbortSignal
  onProgress?: (receivedBytes: number, totalBytes: number | null) => void
}

/** Blocchi di uno stream HTTP, letti con un reader esplicito. */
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

const NETWORK_MESSAGE = 'Download non riuscito: controlla la connessione a internet e riprova.'

/**
 * Errori di rete di fetch e dello stream (`TypeError`, es. «fetch failed») diventano un messaggio
 * in italiano. Gli annullamenti e gli errori già in italiano passano invariati.
 */
function networkError(error: unknown): Error {
  if (error instanceof Error && error.name === 'AbortError') return error
  if (error instanceof TypeError) return new Error(NETWORK_MESSAGE)
  return error instanceof Error ? error : new Error(NETWORK_MESSAGE)
}

/**
 * Scarica in `dest.part`, verifica il SHA-256 e solo allora rinomina.
 * Se qualcosa va storto (rete, checksum, annullamento) il file parziale viene rimosso.
 */
export async function downloadVerified(opts: VerifiedDownload): Promise<void> {
  const partPath = `${opts.dest}.part`
  await mkdir(dirname(opts.dest), { recursive: true })
  try {
    const response = await fetch(opts.url, { signal: opts.signal }).catch((error: unknown) => {
      throw networkError(error)
    })
    if (!response.ok || !response.body) {
      throw new Error(`Download del modello non riuscito (HTTP ${response.status}).`)
    }
    const totalBytes = Number(response.headers.get('content-length')) || null
    if (totalBytes !== null && totalBytes > MAX_DOWNLOAD_BYTES) {
      throw new Error('Il file del modello è più grande del previsto.')
    }
    const hash = createHash('sha256')
    let received = 0
    const counter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        received += chunk.length
        if (received > MAX_DOWNLOAD_BYTES) {
          callback(new Error('Il file del modello è più grande del previsto.'))
          return
        }
        hash.update(chunk)
        opts.onProgress?.(received, totalBytes)
        callback(null, chunk)
      },
    })
    await pipeline(Readable.from(chunksOf(response.body)), counter, createWriteStream(partPath)).catch(
      (error: unknown) => {
        throw networkError(error)
      },
    )
    if (hash.digest('hex') !== opts.sha256) {
      throw new Error('Il file scaricato non corrisponde al checksum atteso: non è stato installato.')
    }
    await rename(partPath, opts.dest)
  } catch (error) {
    await rm(partPath, { force: true })
    throw error
  }
}

/** Scarica il modello nella cartella indicata, se ha un checksum verificato. */
export function downloadModel(
  dir: string,
  model: WhisperModel,
  options: Pick<VerifiedDownload, 'signal' | 'onProgress'> = {},
): Promise<void> {
  const file = MODEL_FILES[model]
  if (!file.sha256) {
    return Promise.reject(new Error(`Il modello «${model}» non è ancora disponibile per il download.`))
  }
  return downloadVerified({
    ...options,
    url: file.url,
    dest: modelPathFor(dir, model),
    sha256: file.sha256,
  })
}
