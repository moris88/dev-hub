import { IDLE_RECORDING, type RecordingSnapshot } from '@shared/meeting-recording'
import type { MeetingRef } from '@shared/meetings'
import { type AudioCapture, startAudioCapture } from './audio-capture'

export type RecordPhase = 'idle' | 'recording' | 'transcribing'

/** Registrazione ferma e conservata, in attesa del click su «Trascrivi». */
export interface PendingRecording {
  pendingId: string
  durationMs: number
}

/** La riunione registrata: scelta all'avvio e tenuta anche dopo lo stop. */
export interface RecordingTarget {
  groupKey: string
  ref: MeetingRef
  summaryOn: boolean
}

export interface RecordingState {
  phase: RecordPhase
  startedAt: number | null
  warnings: string[]
  error: string | null
  pending: PendingRecording | null
  target: RecordingTarget | null
}

const INITIAL: RecordingState = {
  phase: 'idle',
  startedAt: null,
  warnings: [],
  error: null,
  pending: null,
  target: null,
}

let state: RecordingState = INITIAL
const listeners = new Set<() => void>()
let session: { id: string; capture: AudioCapture } | null = null
let lastPublished = ''

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Lo stato che vede la barra di sistema: attivo solo mentre si registra. */
function snapshotOf(current: RecordingState): RecordingSnapshot {
  if (current.phase !== 'recording' || !current.target) return IDLE_RECORDING
  return {
    active: true,
    startedAt: current.startedAt,
    title: current.target.ref.title,
    groupKey: current.target.groupKey,
    meetingId: current.target.ref.id,
  }
}

/** Pubblica alla barra solo i cambi reali. */
function publish(force = false): void {
  const snapshot = snapshotOf(state)
  const key = JSON.stringify(snapshot)
  if (!force && key === lastPublished) return
  lastPublished = key
  void window.desktop.barEvents.publishRecording(snapshot).catch(() => undefined)
}

function update(patch: Partial<RecordingState>): void {
  state = { ...state, ...patch }
  publish()
  for (const listener of listeners) listener()
}

/**
 * Registrazione di una riunione. Vive fuori dalla vista (come la musica): cambiare sezione non la ferma.
 * Fermarla la conserva soltanto: la trascrizione parte solo con un'azione esplicita.
 */
export function getRecordingState(): RecordingState {
  return state
}

export function subscribeRecording(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Rimanda alla barra lo stato attuale, anche se non è cambiato (all'avvio della finestra). */
export function syncRecordingSnapshot(): void {
  publish(true)
}

/** Ferma la cattura e annulla la registrazione nel main, senza conservarla. */
function abortRecording(message: string | null): void {
  const current = session
  session = null
  if (current) {
    current.capture.stop()
    void window.desktop.transcribe.recordingCancel(current.id).catch(() => undefined)
  }
  update({ phase: 'idle', startedAt: null, ...(message ? { error: message } : {}) })
}

export function abortCurrentRecording(): void {
  abortRecording(null)
}

export async function beginRecording(microphoneId: string, target: RecordingTarget): Promise<void> {
  if (state.phase === 'recording') return
  update({ error: null, warnings: [], target })
  let id: string
  try {
    id = await window.desktop.transcribe.recordingStart()
  } catch (caught) {
    update({ error: messageOf(caught) })
    return
  }
  try {
    const capture = await startAudioCapture((pcm) => {
      // Se un blocco non viene salvato (per esempio oltre il limite) la registrazione si ferma con l'errore.
      window.desktop.transcribe.recordingAppend(id, pcm).catch((caught: unknown) => {
        abortRecording(messageOf(caught))
      })
    }, microphoneId)
    session = { id, capture }
    update({ warnings: capture.warnings, startedAt: Date.now(), phase: 'recording' })
  } catch (caught) {
    void window.desktop.transcribe.recordingCancel(id).catch(() => undefined)
    update({ error: messageOf(caught) })
  }
}

/** Ferma la cattura e conserva la registrazione: resta in attesa di «Trascrivi». */
export async function stopRecording(): Promise<void> {
  const current = session
  if (!current) return
  session = null
  current.capture.stop()
  update({ startedAt: null, phase: 'idle' })
  try {
    const saved = await window.desktop.transcribe.recordingStop(current.id)
    update({ pending: saved })
  } catch (caught) {
    update({ error: messageOf(caught) })
  }
}

/** Trascrive la registrazione in attesa; se fallisce resta in attesa e si può riprovare. */
export async function transcribePending(finish: (pendingId: string) => Promise<unknown>): Promise<void> {
  const pending = state.pending
  if (!pending) return
  update({ error: null, phase: 'transcribing' })
  try {
    await finish(pending.pendingId)
    update({ pending: null })
  } catch (caught) {
    update({ error: messageOf(caught) })
  } finally {
    update({ phase: 'idle' })
  }
}

export async function discardPending(): Promise<void> {
  const pending = state.pending
  if (!pending) return
  update({ pending: null })
  await window.desktop.transcribe.recordingDiscard(pending.pendingId).catch(() => undefined)
}
