import { describe, expect, it } from 'vitest'
import { frameEvents } from '../src/shared/planner/scheduleEngine'
import { type CalendarEvent, DEFAULT_SETTINGS, getMonday } from '../src/shared/planner/scheduler'
import { checkWeekEdits, parseWeekEdits } from '../src/shared/planner/week-edit'

const settings = { ...structuredClone(DEFAULT_SETTINGS), fixedBlocks: [] }
const monday = getMonday(new Date('2026-12-14T08:00:00'))
const now = new Date('2026-12-14T08:00:00')
const frame = frameEvents(monday, settings, [])
const ev = (id: string, type: CalendarEvent['type'], start: string, end: string): CalendarEvent => ({
  id,
  title: id,
  type,
  source: 'auto',
  projectId: 'k',
  start: `2026-12-14T${start}:00`,
  end: `2026-12-14T${end}:00`,
})
const projects = [{ id: 'k', name: 'Kaplet', description: '', priority: 'P1' as const }]
const run = (ops: ReturnType<typeof parseWeekEdits>['ops'], events: CalendarEvent[]) =>
  checkWeekEdits(ops, events, frame, projects, settings, now, () => 'new')

describe('modifiche AI alla settimana', () => {
  it('scarta voci malformate nella risposta', () => {
    const { ops } = parseWeekEdits({
      changes: [
        { kind: 'move', slotId: 'a', start: '2026-12-14T10:00', end: '2026-12-14T11:00', reason: 'x' },
        { kind: 'move', slotId: 'a', start: 'domani', end: '2026-12-14T11:00' },
        { kind: 'rename', slotId: 'a' },
      ],
      summary: 'ok',
    })
    expect(ops).toHaveLength(1)
  })

  it('sposta uno slot di progetto rispettando orari, pausa e sovrapposizioni', () => {
    const events = [ev('a', 'PROJECT_P1', '10:00', '11:00'), ev('m', 'MEETING', '15:00', '16:00')]
    const { checks, events: next } = run(
      [
        { kind: 'move', slotId: 'a', start: '2026-12-14T13:00', end: '2026-12-14T14:00', reason: '' },
        { kind: 'move', slotId: 'a', start: '2026-12-14T15:00', end: '2026-12-14T16:00', reason: '' },
        { kind: 'move', slotId: 'a', start: '2026-12-14T16:10', end: '2026-12-14T17:00', reason: '' },
        { kind: 'move', slotId: 'm', start: '2026-12-14T16:00', end: '2026-12-14T17:00', reason: '' },
        { kind: 'move', slotId: 'a', start: '2026-12-14T16:00', end: '2026-12-14T17:00', reason: '' },
      ],
      events,
    )
    expect(checks.map((c) => Boolean(c.refusal))).toEqual([true, true, true, true, false])
    expect(next.find((e) => e.id === 'a')?.start).toBe('2026-12-14T16:00:00')
  })

  it('aggiunge e toglie slot solo per progetti in priorità', () => {
    const { checks, events } = run(
      [
        { kind: 'add', projectId: 'k', start: '2026-12-14T10:00', end: '2026-12-14T10:30', reason: '' },
        { kind: 'add', projectId: 'zzz', start: '2026-12-14T11:00', end: '2026-12-14T12:00', reason: '' },
        { kind: 'delete', slotId: 'a', reason: '' },
      ],
      [ev('a', 'PROJECT_P1', '15:00', '16:00')],
    )
    expect(checks.map((c) => Boolean(c.refusal))).toEqual([false, true, false])
    expect(events.map((e) => `${e.id}:${e.type}`)).toEqual(['new:PROJECT_P1'])
  })
})
