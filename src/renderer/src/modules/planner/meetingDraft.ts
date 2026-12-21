// Bozza del form riunione condiviso da Calendario (sottosezione Meeting, editor dello slot) e sezione Riunioni.
// Logica pura: niente React, così le stesse regole valgono in ogni vista.

import { isInvalidMeetLink } from '@shared/meet-link'
import { NO_PROJECT_KEY } from '@shared/meetings'
import type { MeetingInput } from '@shared/planner/meeting-schedule'
import type { CalendarEvent, PlannerProject } from '@shared/planner/scheduler'

export interface MeetingDraft {
  title: string
  /** Id del progetto scelto: di una settimana (PlannerProject) oppure dell'app (Project). */
  projectId: string
  /** Data AAAA-MM-GG. */
  date: string
  /** Orari HH:MM. */
  start: string
  end: string
  meetLink: string
  /** Email dei colleghi invitati, scelti dalla rubrica. */
  attendees: string[]
}

export interface AppProject {
  id: string
  name: string
}

export interface MeetingProjectOptions {
  /** Progetti della settimana della data scelta. */
  projects: PlannerProject[]
  /** Progetti dell'app non presenti in quella settimana. */
  others: AppProject[]
  /** Progetto effettivamente scelto, tra quelli proposti; undefined se nessuno. */
  selected?: { id: string; name: string; recordKey: string }
}

/** Bozza del form a partire da un meeting già inserito nel Planner. */
export function draftOfEvent(event: CalendarEvent): MeetingDraft {
  return {
    title: event.title,
    projectId: event.projectId ?? '',
    date: event.start.slice(0, 10),
    start: event.start.slice(11, 16),
    end: event.end.slice(11, 16),
    meetLink: event.meetLink ?? '',
    attendees: event.attendees ?? [],
  }
}

/** Progetti proposti per la data e progetto scelto. La chiave della riunione è il progetto dell'app. */
export function meetingProjectOptions(
  draft: Pick<MeetingDraft, 'date' | 'projectId'>,
  appProjects: AppProject[],
  projectsForDate: (isoDate: string) => PlannerProject[],
): MeetingProjectOptions {
  const projects = draft.date ? projectsForDate(draft.date) : []
  const others = appProjects.filter((app) => !projects.some((item) => item.linkedProjectId === app.id))
  const weekProject = projects.find((item) => item.id === draft.projectId)
  const found = weekProject ?? others.find((item) => item.id === draft.projectId)
  if (!found) return { projects, others }
  // Un progetto della settimana usa il progetto dell'app collegato; uno solo dell'app usa il proprio id.
  const recordKey = weekProject ? (weekProject.linkedProjectId ?? NO_PROJECT_KEY) : found.id
  return {
    projects,
    others,
    selected: { id: found.id, name: found.name, recordKey },
  }
}

/** Input per il Planner, oppure null se il form non è ancora valido. */
export function meetingInputOf(
  draft: MeetingDraft,
  appProjects: AppProject[],
  projectsForDate: (isoDate: string) => PlannerProject[],
): MeetingInput | null {
  const { selected } = meetingProjectOptions(draft, appProjects, projectsForDate)
  const title = draft.title.trim() || (selected ? `Meeting ${selected.name}` : '')
  if (!title || !draft.date || draft.end <= draft.start || isInvalidMeetLink(draft.meetLink)) return null
  return {
    title,
    projectId: selected?.id,
    from: draft.date,
    start: draft.start,
    end: draft.end,
    meetLink: draft.meetLink,
    attendees: draft.attendees,
  }
}

/** Chiave della riunione nella cartella dei meeting (progetto dell'app o senza progetto). */
export function meetingRecordKeyOf(
  draft: MeetingDraft,
  appProjects: AppProject[],
  projectsForDate: (isoDate: string) => PlannerProject[],
): string {
  return meetingProjectOptions(draft, appProjects, projectsForDate).selected?.recordKey ?? NO_PROJECT_KEY
}
