import { rm, stat } from 'node:fs/promises'
import { cpus } from 'node:os'
import { join } from 'node:path'
import AdmZip from 'adm-zip'
import { app } from 'electron'
import {
  DEFAULT_WHISPER_MODEL,
  type EngineStatus,
  recordingUnavailableReason,
  type TranscriptSegment,
  type WhisperModel,
} from '../../../shared/transcribe'
import { downloadModel, downloadVerified, modelPathFor, modelReady } from './models'
import { runWhisper, WHISPER_BINARY } from './whisper'

const MAX_THREADS = 8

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

export async function engineStatus(model: WhisperModel = DEFAULT_WHISPER_MODEL): Promise<EngineStatus> {
  return {
    unavailableReason: recordingUnavailableReason(process.platform),
    binaryReady: await fileExists(binPath()),
    modelReady: await modelReady(modelsDir(), model),
  }
}

/** Scarica il binario (verificato con il suo checksum) e il modello, senza ripetere un’installazione in corso. */
let installing: Promise<void> | null = null

export function installEngine(model: WhisperModel = DEFAULT_WHISPER_MODEL): Promise<void> {
  if (installing) return installing
  installing = installParts(model).finally(() => {
    installing = null
  })
  return installing
}

async function installParts(model: WhisperModel): Promise<void> {
  const reason = recordingUnavailableReason(process.platform)
  if (reason) throw new Error(reason)
  if (!(await fileExists(binPath()))) await installBinary()
  if (!(await modelReady(modelsDir(), model))) await downloadModel(modelsDir(), model)
}

async function installBinary(): Promise<void> {
  const zipPath = join(rootDir(), WHISPER_BINARY.asset)
  await downloadVerified({
    url: WHISPER_BINARY.url,
    dest: zipPath,
    sha256: WHISPER_BINARY.sha256,
  })
  try {
    new AdmZip(zipPath).extractAllTo(binDir(), true)
  } finally {
    await rm(zipPath, { force: true })
  }
  if (!(await fileExists(binPath()))) throw new Error('Il motore scaricato non contiene l’eseguibile atteso.')
}

/** Trascrive un WAV 16 kHz mono in segmenti, con il motore e il modello installati. */
export async function transcribeWav(
  wavPath: string,
  model: WhisperModel = DEFAULT_WHISPER_MODEL,
): Promise<TranscriptSegment[]> {
  const status = await engineStatus(model)
  if (status.unavailableReason) throw new Error(status.unavailableReason)
  if (!status.binaryReady || !status.modelReady) throw new Error('Motore di trascrizione non installato.')
  return runWhisper({
    binPath: binPath(),
    modelPath: modelPathFor(modelsDir(), model),
    wavPath,
    outBase: `${wavPath}.out`,
    language: 'auto',
    threads: Math.max(1, Math.min(MAX_THREADS, cpus().length)),
  })
}
