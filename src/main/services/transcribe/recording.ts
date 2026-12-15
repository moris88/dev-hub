import { randomUUID } from 'node:crypto'
import { type FileHandle, mkdir, open, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { app } from 'electron'
import { MAX_RECORDING_MS, recordingUnavailableReason } from '../../../shared/transcribe'
import { PCM_BYTES_PER_MS, WAV_HEADER_BYTES, wavHeader } from '../../../shared/wav'

interface Recording {
  ownerId: number
  path: string
  handle: FileHandle
  pcmBytes: number
  /** Coda delle scritture: ogni blocco parte dopo il precedente. */
  writes: Promise<void>
  failed: boolean
}

/** Un solo blocco audio: circa 256 ms di PCM a 16 kHz, con margine. */
const MAX_CHUNK_BYTES = 64 * 1024
const MAX_PCM_BYTES = MAX_RECORDING_MS * PCM_BYTES_PER_MS

const recordings = new Map<string, Recording>()

/** Ci sono registrazioni in corso: il gestore dell'audio di sistema è attivo solo in questo caso. */
export function hasActiveRecording(): boolean {
  return recordings.size > 0
}

function recordingsDir(): string {
  return join(app.getPath('userData'), 'transcribe', 'recordings')
}

function ownRecording(ownerId: number, id: string): Recording {
  const recording = recordings.get(id)
  if (!recording || recording.ownerId !== ownerId) throw new Error('Registrazione non trovata.')
  return recording
}

/**
 * Apre un file WAV temporaneo: l'intestazione è riservata e si scrive alla fine,
 * quando si conosce la durata. Il file vive in `userData` ed è rimosso dopo la trascrizione.
 */
export async function startRecording(ownerId: number): Promise<string> {
  const reason = recordingUnavailableReason(process.platform)
  if (reason) throw new Error(reason)
  const dir = recordingsDir()
  await mkdir(dir, { recursive: true })
  const id = randomUUID()
  const path = join(dir, `${id}.wav`)
  const handle = await open(path, 'w+')
  await handle.write(new Uint8Array(WAV_HEADER_BYTES), 0, WAV_HEADER_BYTES, 0)
  recordings.set(id, {
    ownerId,
    path,
    handle,
    pcmBytes: 0,
    writes: Promise.resolve(),
    failed: false,
  })
  return id
}

/** Aggiunge un blocco di PCM 16 bit mono 16 kHz alla registrazione. */
export async function appendRecording(ownerId: number, id: string, chunk: Uint8Array): Promise<void> {
  const recording = ownRecording(ownerId, id)
  if (chunk.byteLength === 0 || chunk.byteLength > MAX_CHUNK_BYTES)
    throw new Error('Blocco audio non valido.')
  if (recording.pcmBytes + chunk.byteLength > MAX_PCM_BYTES) {
    await cancelRecording(ownerId, id)
    throw new Error('Registrazione oltre il limite di 4 ore: interrotta.')
  }
  // Prenota offset e posto nella coda prima di aspettare: i blocchi in volo non si sovrappongono né si invertono.
  const offset = WAV_HEADER_BYTES + recording.pcmBytes
  recording.pcmBytes += chunk.byteLength
  const write = recording.writes.then(() => recording.handle.write(chunk, 0, chunk.byteLength, offset))
  recording.writes = write.then(
    () => undefined,
    () => {
      recording.failed = true
    },
  )
  await write
}

/** Chiude la registrazione, scrive l'intestazione e restituisce il file e la durata. */
export async function finishRecording(
  ownerId: number,
  id: string,
): Promise<{ path: string; durationMs: number }> {
  const recording = ownRecording(ownerId, id)
  recordings.delete(id)
  // Le scritture ancora in coda finiscono prima della chiusura, altrimenti il file perde dati.
  await recording.writes
  try {
    if (recording.failed) {
      await rm(recording.path, { force: true })
      throw new Error('Registrazione danneggiata: scrittura non riuscita.')
    }
    await recording.handle.write(wavHeader(recording.pcmBytes), 0, WAV_HEADER_BYTES, 0)
  } finally {
    await recording.handle.close()
  }
  return {
    path: recording.path,
    durationMs: recording.pcmBytes / PCM_BYTES_PER_MS,
  }
}

/** Annulla la registrazione e rimuove il file. */
export async function cancelRecording(ownerId: number, id: string): Promise<void> {
  const recording = ownRecording(ownerId, id)
  recordings.delete(id)
  await recording.handle.close().catch(() => undefined)
  await rm(recording.path, { force: true })
}

/** Alla chiusura dell'app: nessuna registrazione resta a metà su disco. */
export async function discardAllRecordings(): Promise<void> {
  const all = [...recordings.values()]
  recordings.clear()
  for (const recording of all) {
    await recording.handle.close().catch(() => undefined)
    await rm(recording.path, { force: true })
  }
}
