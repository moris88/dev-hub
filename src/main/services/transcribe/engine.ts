import { rm, stat } from 'node:fs/promises'
import { cpus } from 'node:os'
import { join } from 'node:path'
import AdmZip from 'adm-zip'
import { app } from 'electron'
import {
  type EngineProgress,
  type EngineStatus,
  recordingUnavailableReason,
  type TranscribeSettings,
  type TranscriptSegment,
  type WhisperModel,
} from '../../../shared/transcribe'
import { getStorage } from '../app-config'
import { downloadModel, downloadVerified, modelPathFor, modelReady } from './models'
import { runWhisper, WHISPER_BINARY } from './whisper'

const MAX_THREADS = 8

/** Modello e lingua scelti in Impostazioni → Trascrizione. */
async function chosenSettings(): Promise<TranscribeSettings> {
  return (await getStorage().readSettings()).transcribe
}

function rootDir(): string {
  return join(app.getPath('userData'), 'transcribe')
}

function binDir(): string {
  return join(rootDir(), 'bin')
}

function modelsDir(): string {
  return join(rootDir(), 'models')
}

/** Percorso di whisper-cli.exe dopo l'estrazione dello zip. */
function binPath(): string {
  return join(binDir(), ...WHISPER_BINARY.exeInArchive.split('/'))
}

async function fileExists(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile()
  } catch {
    return false
  }
}

/** Stato del motore per il modello scelto, o per `model` se indicato. */
export async function engineStatus(model?: WhisperModel): Promise<EngineStatus> {
  const chosen = model ?? (await chosenSettings()).model
  return {
    unavailableReason: recordingUnavailableReason(process.platform),
    binaryReady: await fileExists(binPath()),
    modelReady: await modelReady(modelsDir(), chosen),
  }
}

/** Scarica il binario (verificato con il suo checksum) e il modello, senza ripetere un’installazione in corso. */
let installing: Promise<void> | null = null

/** Intervallo minimo tra due segnalazioni di avanzamento, per non inondare la UI. */
const PROGRESS_EVERY_MS = 250

/** Installa motore e modello (`model` o quello scelto in Impostazioni), con l'avanzamento se richiesto. */
export function installEngine(
  model?: WhisperModel,
  onProgress?: (progress: EngineProgress) => void,
): Promise<void> {
  if (installing) return installing
  installing = (async () => {
    const chosen = model ?? (await chosenSettings()).model
    await installParts(chosen, throttled(onProgress))
  })().finally(() => {
    installing = null
  })
  return installing
}

/** Riduce la frequenza delle segnalazioni; l'ultima (fine download) passa sempre. */
function throttled(
  onProgress: ((progress: EngineProgress) => void) | undefined,
): ((progress: EngineProgress) => void) | undefined {
  if (!onProgress) return undefined
  let last = 0
  return (progress) => {
    const now = Date.now()
    if (progress.totalBytes !== null && progress.receivedBytes >= progress.totalBytes) {
      last = now
      onProgress(progress)
    } else if (now - last >= PROGRESS_EVERY_MS) {
      last = now
      onProgress(progress)
    }
  }
}

async function installParts(
  model: WhisperModel,
  onProgress: ((progress: EngineProgress) => void) | undefined,
): Promise<void> {
  const reason = recordingUnavailableReason(process.platform)
  if (reason) throw new Error(reason)
  if (!(await fileExists(binPath()))) await installBinary(onProgress)
  if (!(await modelReady(modelsDir(), model))) {
    await downloadModel(modelsDir(), model, {
      onProgress:
        onProgress &&
        ((receivedBytes, totalBytes) => onProgress({ stage: 'model', receivedBytes, totalBytes })),
    })
  }
}

async function installBinary(onProgress: ((progress: EngineProgress) => void) | undefined): Promise<void> {
  const zipPath = join(rootDir(), WHISPER_BINARY.asset)
  await downloadVerified({
    url: WHISPER_BINARY.url,
    dest: zipPath,
    sha256: WHISPER_BINARY.sha256,
    onProgress:
      onProgress &&
      ((receivedBytes, totalBytes) => onProgress({ stage: 'binary', receivedBytes, totalBytes })),
  })
  try {
    new AdmZip(zipPath).extractAllTo(binDir(), true)
  } finally {
    await rm(zipPath, { force: true })
  }
  if (!(await fileExists(binPath()))) throw new Error('Il motore scaricato non contiene l’eseguibile atteso.')
}

/** Trascrive un WAV 16 kHz mono in segmenti, con il motore e il modello installati. */
export async function transcribeWav(wavPath: string): Promise<TranscriptSegment[]> {
  const { model, language } = await chosenSettings()
  const status = await engineStatus(model)
  if (status.unavailableReason) throw new Error(status.unavailableReason)
  if (!status.binaryReady || !status.modelReady) throw new Error('Motore di trascrizione non installato.')
  return runWhisper({
    binPath: binPath(),
    modelPath: modelPathFor(modelsDir(), model),
    wavPath,
    outBase: `${wavPath}.out`,
    language,
    threads: Math.max(1, Math.min(MAX_THREADS, cpus().length)),
  })
}
