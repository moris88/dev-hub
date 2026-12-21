// Elenco delle riunioni raggruppate per progetto: unisce gli eventi del Planner con quelli salvati. Puro.

import {
  type MeetingAction,
  type MeetingEntry,
  type MeetingTranscript,
  NO_PROJECT_KEY,
  type ProjectMeetings,
} from './meetings'
import type { CalendarEvent, PlannerProject } from './planner/scheduler'
import type { Project } from './types'

export interface MeetingRow {
  id: string
  /** Chiave del file della riunione (id del progetto o NO_PROJECT_KEY): serve per tutte le operazioni. */
  key: string
  source: 'planner' | 'manual'
  title: string
  date: string
  transcripts: MeetingTranscript[]
  actions: MeetingAction[]
  /** Vero se la riunione è un evento del Planner (con o senza trascrizioni salvate). */
  planned: boolean
  /** Link della call dell'evento del Planner, se c'è. */
  meetLink?: string
}

export interface MeetingGroup {
  /** Id del progetto, o NO_PROJECT_KEY per le riunioni senza progetto. */
  key: string
  projectId: string | null
  name: string
  meetings: MeetingRow[]
}

const NO_PROJECT_NAME = 'Senza progetto'

/** Date e titoli dei meeting del Planner: solo gli eventi di tipo MEETING. */
export function plannedMeetings(
  weeks: Record<string, { events: CalendarEvent[]; projects: PlannerProject[] }>,
): { id: string; title: string; date: string; projectId: string | null; meetLink?: string }[] {
  return Object.values(weeks).flatMap((week) =>
    week.events
      .filter((e) => e.type === 'MEETING')
      .map((e) => {
        // Il meeting salva l'id della voce settimanale del progetto: lo si riporta al progetto dell'app.
        const weekProject = week.projects.find((p) => p.id === e.projectId)
        return {
          id: e.id,
          title: e.title,
          date: e.start.slice(0, 10),
          projectId: weekProject?.linkedProjectId ?? e.projectId ?? null,
          meetLink: e.meetLink,
        }
      }),
  )
}

const byDate = (a: MeetingRow, b: MeetingRow): number =>
  a.date.localeCompare(b.date) || a.title.localeCompare(b.title)

/**
 * Un gruppo per progetto attivo (in ordine alfabetico) e uno finale per le riunioni senza progetto.
 * Un evento del Planner senza trascrizioni salvate compare comunque, così si può aggiungere un PDF.
 */
export function buildMeetingGroups(
  planned: ReturnType<typeof plannedMeetings>,
  projects: Project[],
  stored: ProjectMeetings[],
): MeetingGroup[] {
  const active = projects.filter((p) => !p.deletedAt)
  const groupFor = (key: string, projectId: string | null, name: string): MeetingGroup => {
    const saved = stored.find((s) => s.id === key)
    const rows = new Map<string, MeetingRow>()
    for (const m of saved?.meetings ?? []) {
      rows.set(m.id, { ...m, key, planned: m.source === 'planner' })
    }
    for (const p of planned) {
      if ((p.projectId ?? NO_PROJECT_KEY) !== key) continue
      const existing = rows.get(p.id)
      rows.set(p.id, {
        id: p.id,
        key,
        source: 'planner',
        title: p.title || 'Riunione',
        date: p.date,
        transcripts: existing?.transcripts ?? [],
        actions: existing?.actions ?? [],
        planned: true,
        meetLink: p.meetLink,
      })
    }
    return { key, projectId, name, meetings: [...rows.values()].sort(byDate) }
  }

  const groups = [...active]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => groupFor(p.id, p.id, p.name || 'Progetto senza nome'))
  const none = groupFor(NO_PROJECT_KEY, null, NO_PROJECT_NAME)
  // Le riunioni di progetti eliminati restano visibili solo nel gruppo senza progetto (non si perdono).
  const orphanKeys = stored.filter((s) => s.id !== NO_PROJECT_KEY && !active.some((p) => p.id === s.id))
  const orphanRows = orphanKeys.flatMap((s) =>
    s.meetings.map((m) => ({
      ...m,
      key: s.id,
      planned: m.source === 'planner',
    })),
  )
  const withOrphans = [...none.meetings, ...orphanRows]
  return [...groups, { ...none, meetings: withOrphans.sort(byDate) }].filter(
    (g) => g.key !== NO_PROJECT_KEY || g.meetings.length > 0,
  )
}

/** Azioni ancora aperte di un gruppo, con la riunione e la trascrizione da cui nascono. */
/** Azione aperta: dal riassunto di una trascrizione (transcript) o creata a mano (transcript null). */
export function openActionsOf(
  group: MeetingGroup,
): { row: MeetingRow; transcript: MeetingTranscript | null; action: MeetingAction }[] {
  return group.meetings.flatMap((row) => [
    ...row.actions
      .filter((action) => action.status === 'open')
      .map((action) => ({ row, transcript: null, action })),
    ...row.transcripts.flatMap((transcript) =>
      (transcript.summary?.actions ?? [])
        .filter((action) => action.status === 'open')
        .map((action) => ({ row, transcript, action })),
    ),
  ])
}

/** Riunione salvata di un gruppo (cercata per id), se c'è. */
export function storedMeeting(
  stored: ProjectMeetings[],
  key: string,
  meetingId: string,
): MeetingEntry | undefined {
  return stored.find((s) => s.id === key)?.meetings.find((m) => m.id === meetingId)
}

/** Filtra i gruppi per progetto (`all` = tutti) e per testo su titolo, data o nome del PDF. Puro. */
export function filterMeetingGroups(
  groups: MeetingGroup[],
  projectKey: string,
  text: string,
): MeetingGroup[] {
  const needle = text.trim().toLocaleLowerCase()
  return groups
    .filter((g) => projectKey === 'all' || g.key === projectKey)
    .map((g) => ({
      ...g,
      meetings: g.meetings.filter((m) =>
        !needle
          ? true
          : [m.title, m.date, ...m.transcripts.map((t) => t.fileName)].some((v) =>
              v.toLocaleLowerCase().includes(needle),
            ),
      ),
    }))
    .filter((g) => g.meetings.length > 0)
}
