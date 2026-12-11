import type { UpdateCheckResult } from '@shared/ipc'
import { app, dialog } from 'electron'
import { autoUpdater } from 'electron-updater'
import { confirmQuit } from './app-lifecycle'

const CHECK_EVERY_MS = 6 * 60 * 60_000
const FIRST_CHECK_DELAY_MS = 15_000

let timer: NodeJS.Timeout | null = null
let configured = false
let downloadedVersion: string | null = null

function configure(): void {
  if (configured) return
  configured = true
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('update-downloaded', (info) => {
    downloadedVersion = info.version
    void dialog
      .showMessageBox({
        type: 'info',
        title: 'Dev Hub',
        message: `È pronta la versione ${info.version}`,
        detail: "Riavvia per installarla. In alternativa verrà installata alla prossima chiusura dell'app.",
        buttons: ['Riavvia e installa', 'Più tardi'],
        defaultId: 0,
        cancelId: 1,
      })
      .then(({ response }) => {
        if (response !== 0) return
        confirmQuit() // niente conferma di uscita: l'utente ha già scelto di riavviare
        autoUpdater.quitAndInstall()
      })
  })
}

/** Cerca aggiornamenti tra le release GitHub. `manual` = richiesta dall'utente (restituisce un messaggio). */
export async function checkForUpdates(manual = false): Promise<UpdateCheckResult> {
  if (!app.isPackaged) {
    return { ok: false, message: "Gli aggiornamenti funzionano solo nell'app installata, non in sviluppo." }
  }
  configure()
  if (downloadedVersion) {
    return {
      ok: true,
      message: `La versione ${downloadedVersion} è già scaricata: verrà installata alla chiusura.`,
    }
  }
  try {
    const result = await autoUpdater.checkForUpdates()
    const latest = result?.updateInfo.version
    if (result?.isUpdateAvailable && latest) {
      return {
        ok: true,
        message: `Trovata la versione ${latest}: la sto scaricando, ti avviso a fine download.`,
      }
    }
    return { ok: true, message: `Sei già all'ultima versione (${app.getVersion()}).` }
  } catch (error) {
    // Il controllo automatico fallisce in silenzio (offline, repo privato, nessuna release).
    const message = error instanceof Error ? error.message.split('\n')[0] : 'Errore sconosciuto.'
    // L'ultima release non ha i file per questo sistema (es. una release solo Windows letta da Linux).
    if (/Cannot find latest[\w-]*\.yml/i.test(message))
      return {
        ok: false,
        message: manual ? "L'ultima release non ha ancora l'aggiornamento per questo sistema operativo." : '',
      }
    return { ok: false, message: manual ? `Controllo non riuscito: ${message}` : '' }
  }
}

/** Attiva o ferma il controllo periodico (all'avvio dopo qualche secondo, poi ogni 6 ore). */
export function scheduleUpdateChecks(enabled: boolean): void {
  if (timer) clearInterval(timer)
  timer = null
  if (!enabled || !app.isPackaged) return
  setTimeout(() => void checkForUpdates(), FIRST_CHECK_DELAY_MS)
  timer = setInterval(() => void checkForUpdates(), CHECK_EVERY_MS)
}
