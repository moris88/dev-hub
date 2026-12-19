import { useEffect } from 'react'
import { getRecordingState, stopRecording, syncRecordingSnapshot } from './meeting-recording-engine'
import { requestMeeting } from './meeting-selection'

/**
 * Comandi dall'indicatore della barra: ferma la registrazione, oppure apre la riunione registrata.
 * All'avvio della finestra rimanda anche lo stato attuale alla barra.
 */
export function useRecordingCommands(openMeetings: () => void): void {
  useEffect(() => {
    syncRecordingSnapshot()
    return window.desktop.onRecordingCommand((command) => {
      if (command === 'stop') {
        void stopRecording()
        return
      }
      const target = getRecordingState().target
      if (!target) return
      requestMeeting({ key: target.groupKey, id: target.ref.id })
      openMeetings()
    })
  }, [openMeetings])
}
