import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { app } from 'electron'
import type { MeetingRef, ProjectMeetings } from '../../../shared/meetings'
import { MEETINGS_AUDIO_OWNER } from '../../../shared/stored-files'
import { recordingDurationError, segmentsToText } from '../../../shared/transcribe'
import { addAttachment, readAttachment } from '../attachments'
import { meetingsAddRecordedTranscript, meetingsTranscriptAudioId } from '../meetings'
import { transcribeWav } from './engine'
import { finishRecording } from './recording'

const UUID = /^[0-9a-f-]{36}$/

function pendingDir(): string {
  return join(app.getPath('userData'), 'transcribe', 'pending')
}

/** Percorso di una registrazione in attesa di trascrizione: l'id deve essere un UUID generato dal main. */
function pendingPath(pendingId: string): string {
  if (!UUID.test(pendingId)) throw new Error('Registrazione non trovata.')
  return join(pendingDir(), `${pendingId}.wav`)
}

/**
 * Ferma la registrazione e la conserva in attesa: nessuna trascrizione parte da sola.
 * La trascrizione arriva solo dal pulsante «Trascrivi».
 */
export async function stopRecording(
  ownerId: number,
  recordingId: string,
): Promise<{ pendingId: string; durationMs: number }> {
  const { path, durationMs } = await finishRecording(ownerId, recordingId)
  const durationError = recordingDurationError(durationMs)
  if (durationError) {
    await rm(path, { force: true })
    throw new Error(durationError)
  }
  await mkdir(pendingDir(), { recursive: true })
  const pendingId = randomUUID()
  await rename(path, pendingPath(pendingId))
  return { pendingId, durationMs }
}

/**
 * Trascrive una registrazione in attesa e la salva come trascrizione della riunione.
 * L'audio resta negli allegati (proprietario `riunioni`) e il file in attesa viene tolto solo a successo.
 * Se la trascrizione fallisce la registrazione resta in attesa e si può riprovare.
 */
export async function transcribePending(
  pendingId: string,
  key: string,
  ref: MeetingRef,
  summaryOn: boolean,
  notify: () => void,
): Promise<ProjectMeetings> {
  const path = pendingPath(pendingId)
  const segments = await transcribeWav(path)
  const text = segmentsToText(segments)
  if (!text.trim()) throw new Error('La registrazione non contiene parlato.')
  const fileName = `Registrazione ${new Date().toLocaleString('it-IT')}.wav`
  const audio = await addAttachment(MEETINGS_AUDIO_OWNER, fileName, new Uint8Array(await readFile(path)))
  const pm = await meetingsAddRecordedTranscript(key, ref, fileName, text, audio.id, summaryOn, notify)
  await rm(path, { force: true })
  return pm
}

/** Scarta una registrazione in attesa senza trascriverla. */
export async function discardPending(pendingId: string): Promise<void> {
  await rm(pendingPath(pendingId), { force: true })
}

/** Audio di una trascrizione (dagli allegati), o null se la trascrizione non ne ha uno. */
export async function transcriptAudio(
  key: string,
  meetingId: string,
  transcriptId: string,
): Promise<Uint8Array | null> {
  const audioId = await meetingsTranscriptAudioId(key, meetingId, transcriptId)
  if (!audioId) return null
  return readAttachment(MEETINGS_AUDIO_OWNER, audioId)
}
