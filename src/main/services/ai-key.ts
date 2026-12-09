import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, safeStorage } from 'electron'
import { getStorage, hasStorage } from './app-config'
import { encryptionAvailable } from './github-token'

/**
 * La chiave API Anthropic sta cifrata con `safeStorage` (DPAPI su Windows) in userData, come il token di
 * GitHub: mai nella cartella dati (che finisce nei backup o su drive sincronizzati). Una chiave rimasta in
 * chiaro in `settings.json` (versioni precedenti) viene spostata qui e cancellata da lì.
 */
const keyFile = () => path.join(app.getPath('userData'), 'anthropic-key.bin')

async function readEncrypted(): Promise<string> {
  try {
    const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(await fs.readFile(keyFile()))
    if (shouldReEncrypt)
      await fs
        .writeFile(keyFile(), await safeStorage.encryptStringAsync(result), {
          mode: 0o600,
        })
        .catch(() => undefined)
    return result
  } catch {
    return ''
  }
}

/** Sposta nell'archivio cifrato la chiave in chiaro di `settings.json`, se c'è e se la cifratura è disponibile. */
export async function migrateAiKey(): Promise<void> {
  if (!hasStorage() || !(await encryptionAvailable())) return
  const plain = (await getStorage().readSettings()).ai.apiKey.trim()
  if (!plain) return
  // la chiave in chiaro è la più recente (scritta da una versione precedente): sostituisce quella cifrata
  await fs.writeFile(keyFile(), await safeStorage.encryptStringAsync(plain), { mode: 0o600 })
  await getStorage().patchSettings({ aiApiKey: '' })
}

/** La chiave in chiaro, solo per il main process; '' se manca. Senza cifratura resta quella di `settings.json`. */
export async function readAiKey(): Promise<string> {
  await migrateAiKey().catch(() => undefined)
  if (await encryptionAvailable()) {
    const key = await readEncrypted()
    if (key) return key
  }
  return hasStorage() ? (await getStorage().readSettings()).ai.apiKey.trim() : ''
}

export const hasAiKey = async (): Promise<boolean> => (await readAiKey()).length > 0

/** Salva (o con '' toglie) la chiave: solo cifrata, e `settings.json` resta senza. */
export async function writeAiKey(key: string): Promise<void> {
  const clean = key.trim()
  if (!clean) {
    await fs.rm(keyFile(), { force: true })
  } else {
    if (!(await encryptionAvailable()))
      throw new Error(
        'Su questo computer non è disponibile la cifratura di sistema (safeStorage): per sicurezza la chiave non viene salvata.',
      )
    await fs.writeFile(keyFile(), await safeStorage.encryptStringAsync(clean), {
      mode: 0o600,
    })
  }
  if (hasStorage()) await getStorage().patchSettings({ aiApiKey: '' })
}
