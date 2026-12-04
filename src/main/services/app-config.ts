import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { AppState } from '@shared/ipc'
import { app } from 'electron'
import { DataStorage } from './storage'

/** Sostituita in fase di build da electron-vite (`define`); nei test non esiste. */
declare const __BUILD_DATE__: string | undefined

/** Configurazione locale al PC (non nella cartella dati): serve solo a ricordare dove sono i dati. */
interface LocalConfig {
  dataDir: string | null
}

const configFile = () => path.join(app.getPath('userData'), 'app-config.json')
const suggestedDir = () => path.join(app.getPath('documents'), 'DevHub')

let config: LocalConfig = { dataDir: null }
let storage: DataStorage | null = null
let dataDirOk = false

async function saveConfig(): Promise<void> {
  await fs.mkdir(path.dirname(configFile()), { recursive: true })
  await fs.writeFile(configFile(), JSON.stringify(config, null, 2), 'utf-8')
}

/** Legge la cartella scelta e prova ad aprirla. */
export async function loadAppConfig(): Promise<void> {
  try {
    config = {
      dataDir: null,
      ...(JSON.parse(await fs.readFile(configFile(), 'utf-8')) as Partial<LocalConfig>),
    }
  } catch {
    config = { dataDir: null }
  }
  storage = null
  dataDirOk = false
  if (config.dataDir) {
    try {
      const candidate = new DataStorage(config.dataDir)
      await candidate.init()
      storage = candidate
      dataDirOk = true
    } catch {
      dataDirOk = false
    }
  }
}

/** Cambia la cartella dati (la crea se serve). Non sposta né cancella i file della cartella precedente. */
export async function setDataDir(dir: string): Promise<void> {
  const candidate = new DataStorage(path.resolve(dir))
  await candidate.init()
  config.dataDir = candidate.dir
  storage = candidate
  dataDirOk = true
  await saveConfig()
}

export function getStorage(): DataStorage {
  if (!storage) throw new Error('Cartella dati non configurata.')
  return storage
}

export const hasStorage = (): boolean => storage !== null

export function appState(): AppState {
  return {
    dataDir: config.dataDir,
    dataDirOk,
    suggestedDir: suggestedDir(),
    version: app.getVersion(),
    buildDate: typeof __BUILD_DATE__ === 'string' ? __BUILD_DATE__ : '',
  }
}
