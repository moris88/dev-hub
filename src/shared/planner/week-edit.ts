import { occupies, withinWorkingHours } from './scheduleEngine'
import { type CalendarEvent, isEmergencyCard, type PlannerProject } from './scheduler'

/** Modifica proposta dall'AI su uno slot di progetto (P1/P2/P3). Orari locali AAAA-MM-GGTHH:MM:SS. */
export type WeekEditOp =
  | { kind: 'move'; slotId: string; start: string; end: string; reason: string }
  | { kind: 'delete'; slotId: string; reason: string }
  | {
      kind: 'add'
      projectId: string
      start: string
      end: string
      reason: string
    }

export interface WeekEditCheck {
  op: WeekEditOp
  /** Motivo per cui la modifica è stata scartata; assente se è valida. */
  refusal?: string
}

export const PROJECT_SLOT_TYPES = ['PROJECT_P1', 'PROJECT_P2', 'PROJECT_P3'] as const
const QUARTER_MS = 15 * 60_000
const LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/

export const isProjectSlot = (event: CalendarEvent) =>
  (PROJECT_SLOT_TYPES as readonly string[]).includes(event.type) && event.origin !== 'google'

/** Interpreta la risposta dell'AI: scarta voci malformate, tiene solo i campi attesi. */
export function parseWeekEdits(raw: unknown): {
  ops: WeekEditOp[]
  summary: string
} {
  const r = (raw ?? {}) as Record<string, unknown>
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
  const ops: WeekEditOp[] = []
  for (const item of Array.isArray(r.changes) ? r.changes : []) {
    const c = (item ?? {}) as Record<string, unknown>
    const reason = text(c.reason)
    const start = text(c.start)
    const end = text(c.end)
    if (c.kind === 'delete' && text(c.slotId)) ops.push({ kind: 'delete', slotId: text(c.slotId), reason })
    else if (c.kind === 'move' && text(c.slotId) && LOCAL.test(start) && LOCAL.test(end))
      ops.push({ kind: 'move', slotId: text(c.slotId), start, end, reason })
    else if (c.kind === 'add' && text(c.projectId) && LOCAL.test(start) && LOCAL.test(end))
      ops.push({
        kind: 'add',
        projectId: text(c.projectId),
        start,
        end,
        reason,
      })
  }
  return { ops, summary: text(r.summary) }
}

const normalize = (value: string) => (value.length === 16 ? `${value}:00` : value)

/**
 * Applica le modifiche una dopo l'altra sugli eventi della settimana con le sole regole fisse:
 * solo slot di progetto futuri, orario di lavoro (niente pausa pranzo né preparazione),
 * blocchi da 15 minuti, nessuna sovrapposizione. Tetti giornalieri e ordine delle priorità non valgono.
 */
export function checkWeekEdits(
  ops: WeekEditOp[],
  events: CalendarEvent[],
  frame: CalendarEvent[],
  projects: PlannerProject[],
  settings: Parameters<typeof withinWorkingHours>[0],
  now: Date,
  newId: () => string,
): { checks: WeekEditCheck[]; events: CalendarEvent[] } {
  let current = events
  const checks: WeekEditCheck[] = []
  const editable = (id: string) => current.find((event) => event.id === id && isProjectSlot(event))
  const placeRefusal = (candidate: CalendarEvent): string | undefined => {
    const start = new Date(candidate.start).getTime()
    const end = new Date(candidate.end).getTime()
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 'orario non valido'
    if (start % QUARTER_MS || end % QUARTER_MS) return 'gli orari devono essere a multipli di 15 minuti'
    if (start < now.getTime()) return 'orario già passato'
    if (!withinWorkingHours(settings, candidate)) return "fuori dall'orario di lavoro o nella pausa pranzo"
    const clash = [...frame, ...current].find(
      (other) =>
        other.id !== candidate.id &&
        occupies(other) &&
        other.origin !== 'google' &&
        new Date(other.start).getTime() < end &&
        new Date(other.end).getTime() > start,
    )
    return clash ? `si sovrappone a «${clash.title}»` : undefined
  }

  for (const op of ops) {
    if (op.kind === 'add') {
      const project = projects.find((item) => item.id === op.projectId && !isEmergencyCard(item))
      if (!project) {
        checks.push({
          op,
          refusal: 'progetto non in priorità questa settimana',
        })
        continue
      }
      const candidate: CalendarEvent = {
        id: newId(),
        title: project.name,
        start: normalize(op.start),
        end: normalize(op.end),
        type: `PROJECT_${project.priority}`,
        source: 'manual',
        projectId: project.id,
      }
      const refusal = placeRefusal(candidate)
      checks.push({ op, refusal })
      if (!refusal) current = [...current, candidate]
      continue
    }
    const slot = editable(op.slotId)
    if (!slot) {
      checks.push({ op, refusal: 'slot di progetto non trovato' })
      continue
    }
    if (new Date(slot.end) <= now) {
      checks.push({ op, refusal: 'slot già passato' })
      continue
    }
    if (op.kind === 'delete') {
      checks.push({ op })
      current = current.filter((event) => event.id !== slot.id)
      continue
    }
    const candidate = {
      ...slot,
      start: normalize(op.start),
      end: normalize(op.end),
      source: 'manual' as const,
    }
    const refusal = placeRefusal(candidate)
    checks.push({ op, refusal })
    if (!refusal) current = current.map((event) => (event.id === slot.id ? candidate : event))
  }
  return { checks, events: current }
}
