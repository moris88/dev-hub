import { localDateKey } from '@shared/dates'
import type { MeetingInput } from '@shared/planner/meeting-schedule'
import { Plus, Save } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { btnPrimary, btnSecondary, useToast } from '../../components/ui'
import { MeetingFields } from './MeetingFields'
import { type MeetingDraft, meetingInputOf, meetingRecordKeyOf } from './meetingDraft'
import { useMeetingScheduling } from './useMeetingScheduling'

const emptyDraft = (date: string): MeetingDraft => ({
  title: '',
  projectId: '',
  date,
  start: '11:00',
  end: '12:00',
  meetLink: '',
  attendees: [],
})

/**
 * Form unico del meeting, usato da Calendario (sottosezione Meeting e editor dello slot) e da Riunioni.
 * - Autonomo: crea l'evento nel Planner e chiama `onScheduled` (per registrare la riunione altrove).
 * - `embedded`: solo i campi, dentro la modale dello slot che ha già il proprio footer e salvataggio.
 * Con `value`/`onChange` lo stato sta nel chiamante, altrimenti è interno.
 */
export function MeetingForm({
  value,
  onChange,
  onScheduled,
  onCancel,
  embedded = false,
  initial,
  edit,
  onSaved,
}: {
  value?: MeetingDraft
  onChange?: (patch: Partial<MeetingDraft>) => void
  onScheduled?: (input: MeetingInput, recordKey: string) => void
  onCancel?: () => void
  embedded?: boolean
  /** Bozza di partenza quando si modifica un meeting esistente. */
  initial?: MeetingDraft
  /** Meeting da modificare: settimana e id dell'evento. Senza, il form crea un meeting nuovo. */
  edit?: { weekKey: string; eventId: string }
  onSaved?: () => void
}) {
  const today = localDateKey()
  const meetings = useMeetingScheduling()
  const toast = useToast()
  const [own, setOwn] = useState<MeetingDraft>(() => initial ?? emptyDraft(today))
  const draft = value ?? own
  const update = (patch: Partial<MeetingDraft>) =>
    onChange ? onChange(patch) : setOwn((current) => ({ ...current, ...patch }))
  const input = meetingInputOf(draft, meetings.appProjects, meetings.projectsForDate)

  const fields = (
    <MeetingFields
      value={draft}
      onChange={update}
      appProjects={meetings.appProjects}
      projectsForDate={meetings.projectsForDate}
      minDate={embedded || edit ? undefined : today}
    />
  )

  if (embedded) return fields

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!input) return
    if (edit) {
      const updated = meetings.reschedule(input, edit.weekKey, edit.eventId)
      if (!updated.eventId) {
        toast('error', updated.messages.join(' ') || 'Meeting non modificato.')
        return
      }
      toast('success', updated.messages.join(' '))
      onSaved?.()
      return
    }
    const result = meetings.schedule(input)
    if (!result.eventId) {
      toast('error', result.messages.join(' ') || 'Meeting non inserito.')
      return
    }
    if (result.messages.length) toast('info', result.messages.join(' '))
    else toast('success', 'Meeting inserito nel Planner.')
    onScheduled?.(input, meetingRecordKeyOf(draft, meetings.appProjects, meetings.projectsForDate))
    update({ title: '', meetLink: '' })
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      {fields}
      <div className="flex flex-wrap justify-end gap-3 border-slate-800 border-t pt-5">
        {onCancel && (
          <button type="button" className={btnSecondary} onClick={onCancel}>
            Chiudi
          </button>
        )}
        <button className={btnPrimary} type="submit" disabled={!input}>
          {edit ? <Save size={16} /> : <Plus size={16} />} {edit ? 'Salva' : 'Aggiungi'}
        </button>
      </div>
    </form>
  )
}
