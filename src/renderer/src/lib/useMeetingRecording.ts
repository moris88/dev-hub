import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  abortCurrentRecording,
  beginRecording,
  discardPending,
  getRecordingState,
  type RecordingTarget,
  stopRecording,
  subscribeRecording,
  transcribePending,
} from './meeting-recording-engine'

export type { PendingRecording, RecordingTarget, RecordPhase } from './meeting-recording-engine'

/** Stato e comandi della registrazione: il motore vive fuori dalla vista, questo hook ne è la vista. */
export function useMeetingRecording(microphoneId: string) {
  const state = useSyncExternalStore(subscribeRecording, getRecordingState)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (state.phase !== 'recording') return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [state.phase])

  return {
    phase: state.phase,
    elapsedMs: state.startedAt === null ? 0 : now - state.startedAt,
    warnings: state.warnings,
    error: state.error,
    pending: state.pending,
    target: state.target,
    begin: (target: RecordingTarget) => beginRecording(microphoneId, target),
    stop: stopRecording,
    transcribe: transcribePending,
    discard: discardPending,
    abort: abortCurrentRecording,
  }
}
