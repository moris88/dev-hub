import { describe, expect, it } from 'vitest'
import { newTask } from '../src/shared/factories'
import { type CalendarEvent, normalizeTaskIds } from '../src/shared/planner/scheduler'
import { planTasks } from '../src/shared/taskSlots'

const slot: CalendarEvent = {
  id: 's1',
  title: 'Progetto',
  start: '2026-12-09T09:00:00',
  end: '2026-12-09T11:00:00',
  type: 'PROJECT_P1',
  source: 'auto',
  projectId: 'p1',
}
const now = new Date('2026-12-08T08:00:00')

describe('task scelti per la settimana', () => {
  const a = newTask({ title: 'A', projectId: 'p1', estimateMinutes: 60, priority: 'urgent' })
  const b = newTask({ title: 'B', projectId: 'p1', estimateMinutes: 60 })
  const c = newTask({ title: 'C', projectId: 'p1', estimateMinutes: 60 })

  it("riempiono lo slot solo loro, nell'ordine scelto", () => {
    const plan = planTasks([slot], [a, b, c], [], { now, weekTasks: { p1: [c.id, b.id] } })
    expect((plan.bySlot.get('s1') ?? []).map((part) => part.task.title)).toEqual(['C', 'B'])
  })

  it('senza scelta si usano tutti i task aperti', () => {
    const plan = planTasks([slot], [a, b, c], [], { now })
    expect((plan.bySlot.get('s1') ?? []).length).toBe(2)
  })

  it('normalizza gli id salvati', () => {
    expect(normalizeTaskIds(['x', 'x', 3, '', 'y'])).toEqual(['x', 'y'])
    expect(normalizeTaskIds(undefined)).toEqual([])
  })
})

describe('card Emergenze', () => {
  it('«Genera piano» crea slot Emergenza dal primo spazio libero, prima dei P1', async () => {
    const { regeneratePlan, frameEvents } = await import('../src/shared/planner/scheduleEngine')
    const { DEFAULT_SETTINGS, getMonday } = await import('../src/shared/planner/scheduler')
    const settings = structuredClone(DEFAULT_SETTINGS)
    const monday = getMonday(new Date('2026-12-14T08:00:00'))
    const result = regeneratePlan(
      {
        projects: [
          {
            id: 'em',
            kind: 'emergency',
            name: 'Emergenze',
            description: '',
            priority: 'P1',
            items: [{ id: 'x', title: 'Server giù', minutes: 90 }],
          },
          { id: 'a', name: 'A', description: '', priority: 'P1', budgetMinutes: 240, taskIds: ['t'] },
        ],
        events: [],
        declinedFixed: [],
      },
      frameEvents(monday, settings, []),
      settings,
      monday,
      new Date('2026-12-14T08:00:00'),
    )
    const emergencies = result.events.filter((e) => e.type === 'EMERGENCY')
    expect(
      emergencies.reduce(
        (sum, e) => sum + (new Date(e.end).getTime() - new Date(e.start).getTime()) / 60_000,
        0,
      ),
    ).toBe(90)
    expect(emergencies.every((e) => e.title === 'Server giù' && e.projectId === 'em')).toBe(true)
    const firstP1 = result.events
      .filter((e) => e.type === 'PROJECT_P1')
      .sort((x, y) => x.start.localeCompare(y.start))[0]
    const firstEm = emergencies.sort((x, y) => x.start.localeCompare(y.start))[0]
    expect(firstEm && firstP1 && firstEm.start <= firstP1.start).toBe(true)
  })

  it('senza task di emergenza non crea slot', async () => {
    const { regeneratePlan, frameEvents } = await import('../src/shared/planner/scheduleEngine')
    const { DEFAULT_SETTINGS, getMonday } = await import('../src/shared/planner/scheduler')
    const settings = structuredClone(DEFAULT_SETTINGS)
    const monday = getMonday(new Date('2026-12-14T08:00:00'))
    const result = regeneratePlan(
      {
        projects: [
          { id: 'em', kind: 'emergency', name: 'Emergenze', description: '', priority: 'P1', items: [] },
        ],
        events: [],
        declinedFixed: [],
      },
      frameEvents(monday, settings, []),
      settings,
      monday,
      new Date('2026-12-14T08:00:00'),
    )
    expect(result.events.filter((e) => e.type === 'EMERGENCY')).toEqual([])
  })
})

describe('P3 con un meeting dello stesso progetto', () => {
  it('«Genera piano» crea comunque lo slot P3', async () => {
    const { regeneratePlan, frameEvents } = await import('../src/shared/planner/scheduleEngine')
    const { DEFAULT_SETTINGS, getMonday } = await import('../src/shared/planner/scheduler')
    const settings = structuredClone(DEFAULT_SETTINGS)
    const monday = getMonday(new Date('2026-12-14T08:00:00'))
    const meeting: CalendarEvent = {
      id: 'meeting-1',
      title: 'Riunione esterna',
      start: '2026-12-14T11:00:00',
      end: '2026-12-14T12:00:00',
      type: 'MEETING',
      source: 'manual',
      projectId: 'c',
    }
    const result = regeneratePlan(
      {
        projects: [{ id: 'c', name: 'CCAF', description: '', priority: 'P3', taskIds: ['t'] }],
        events: [meeting],
        declinedFixed: [],
      },
      frameEvents(monday, settings, []),
      settings,
      monday,
      new Date('2026-12-14T08:00:00'),
    )
    expect(result.events.some((e) => e.type === 'PROJECT_P3' && e.projectId === 'c')).toBe(true)
  })
})

describe('P3 spezzato', () => {
  it('senza un blocco libero intero lo slot P3 si divide in pezzi da almeno 15 minuti', async () => {
    const { placeP3, frameEvents } = await import('../src/shared/planner/scheduleEngine')
    const { DEFAULT_SETTINGS, getMonday } = await import('../src/shared/planner/scheduler')
    const settings = structuredClone(DEFAULT_SETTINGS)
    const monday = getMonday(new Date('2026-12-14T08:00:00'))
    const busy = (id: string, start: string, end: string): CalendarEvent => ({
      id,
      title: id,
      start: `2026-12-14T${start}:00`,
      end: `2026-12-14T${end}:00`,
      type: 'MEETING',
      source: 'manual',
    })
    // Lunedì libero solo 16:00–16:30 e 17:30–18:00; gli altri giorni pieni con ferie.
    const vacations = [15, 16, 17, 18].map((day) => ({
      id: `v${day}`,
      title: 'Ferie',
      start: `2026-12-${day}T09:00:00`,
      end: `2026-12-${day}T18:00:00`,
      type: 'VACATION' as const,
      source: 'manual' as const,
    }))
    const events = [
      ...frameEvents(monday, settings, []),
      busy('a', '09:00', '13:00'),
      busy('b', '14:00', '16:00'),
      busy('c', '16:30', '17:30'),
      ...vacations,
    ]
    const placed = placeP3(
      { id: 'c', name: 'CCAF', description: '', priority: 'P3', durationMinutes: 60 },
      events,
      settings,
      monday,
      new Date('2026-12-14T08:00:00'),
    )
    expect(placed.map((e) => `${e.start.slice(11, 16)}-${e.end.slice(11, 16)}`)).toEqual([
      '16:00-16:30',
      '17:30-18:00',
    ])
  })
})

describe('ore occupate', () => {
  it('contano la preparazione una volta sola e mai la pausa pranzo', async () => {
    const { occupiedMinutes, frameEvents } = await import('../src/shared/planner/scheduleEngine')
    const { DEFAULT_SETTINGS, getMonday } = await import('../src/shared/planner/scheduler')
    const settings = structuredClone(DEFAULT_SETTINGS)
    settings.fixedBlocks = []
    const monday = getMonday(new Date('2026-12-14T08:00:00'))
    const ferie: CalendarEvent = {
      id: 'v',
      title: 'Ferie',
      start: '2026-12-14T09:00:00',
      end: '2026-12-14T18:00:00',
      type: 'VACATION',
      source: 'manual',
    }
    // Lunedì in ferie (8 h) + preparazione degli altri 4 giorni (4 × 15 min).
    expect(occupiedMinutes([...frameEvents(monday, settings, []), ferie], settings)).toBe(480 + 60)
  })
})

describe('task in slot corti', () => {
  it('un task da 1 h entra in due slot da 30 minuti', () => {
    const t = newTask({ title: 'Formazione', projectId: 'c', estimateMinutes: 60 })
    const half = (id: string, start: string, end: string): CalendarEvent => ({
      ...slot,
      id,
      projectId: 'c',
      type: 'PROJECT_P3',
      start: `2026-12-10T${start}:00`,
      end: `2026-12-10T${end}:00`,
    })
    const plan = planTasks([half('a', '16:00', '16:30'), half('b', '17:30', '18:00')], [t], [], { now })
    expect(plan.overflow).toEqual([])
  })
})
