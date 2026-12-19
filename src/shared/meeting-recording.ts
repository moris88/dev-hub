/**
 * Stato della registrazione di una riunione (puro): l'indicatore della barra di sistema lo legge
 * per mostrare che si sta registrando, con il tasto Ferma e il tasto per andare alla riunione.
 */

/** Titolo mostrato nella barra: più lungo di così viene tagliato. */
export const RECORDING_TITLE_MAX = 120
/** Id di progetto e di riunione: stringhe dell'app, con un limite di sicurezza. */
const ID_MAX = 300

export interface RecordingSnapshot {
  active: boolean
  /** Istante di inizio (millisecondi), per il tempo trascorso. */
  startedAt: number | null
  title: string
  groupKey: string
  meetingId: string
}

export const IDLE_RECORDING: RecordingSnapshot = {
  active: false,
  startedAt: null,
  title: '',
  groupKey: '',
  meetingId: '',
}

/** Comandi dall'indicatore: fermare la registrazione o andare alla riunione. */
export const RECORDING_COMMANDS = ['stop', 'open'] as const
export type RecordingCommand = (typeof RECORDING_COMMANDS)[number]

export const isRecordingCommand = (value: unknown): value is RecordingCommand =>
  RECORDING_COMMANDS.some((command) => command === value)

const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.slice(0, max) : '')

/** Rende valido lo stato ricevuto dal renderer: senza registrazione attiva torna lo stato vuoto. */
export function normalizeRecordingSnapshot(raw: unknown): RecordingSnapshot {
  if (!raw || typeof raw !== 'object') return IDLE_RECORDING
  const obj = raw as Record<string, unknown>
  if (obj.active !== true) return IDLE_RECORDING
  const startedAt = typeof obj.startedAt === 'number' && Number.isFinite(obj.startedAt) ? obj.startedAt : null
  return {
    active: true,
    startedAt,
    title: text(obj.title, RECORDING_TITLE_MAX) || 'Riunione',
    groupKey: text(obj.groupKey, ID_MAX),
    meetingId: text(obj.meetingId, ID_MAX),
  }
}
