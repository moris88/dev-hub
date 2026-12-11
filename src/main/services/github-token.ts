import { promises as fs } from 'node:fs'
import path from 'node:path'
import { type GithubTokenStatus, validateTokenShape } from '@shared/github'
import { app, safeStorage } from 'electron'

/**
 * Il token di GitHub sta fuori dalla cartella dati (che può finire in un backup o su un drive sincronizzato):
 * cifrato con `safeStorage` (DPAPI su Windows) in userData. Senza cifratura disponibile non si salva nulla.
 */
const tokenFile = () => path.join(app.getPath('userData'), 'github-token.bin')
const loginFile = () => path.join(app.getPath('userData'), 'github-login.txt')

/**
 * API asincrone di safeStorage (le sincrone sono deprecate da Electron 45; il formato dei dati è lo stesso).
 * Su Linux senza portachiavi (GNOME Keyring/KWallet) Chromium ripiega su `basic_text`, una password fissa
 * uguale per tutti: non è una vera cifratura, quindi conta come non disponibile.
 */
export const encryptionAvailable = async (): Promise<boolean> => {
  try {
    if (process.platform === 'linux' && safeStorage.getSelectedStorageBackend?.() === 'basic_text')
      return false
    return await safeStorage.isAsyncEncryptionAvailable()
  } catch {
    return false
  }
}

export async function tokenStatus(): Promise<GithubTokenStatus> {
  const available = await encryptionAvailable()
  let configured = false
  let login: string | null = null
  try {
    await fs.access(tokenFile())
    configured = true
    login = (await fs.readFile(loginFile(), 'utf-8').catch(() => '')).trim() || null
  } catch {
    // nessun token salvato
  }
  return { available, configured, login }
}

/** Il token in chiaro, solo per il main process; null se non c'è o non si può decifrare. */
export async function readToken(): Promise<string | null> {
  if (!(await encryptionAvailable())) return null
  try {
    const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(await fs.readFile(tokenFile()))
    // chiave ruotata o livello di sicurezza cambiato: si cifra di nuovo il token, se non riesce resta com'è
    if (shouldReEncrypt)
      await fs
        .writeFile(tokenFile(), await safeStorage.encryptStringAsync(result), { mode: 0o600 })
        .catch(() => undefined)
    return result
  } catch {
    return null
  }
}

export async function writeToken(token: string, login: string): Promise<void> {
  const problem = validateTokenShape(token)
  if (problem) throw new Error(problem)
  if (!(await encryptionAvailable()))
    throw new Error(
      'Su questo computer non è disponibile la cifratura di sistema (safeStorage): per sicurezza il token non viene salvato.',
    )
  await fs.writeFile(tokenFile(), await safeStorage.encryptStringAsync(token.trim()), { mode: 0o600 })
  await fs.writeFile(loginFile(), login, 'utf-8')
}

export async function clearToken(): Promise<void> {
  await fs.rm(tokenFile(), { force: true })
  await fs.rm(loginFile(), { force: true })
}
