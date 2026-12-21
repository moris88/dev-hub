import {
  type MeetingInput,
  type MeetingScheduleResult,
  rescheduleMeeting,
  scheduleMeetingInWeeks,
} from '@shared/planner/meeting-schedule'
import { getMonday, type PlannerProject, weekKey } from '@shared/planner/scheduler'
import { useAtom, useAtomValue } from 'jotai'
import { plannerDataAtom, projectsAtom } from '../../store/atoms'
import type { AppProject } from './meetingDraft'

/**
 * Inserimento di un meeting nel Planner, usato da tutte le viste che creano riunioni.
 * Scrive nello stesso atomo del calendario: il salvataggio lo fa DataSync.
 */
export function useMeetingScheduling() {
  const [planner, setPlanner] = useAtom(plannerDataAtom)
  const projects = useAtomValue(projectsAtom)
  const appProjects: AppProject[] = projects
    .filter((project) => !project.deletedAt)
    .map((project) => ({ id: project.id, name: project.name }))

  /** Progetti della settimana che contiene la data indicata (AAAA-MM-GG). */
  const projectsForDate = (isoDate: string): PlannerProject[] => {
    const day = new Date(`${isoDate}T00:00`)
    if (Number.isNaN(day.getTime())) return []
    return planner.weeks[weekKey(getMonday(day))]?.projects ?? []
  }

  const schedule = (input: MeetingInput): MeetingScheduleResult => {
    const result = scheduleMeetingInWeeks(input, {
      weeks: planner.weeks,
      settings: planner.settings,
      now: new Date(),
      appProjectIds: appProjects.map((project) => project.id),
    })
    if (result.eventId) setPlanner((current) => ({ ...current, weeks: result.weeks }))
    return result
  }

  /** Modifica un meeting già inserito nella settimana `oldKey` (vedi `rescheduleMeeting`). */
  const reschedule = (input: MeetingInput, oldKey: string, eventId: string): MeetingScheduleResult => {
    const result = rescheduleMeeting(
      input,
      {
        weeks: planner.weeks,
        settings: planner.settings,
        now: new Date(),
        appProjectIds: appProjects.map((project) => project.id),
      },
      oldKey,
      eventId,
    )
    if (result.eventId) setPlanner((current) => ({ ...current, weeks: result.weeks }))
    return result
  }

  return { appProjects, projectsForDate, schedule, reschedule }
}
