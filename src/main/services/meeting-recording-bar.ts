import { IPC } from '@shared/ipc'
import {
  IDLE_RECORDING,
  isRecordingCommand,
  normalizeRecordingSnapshot,
  type RecordingSnapshot,
} from '@shared/meeting-recording'
import { BrowserWindow } from 'electron'

/**
 * Registrazione di una riunione in corso: il renderer principale la pubblica, la barra di sistema
 * la mostra. I comandi (ferma, vai alla riunione) tornano al renderer principale che registra.
 */
let recording: RecordingSnapshot = IDLE_RECORDING

export function getRecordingSnapshot(): RecordingSnapshot {
  return recording
}

/** Aggiorna lo stato e lo manda a tutte le finestre, solo se è cambiato. */
export function setRecordingSnapshot(raw: unknown): void {
  const next = normalizeRecordingSnapshot(raw)
  if (JSON.stringify(next) === JSON.stringify(recording)) return
  recording = next
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(IPC.events.recordingChanged, next)
  }
}

/** Comando dalla barra: «open» porta in primo piano la finestra principale, poi entrambi vanno al renderer. */
export function sendRecordingCommand(raw: unknown, showMain: () => BrowserWindow): void {
  if (!isRecordingCommand(raw)) throw new Error('Comando di registrazione non valido.')
  if (raw === 'open') showMain()
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(IPC.events.recordingCommand, raw)
  }
}
