import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { newNote, newTask } from '@shared/factories'
import { type BackupResult, IPC } from '@shared/ipc'
import type { CollectionName, Note } from '@shared/types'
import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import * as ai from '../services/ai'
import { appState, getStorage, setDataDir } from '../services/app-config'
import {
  addAttachment,
  addFromPaths,
  attachmentPath,
  readAttachment,
  removeAttachment,
  removeTaskAttachments,
} from '../services/attachments'
import { backupFileName, createBackupZip, restoreBackupZip } from '../services/backup'
import { overlayDone, overlayShot, pickScreenColor } from '../services/color-picker'
import { listDocs } from '../services/docs'
import { applyQuickShortcut, closeQuickWindow, openQuickWindow } from '../services/quick-capture'
import { closeStickyWindow, isCollapsed, openStickyWindow, toggleCollapse } from '../services/sticky-manager'
import { ID_PATTERN, toPublicSettings } from '../services/storage'
import { checkForUpdates, scheduleUpdateChecks } from '../services/updater'

/** Avvisa tutte le finestre aperte che le note sono cambiate, così ricaricano l'elenco. */
const RISKY_EXTENSIONS = /\.(exe|bat|cmd|com|msi|ps1|vbs|vbe|js|jse|jar|lnk|scr|hta|reg|wsf|cpl|dll)$/i

function broadcast(channel: string): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel)
  }
}

const parentOf = (event: Electron.IpcMainInvokeEvent) =>
  BrowserWindow.fromWebContents(event.sender) ?? undefined

async function pickDirectory(event: Electron.IpcMainInvokeEvent, title: string): Promise<string | null> {
  const win = parentOf(event)
  const options: Electron.OpenDialogOptions = { title, properties: ['openDirectory', 'createDirectory'] }
  const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
  return result.canceled ? null : (result.filePaths[0] ?? null)
}

/** Collega i canali IPC ai servizi. Il main è l'unico punto di accesso al filesystem. */
export function registerIpcHandlers(showMainWindow: () => BrowserWindow): void {
  // ───── App / cartella dati ─────
  ipcMain.handle(IPC.docs.list, () => listDocs())
  ipcMain.handle(IPC.colorPicker.pick, () => pickScreenColor())
  ipcMain.handle(IPC.colorPicker.shot, (event) => overlayShot(event.sender.id))
  ipcMain.handle(IPC.colorPicker.done, (event, hex: string | null) => overlayDone(event.sender.id, hex))
  ipcMain.handle(IPC.app.getState, () => appState())
  ipcMain.handle(IPC.app.pickDirectory, (event) =>
    pickDirectory(event, 'Scegli la cartella dei dati di Dev Hub'),
  )
  ipcMain.handle(IPC.app.setDataDir, async (_event, dir: string) => {
    if (typeof dir !== 'string' || !path.isAbsolute(dir)) throw new Error('Percorso non valido.')
    await setDataDir(dir)
    broadcast(IPC.events.dataDirChanged)
    return appState()
  })
  ipcMain.handle(IPC.app.openDataDir, async () => {
    const { dataDir } = appState()
    if (dataDir) await shell.openPath(dataDir)
  })

  // ───── Dati ─────
  ipcMain.handle(IPC.data.loadAll, () => getStorage().loadAll())
  ipcMain.handle(IPC.data.writeCollection, (_event, name: CollectionName, items: never[]) =>
    getStorage().writeCollection(name, items),
  )
  ipcMain.handle(IPC.data.saveSettings, async (_event, patch) => {
    const saved = await getStorage().patchSettings(patch)
    if (patch?.autoUpdate !== undefined) scheduleUpdateChecks(saved.autoUpdate)
    if (patch?.reminders) applyQuickShortcut(saved.reminders.quickCapture, saved.reminders.quickShortcut)
    return toPublicSettings(saved)
  })

  // ───── Cattura rapida (scorciatoia globale) ─────
  ipcMain.handle(IPC.quick.saveNote, async (_event, text: string) => {
    const content = String(text ?? '').trim()
    if (!content) return
    await getStorage().saveNote(newNote({ content: content.slice(0, 20000) }))
    broadcast(IPC.events.notesChanged)
    closeQuickWindow()
  })
  ipcMain.handle(IPC.quick.saveTask, async (_event, title: string) => {
    const text = String(title ?? '').trim()
    if (!text) return
    const storage = getStorage()
    const tasks = await storage.readCollection('tasks')
    await storage.writeCollection('tasks', [...tasks, newTask({ title: text.slice(0, 300) })])
    // Il renderer ricarica tutti i dati: così non sovrascrive il nuovo task con una copia vecchia.
    broadcast(IPC.events.dataDirChanged)
    closeQuickWindow()
  })
  ipcMain.handle(IPC.updates.check, () => checkForUpdates(true))
  ipcMain.handle(IPC.quick.close, () => closeQuickWindow())
  ipcMain.handle(IPC.quick.open, () => openQuickWindow())
  ipcMain.handle(IPC.data.saveWeek, (_event, key: string, week) => getStorage().saveWeek(key, week))
  ipcMain.handle(IPC.data.deleteWeek, (_event, key: string) => getStorage().deleteWeek(key))

  // ───── Note ─────
  ipcMain.handle(IPC.notes.list, () => getStorage().listNotes())
  ipcMain.handle(IPC.notes.save, async (_event, note: Note) => {
    // Il main imposta updatedAt: il renderer non può falsificarlo.
    const saved = await getStorage().saveNote(note)
    if (saved.deletedAt) closeStickyWindow(saved.id) // una nota nel cestino non resta sul desktop
    broadcast(IPC.events.notesChanged)
    return saved
  })
  ipcMain.handle(IPC.notes.remove, async (_event, id: string) => {
    await getStorage().removeNote(id)
    await removeTaskAttachments(id).catch(() => undefined) // i file allegati vanno via con la nota
    closeStickyWindow(id) // chiude il post-it solo dopo che il file è stato eliminato
    broadcast(IPC.events.notesChanged)
  })

  // ───── AI ─────
  ipcMain.handle(IPC.ai.status, async () => {
    const s = await getStorage().readSettings()
    return { hasKey: s.ai.apiKey.length > 0, model: s.ai.model }
  })
  ipcMain.handle(IPC.ai.testKey, () => ai.testKey())
  ipcMain.handle(IPC.ai.estimate, (_event, input) => ai.estimateProject(input))
  ipcMain.handle(IPC.ai.refineEstimate, (_event, input) => ai.refineEstimate(input))
  ipcMain.handle(IPC.ai.noteToTask, (_event, input) => ai.noteToTask(input))
  ipcMain.handle(IPC.ai.retrospective, (_event, input) => ai.retrospective(input))
  ipcMain.handle(IPC.ai.planWeek, (_event, input) => ai.planWeek(input))

  // ───── Allegati dei task ─────
  ipcMain.handle(IPC.attachments.pick, async (event, taskId: string) => {
    const win = parentOf(event)
    const options: Electron.OpenDialogOptions = {
      title: 'Scegli i file da allegare',
      properties: ['openFile', 'multiSelections'],
    }
    const picked = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return picked.canceled ? [] : addFromPaths(taskId, picked.filePaths)
  })
  ipcMain.handle(IPC.attachments.addData, (_event, taskId: string, name: string, data: Uint8Array) =>
    addAttachment(taskId, String(name), data),
  )
  ipcMain.handle(IPC.attachments.read, (_event, taskId: string, id: string) => readAttachment(taskId, id))
  ipcMain.handle(IPC.attachments.open, async (_event, taskId: string, id: string) => {
    const file = await attachmentPath(taskId, id)
    // I file eseguibili non si lanciano mai da qui: si mostrano in Esplora file.
    if (RISKY_EXTENSIONS.test(file)) return shell.showItemInFolder(file)
    const error = await shell.openPath(file)
    if (error) throw new Error(error)
  })
  ipcMain.handle(IPC.attachments.remove, (_event, taskId: string, id: string) => removeAttachment(taskId, id))
  ipcMain.handle(IPC.attachments.removeTask, (_event, taskId: string) => removeTaskAttachments(taskId))

  // ───── Backup ZIP di tutti i dati ─────
  ipcMain.handle(IPC.backup.exportZip, async (event): Promise<BackupResult> => {
    const { dataDir } = appState()
    if (!dataDir) return { ok: false, message: 'Nessuna cartella dati.' }
    const win = parentOf(event)
    const options: Electron.SaveDialogOptions = {
      title: 'Esporta i dati di Dev Hub',
      defaultPath: backupFileName(),
      filters: [{ name: 'Archivio ZIP', extensions: ['zip'] }],
    }
    const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return { ok: false, message: '' }
    try {
      const { data, files } = await createBackupZip(dataDir)
      await writeFile(result.filePath, data)
      return { ok: true, message: `Esportati ${files} file in ${path.basename(result.filePath)}.` }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : 'Esportazione non riuscita.' }
    }
  })
  ipcMain.handle(IPC.backup.importZip, async (event): Promise<BackupResult> => {
    const { dataDir } = appState()
    if (!dataDir) return { ok: false, message: 'Nessuna cartella dati.' }
    const win = parentOf(event)
    const options: Electron.OpenDialogOptions = {
      title: 'Importa i dati di Dev Hub',
      properties: ['openFile'],
      filters: [{ name: 'Archivio ZIP', extensions: ['zip'] }],
    }
    const picked = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    const file = picked.canceled ? undefined : picked.filePaths[0]
    if (!file) return { ok: false, message: '' }
    try {
      const { files } = await restoreBackupZip(dataDir, new Uint8Array(await readFile(file)))
      broadcast(IPC.events.dataDirChanged)
      broadcast(IPC.events.notesChanged)
      return {
        ok: true,
        message: `Importati ${files} file. I dati precedenti sono in backups/prima-import-….`,
      }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : 'Importazione non riuscita.' }
    }
  })

  // ───── File di testo (export/import .ics, .md) ─────
  ipcMain.handle(
    IPC.files.saveText,
    async (event, defaultName: string, content: string, filterName: string, ext: string) => {
      const win = parentOf(event)
      const options: Electron.SaveDialogOptions = {
        defaultPath: defaultName,
        filters: [{ name: filterName, extensions: [ext] }],
      }
      const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
      if (result.canceled || !result.filePath) return false
      await writeFile(result.filePath, content, 'utf-8')
      return true
    },
  )
  ipcMain.handle(IPC.files.openText, async (event, filterName: string, exts: string[]) => {
    const win = parentOf(event)
    const options: Electron.OpenDialogOptions = {
      properties: ['openFile'],
      filters: [{ name: filterName, extensions: exts }],
    }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    const file = result.canceled ? undefined : result.filePaths[0]
    if (!file) return null
    return { name: path.basename(file), content: await readFile(file, 'utf-8') }
  })

  // ───── Post-it ─────
  ipcMain.handle(IPC.sticky.open, (_event, id: string) => openStickyWindow(id))
  ipcMain.handle(IPC.sticky.toggleCollapse, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    return win ? toggleCollapse(win) : false
  })
  ipcMain.handle(IPC.sticky.convertToTask, (_event, id: string) => {
    if (typeof id !== 'string' || !ID_PATTERN.test(id)) throw new Error('ID nota non valido.')
    const win = showMainWindow()
    win.webContents.send(IPC.events.convertNote, id)
  })
  ipcMain.handle(IPC.sticky.isCollapsed, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    return win ? isCollapsed(win) : false
  })
}
