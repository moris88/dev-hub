import { isInvalidMeetLink, normalizeMeetLink } from '@shared/meet-link'
import type { PlannerProject } from '@shared/planner/scheduler'
import { useAtomValue } from 'jotai'
import { ClipboardPaste } from 'lucide-react'
import { btnSecondary, field, useToast } from '../../components/ui'
import { contactsAtom } from '../../store/atoms'
import { AttendeePicker } from './AttendeePicker'
import { MeetingTitleField } from './MeetingTitleField'
import { type AppProject, type MeetingDraft, meetingProjectOptions } from './meetingDraft'
import { ProjectSelect } from './ProjectSelect'

const labelClass = 'block space-y-2 text-sm font-medium text-slate-300'

/**
 * Campi del form riunione, identici ovunque (Riunioni, Calendario, editor dello slot).
 * Il contenitore decide solo la larghezza; i campi sono sempre in colonna, con gli orari su una riga.
 */
export function MeetingFields({
  value,
  onChange,
  appProjects,
  projectsForDate,
  minDate,
}: {
  value: MeetingDraft
  onChange: (patch: Partial<MeetingDraft>) => void
  appProjects: AppProject[]
  projectsForDate: (isoDate: string) => PlannerProject[]
  /** Prima data scegliibile (AAAA-MM-GG), se serve. */
  minDate?: string
}) {
  const toast = useToast()
  const contacts = useAtomValue(contactsAtom)
  const { projects, others, selected } = meetingProjectOptions(value, appProjects, projectsForDate)
  const invalid = isInvalidMeetLink(value.meetLink)
  const link = normalizeMeetLink(value.meetLink)

  const paste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (text) onChange({ meetLink: text })
      else toast('info', 'Negli appunti non c’è testo da incollare.')
    } catch {
      toast('error', 'Non riesco a leggere gli appunti: incolla con Ctrl+V nel campo.')
    }
  }

  return (
    <div className="grid gap-5">
      <div className={labelClass}>
        <span>Titolo</span>
        <MeetingTitleField value={value.title} onChange={(title) => onChange({ title })} inputClass={field} />
      </div>
      <div className={labelClass}>
        <span id="meeting-link-label">Link della call (Meet, Teams, Zoom…)</span>
        <div className="flex gap-2">
          <input
            className={field}
            aria-labelledby="meeting-link-label"
            value={value.meetLink}
            onChange={(event) => onChange({ meetLink: event.target.value })}
            placeholder="https://meet.google.com/…"
            aria-invalid={invalid}
          />
          <button type="button" className={btnSecondary} onClick={() => void paste()}>
            <ClipboardPaste size={16} /> Incolla
          </button>
        </div>
        {invalid ? (
          <span className="text-amber-300 text-sm">
            Link non valido: inserisci un indirizzo web (es. meet.google.com/abc-defg-hij).
          </span>
        ) : (
          link && (
            <a href={link} className="text-emerald-300 text-sm hover:underline">
              Apri la call nel browser
            </a>
          )
        )}
      </div>
      <label className={labelClass}>
        <span>Meeting relativo a</span>
        <ProjectSelect
          projects={projects}
          others={others}
          value={selected?.id ?? ''}
          onChange={(projectId) => onChange({ projectId })}
          inputClass={field}
        />
      </label>
      <div className={labelClass}>
        <span id="meeting-attendees-label">Colleghi (dalla rubrica)</span>
        <AttendeePicker
          value={value.attendees}
          onChange={(attendees) => onChange({ attendees })}
          contacts={contacts}
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-3">
        <label className={labelClass}>
          <span>Giorno</span>
          <input
            className={field}
            type="date"
            min={minDate}
            value={value.date}
            onChange={(event) => onChange({ date: event.target.value })}
            aria-label="Giorno meeting"
          />
        </label>
        <label className={labelClass}>
          <span>Dalle</span>
          <input
            className={field}
            type="time"
            step="900"
            value={value.start}
            onChange={(event) => onChange({ start: event.target.value })}
          />
        </label>
        <label className={labelClass}>
          <span>Alle</span>
          <input
            className={field}
            type="time"
            step="900"
            value={value.end}
            onChange={(event) => onChange({ end: event.target.value })}
          />
        </label>
      </div>
    </div>
  )
}
