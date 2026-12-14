import type { ProjectMeetings } from '@shared/meetings'
import { MeetingForm } from '../planner/MeetingForm'

/**
 * Riunione aggiunta a mano: stesso form del Calendario. Crea l'evento nel Planner e registra la riunione
 * nella cartella del suo progetto, così compare qui con le trascrizioni.
 */
export function ManualMeetingForm({
  run,
  onCreated,
  onCancel,
}: {
  run: (op: () => Promise<ProjectMeetings>) => Promise<ProjectMeetings | null>
  onCreated: (key: string, meetingId: string) => void
  onCancel: () => void
}) {
  return (
    <MeetingForm
      onCancel={onCancel}
      onScheduled={(input, key) => {
        void run(() =>
          window.desktop.meetings.addManual(key, {
            title: input.title,
            date: input.from,
          }),
        ).then((pm) => {
          const created = pm?.meetings[0]
          if (created) onCreated(key, created.id)
        })
      }}
    />
  )
}
