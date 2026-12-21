import type { CalendarEvent } from '@shared/planner/scheduler'
import { Modal } from '../../components/ui'
import { MeetingForm } from './MeetingForm'
import { draftOfEvent } from './meetingDraft'

/** Modifica di un meeting programmato, dalla schermata Meeting: stesso form della creazione. */
export function MeetingEditModal({
  weekKey,
  event,
  onClose,
}: {
  weekKey: string
  event: CalendarEvent
  onClose: () => void
}) {
  return (
    <Modal title="Modifica meeting" wide onClose={onClose}>
      <MeetingForm
        initial={draftOfEvent(event)}
        edit={{ weekKey, eventId: event.id }}
        onCancel={onClose}
        onSaved={onClose}
      />
    </Modal>
  )
}
