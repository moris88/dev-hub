import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, safeStorage } from 'electron'
import { encryptionAvailable } from './github-token'

/**
 * Le password delle caselle stanno fuori dalla cartella dati (che entra nel backup): un solo file in userData,
 * con ogni password cifrata da `safeStorage`. Senza cifratura di sistema non si salva nulla.
 */
const secretsFile = () => path.join(app.getPath('userData'), 'mail-secrets.json')

async function readMap(): Promise<Record<string, string>> {
  try {
    const raw = JSON.parse(await fs.readFile(secretsFile(), 'utf-8')) as unknown
    if (!raw || typeof raw !== 'object') return {}
    return Object.fromEntries(
      Object.entries(raw as Record<string, unknown>).filter(
        (e): e is [string, string] => typeof e[1] === 'string',
      ),
    )
  } catch {
    return {}
  }
}

async function writeMap(map: Record<string, string>): Promise<void> {
  await fs.writeFile(secretsFile(), `${JSON.stringify(map)}\n`, { mode: 0o600 })
}

export async function mailPasswordSaved(accountId: string): Promise<boolean> {
  return Boolean((await readMap())[accountId])
}

export async function saveMailPassword(accountId: string, password: string): Promise<void> {
  if (!(await encryptionAvailable()))
    throw new Error(
      'Su questo computer non è disponibile la cifratura di sistema (safeStorage): per sicurezza la password non viene salvata.',
    )
  const map = await readMap()
  const encrypted = await safeStorage.encryptStringAsync(password)
  map[accountId] = Buffer.from(encrypted).toString('base64')
  await writeMap(map)
}

/** La password in chiaro, solo per il main process; null se non c'è o non si può decifrare. */
export async function readMailPassword(accountId: string): Promise<string | null> {
  const stored = (await readMap())[accountId]
  if (!stored || !(await encryptionAvailable())) return null
  try {
    const { result } = await safeStorage.decryptStringAsync(Buffer.from(stored, 'base64'))
    return result
  } catch {
    return null
  }
}

export async function removeMailPassword(accountId: string): Promise<void> {
  const map = await readMap()
  if (!(accountId in map)) return
  delete map[accountId]
  await writeMap(map)
}
