import { app, type BrowserWindow, powerMonitor } from 'electron'
import { registerIpcHandlers } from './ipc/register'
import { loadAiEngine } from './services/ai-engine-default'
import { migrateAiKey } from './services/ai-key'
import { startAlarms, stopAlarms } from './services/alarms'
import { stopMockServer } from './services/api-mock'
import { getStorage, hasStorage, loadAppConfig } from './services/app-config'
import { askToQuit, isQuitting, markSessionEnding } from './services/app-lifecycle'
import { realignBars, setBarActionRunner, startBar, stopBar } from './services/bar'
import { startClipboardHistory, stopClipboardHistory } from './services/clipboard-history'
import { setupContextMenu } from './services/context-menu'
import { stopAllPackageRuns } from './services/git-packages'
import { startGcal, stopGcal } from './services/google-calendar'
import { stopLlama } from './services/llama-server'
import { registerMusicProtocol, registerMusicScheme } from './services/music'
import { stopAllGlobalInstalls } from './services/node-packages'
import { applyNodeBinToPath } from './services/node-path'
import { applyQuickShortcut, disposeQuickCapture } from './services/quick-capture'
import { startReminders, stopReminders } from './services/reminders'
import { stopRemote } from './services/remote-server'
import { stopAllSnippets } from './services/snippets-run'
import { closeSqlDatabases } from './services/sql'
import { markAppQuitting, restoreStickyWindows } from './services/sticky-manager'
import { stopAllTerminals } from './services/terminal'
import { startTimers, stopTimers } from './services/timers'
import { discardAllRecordings } from './services/transcribe/recording'
import { installSystemAudioHandler } from './services/transcribe/system-audio'
import { createTrayRunner } from './services/tray-actions'
import { scheduleUpdateChecks } from './services/updater'
import { notifyMaximized, onNativeMaximize } from './services/window-fit'
import { loadWindowStates } from './services/window-state-store'
import { createTray, refreshTrayMenu } from './tray'
import { APP_USER_MODEL_ID, createMainWindow } from './window'

// Schema dei brani musicali: va dichiarato prima che l'app sia pronta.
registerMusicScheme()

// In sviluppo la CSP è tolta di proposito (React Refresh e HMR, vedi electron.vite.config.ts):
// l'avviso di Electron sulla CSP mancante lì non serve. Nell'app installata la CSP c'è e l'avviso non esiste.
if (!app.isPackaged) process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true'

// Una sola istanza: due processi non devono scrivere gli stessi file.
const gotLock = app.requestSingleInstanceLock()

if (!gotLock) {
  app.quit()
} else {
  let mainWindow: BrowserWindow | null = null

  /** Ogni cambio di stato della finestra (massimizza, tutto schermo) riporta la barra di sistema al suo bordo. */
  function watchMainWindow(win: BrowserWindow): BrowserWindow {
    win.on('maximize', () => {
      onNativeMaximize(win)
      realignBars()
    })
    win.on('unmaximize', realignBars)
    win.on('enter-full-screen', realignBars)
    win.on('leave-full-screen', realignBars)
    // Al caricamento (anche dopo un ricaricamento) il renderer riceve lo stato corrente dei pulsanti.
    win.webContents.on('did-finish-load', () => notifyMaximized(win))
    return win
  }

  /** Mostra la finestra principale: la ricrea se non esiste più, altrimenti la riporta in primo piano. */
  function showMainWindow(): BrowserWindow {
    if (!mainWindow || mainWindow.isDestroyed()) mainWindow = watchMainWindow(createMainWindow())
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
    return mainWindow
  }

  app.on('second-instance', () => void showMainWindow())
  setupContextMenu()

  app.on('before-quit', (event) => {
    if (isQuitting()) {
      // Uscita confermata: i post-it chiusi ora non devono risultare chiusi dall'utente.
      markAppQuitting()
      return
    }
    event.preventDefault()
    void askToQuit()
  })

  app.whenReady().then(async () => {
    // Stesso id dell'appId di electron-builder: collegamento del menu Start, icona nella barra delle applicazioni e notifiche.
    app.setAppUserModelId(APP_USER_MODEL_ID)
    // pnpm, npm e yarn della versione di Node di riferimento, prima di qualunque comando dell'app
    applyNodeBinToPath()
    installSystemAudioHandler()
    // Spegnimento o riavvio di Windows: lì non si può chiedere conferma, quindi si esce direttamente.
    powerMonitor.on('shutdown', markSessionEnding)

    await loadAppConfig()
    await loadAiEngine()
    await loadWindowStates()
    registerIpcHandlers(showMainWindow)
    registerMusicProtocol()
    mainWindow = watchMainWindow(createMainWindow())
    // Stesse azioni per il menu dell'icona e per la barra di sistema.
    const runTrayAction = createTrayRunner(showMainWindow)
    setBarActionRunner(runTrayAction)
    createTray(showMainWindow, () => void askToQuit(), runTrayAction)

    // I post-it aperti all'uscita precedente tornano sul desktop (solo se la cartella dati è disponibile).
    if (hasStorage()) {
      const notes = await getStorage().listNotes()
      restoreStickyWindows(notes.filter((n) => !n.deletedAt).map((n) => n.id))
    }

    // Promemoria nativi e scorciatoia globale (le impostazioni stanno nella cartella dati).
    startReminders(showMainWindow)
    startAlarms(showMainWindow)
    startTimers()
    void startClipboardHistory().catch(() => undefined)
    void startBar().catch(() => undefined)
    void startGcal()
    if (hasStorage()) {
      const { reminders } = await getStorage().readSettings()
      refreshTrayMenu((await getStorage().readSettings()).tray.items)
      applyQuickShortcut(reminders.quickCapture, reminders.quickShortcut)
      scheduleUpdateChecks((await getStorage().readSettings()).autoUpdate)
      // chiave Anthropic rimasta in chiaro in settings.json (versioni precedenti) → archivio cifrato
      void migrateAiKey().catch(() => undefined)
    }

    app.on('activate', showMainWindow)
  })

  app.on('will-quit', () => {
    scheduleUpdateChecks(false)
    stopReminders()
    stopAlarms()
    stopGcal()
    void discardAllRecordings()
    void stopMockServer()
    void stopRemote()
    stopTimers()
    stopClipboardHistory()
    stopBar()
    disposeQuickCapture()
    stopAllSnippets()
    stopAllGlobalInstalls()
    stopAllTerminals()
    void stopLlama()
    stopAllPackageRuns()
    closeSqlDatabases()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
