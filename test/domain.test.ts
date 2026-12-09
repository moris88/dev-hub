import { describe, expect, it } from 'vitest'
import { estimateToMarkdown, normalizeEstimateResult, planFromEstimate } from '../src/shared/estimate'
import { newProject, newSprint, newTask } from '../src/shared/factories'
import { eventsToIcs, parseIcs } from '../src/shared/ics'
import type { CalendarEvent } from '../src/shared/planner/scheduler'
import { planTasks, remainingMinutes } from '../src/shared/taskSlots'
import {
  closeEntries,
  formatMinutes,
  isRunning,
  nextOccurrence,
  nextRecurrenceDate,
  trackedMinutes,
} from '../src/shared/time'
import type { Estimate } from '../src/shared/types'

const raw = {
  objective: 'Widget Zoho',
  classification: 'Nuovo',
  complexity: 'Bassa',
  features: ['Lista'],
  tasks: [
    { id: 't1', title: 'Setup', description: 'd', hours: 1, area: 'Setup' },
    { id: 't1', title: 'UI', description: 'd', hours: 8.6, area: 'Frontend' },
    { id: 't3', title: 'Test', description: 'd', hours: 2, area: 'Testing' },
  ],
  bufferHours: 2,
  changeRequestHours: 1,
  totalHours: 0,
  totalDays: 0,
  assumptions: [],
  risks: [],
  sprints: [
    { name: 'S1', goal: 'g', outcome: 'o', weekNumber: 1, durationWeeks: 1, taskIds: ['t1', 'zzz'] },
    { name: 'S2', goal: 'g', outcome: 'o', weekNumber: 2, durationWeeks: 1, taskIds: ['t3'] },
  ],
}

describe('stima AI', () => {
  it('normalizza: id unici, sprint solo su task esistenti, totali ricalcolati', () => {
    const r = normalizeEstimateResult(raw)
    expect(new Set(r.tasks.map((t) => t.id)).size).toBe(3)
    expect(r.tasks[1]?.hours).toBe(9)
    expect(r.sprints[0]?.taskIds).toEqual(['t1'])
    expect(r.totalHours).toBe(1 + 9 + 2 + 2 + 1)
    expect(r.totalDays).toBe(2)
  })

  it('genera sprint e task con ore in minuti, date e backlog', () => {
    const estimate: Estimate = {
      id: 'e1',
      name: 'Widget',
      projectId: null,
      input: {} as Estimate['input'],
      result: normalizeEstimateResult(raw),
      model: 'm',
      createdAt: '',
      updatedAt: '',
      appliedSprintIds: [],
      deletedAt: null,
    }
    const { sprints, tasks } = planFromEstimate(estimate, { projectId: 'p1', startDate: '2026-12-07' })
    expect(sprints.map((s) => [s.name, s.startDate, s.dueDate, s.status])).toEqual([
      ['S1', '2026-12-07', '2026-12-11', 'active'],
      ['S2', '2026-12-14', '2026-12-18', 'planning'],
    ])
    expect(tasks).toHaveLength(3)
    const ui = tasks.find((t) => t.title === 'UI')
    expect(ui?.sprintId).toBeNull() // l'id duplicato è stato rinominato e non è in nessuno sprint
    expect(ui?.status).toBe('backlog')
    expect(tasks.find((t) => t.title === 'Setup')?.estimateMinutes).toBe(60)
    expect(tasks.every((t) => t.projectId === 'p1' && t.estimateId === 'e1')).toBe(true)
    expect(estimateToMarkdown('Widget', estimate.result)).toContain('# Pianificazione Settimanale')
  })
})

describe('task negli slot', () => {
  const project = newProject({ id: 'p1' })
  const sprint = newSprint('p1', { id: 's1', status: 'active' })
  const mk = (id: string, start: string, end: string, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({
    id,
    title: 'P',
    type: 'PROJECT_P1',
    source: 'auto',
    projectId: 'p1',
    start,
    end,
    ...extra,
  })
  const tasks = [
    newTask({ id: 'a', projectId: 'p1', sprintId: 's1', priority: 'urgent', estimateMinutes: 90 }),
    newTask({ id: 'b', projectId: 'p1', sprintId: 's1', priority: 'low', estimateMinutes: 60 }),
    newTask({ id: 'c', projectId: 'p1', sprintId: 's1', status: 'done', completed: true }),
    newTask({ id: 'd', projectId: 'p1', sprintId: 'nuovo', estimateMinutes: 30 }),
  ]

  const ids = (events: CalendarEvent[], list = tasks, now = new Date('2026-12-01T08:00:00')) =>
    [...planTasks(events, list, [sprint], { now }).bySlot].map(([slot, parts]) => [
      slot,
      parts.map((p) => `${p.task.id}:${p.minutes}`),
    ])

  it('riempie gli slot in ordine di priorità, a pezzi da almeno 15 minuti', () => {
    const events = [
      mk('e1', '2026-12-07T09:00:00', '2026-12-07T10:00:00'),
      mk('e2', '2026-12-07T10:00:00', '2026-12-07T11:00:00'),
      mk('e3', '2026-12-07T11:00:00', '2026-12-07T12:00:00'),
    ]
    // a=90: e1 60 + e2 30 (completa); b=60 usa i 30 minuti restanti di e2 e finisce in e3.
    expect(ids(events)).toEqual([
      ['e1', ['a:60']],
      ['e2', ['a:30', 'b:30']],
      ['e3', ['b:30']],
    ])
  })

  it('mette più task nello stesso blocco', () => {
    const list = [
      newTask({ id: 'x', projectId: 'p1', priority: 'high', estimateMinutes: 30 }),
      newTask({ id: 'y', projectId: 'p1', priority: 'medium', estimateMinutes: 45 }),
      newTask({ id: 'z', projectId: 'p1', priority: 'low', estimateMinutes: 120 }),
    ]
    const events = [mk('e1', '2026-12-07T09:00:00', '2026-12-07T11:00:00')]
    expect(ids(events, list)).toEqual([['e1', ['x:30', 'y:45', 'z:45']]])
  })

  it('la scadenza vicina promuove di un livello ma non scavalca gli urgenti', () => {
    const list = [
      newTask({ id: 'm', projectId: 'p1', priority: 'medium', estimateMinutes: 60, dueDate: '2026-12-02' }),
      newTask({ id: 'h', projectId: 'p1', priority: 'high', estimateMinutes: 60, dueDate: '2027-01-30' }),
      newTask({ id: 'u', projectId: 'p1', priority: 'urgent', estimateMinutes: 60 }),
    ]
    const events = [mk('e1', '2026-12-07T09:00:00', '2026-12-07T12:00:00')]
    expect(ids(events, list)).toEqual([['e1', ['u:60', 'm:60', 'h:60']]])
  })

  it('esclude bloccati e in pausa e riporta in overflow ciò che non entra', () => {
    const list = [
      newTask({ id: 'a', projectId: 'p1', priority: 'high', estimateMinutes: 120 }),
      newTask({ id: 'b', projectId: 'p1', priority: 'low', estimateMinutes: 60 }),
      newTask({ id: 'k', projectId: 'p1', priority: 'urgent', status: 'blocked' }),
      newTask({ id: 'p', projectId: 'p1', priority: 'urgent', status: 'paused' }),
    ]
    const events = [mk('e1', '2026-12-07T09:00:00', '2026-12-07T10:00:00')]
    const plan = planTasks(events, list, [sprint], { now: new Date('2026-12-01T08:00:00') })
    expect([...plan.bySlot.values()][0]?.map((x) => x.task.id)).toEqual(['a'])
    expect(plan.overflow.map((o) => [o.task.id, o.missingMinutes])).toEqual([
      ['a', 60],
      ['b', 60],
    ])
  })

  it('un task fissato a mano occupa lo slot e non viene spostato', () => {
    const events = [mk('e1', '2026-12-07T09:00:00', '2026-12-07T10:00:00', { taskId: 'b' })]
    const parts = planTasks(events, tasks, [sprint]).bySlot.get('e1')
    expect(parts?.map((p) => [p.task.id, p.pinned])).toEqual([['b', true]])
    expect(remainingMinutes(project.id, tasks, [sprint])).toBe(150)
  })
})

describe('.ics', () => {
  it('esporta e reimporta titolo, orari e link', () => {
    const ics = eventsToIcs([
      {
        id: 'm1',
        title: 'Call; cliente, X',
        type: 'MEETING',
        source: 'manual',
        start: '2026-12-07T15:00:00',
        end: '2026-12-07T15:30:00',
        meetLink: 'https://meet.google.com/abc',
      },
    ])
    expect(ics).toContain('DTSTART:20261207T150000')
    expect(parseIcs(ics)).toEqual([
      {
        title: 'Call; cliente, X',
        start: '2026-12-07T15:00:00',
        end: '2026-12-07T15:30:00',
        meetLink: 'https://meet.google.com/abc',
        uid: expect.stringMatching(/@devhub$/),
        recurring: false,
      },
    ])
  })
})

describe('tempo e ricorrenze', () => {
  it('somma gli intervalli e chiude il cronometro', () => {
    const t = newTask({
      timeEntries: [
        { id: 'a', start: '2026-12-01T09:00:00.000Z', end: '2026-12-01T10:30:00.000Z' },
        { id: 'b', start: '2026-12-02T09:00:00.000Z', end: null },
      ],
    })
    expect(trackedMinutes(t, new Date('2026-12-02T09:30:00.000Z'))).toBe(120)
    expect(isRunning(t)).toBe(true)
    expect(isRunning(closeEntries(t, '2026-12-02T10:00:00.000Z'))).toBe(false)
    expect(formatMinutes(80)).toBe('1h20')
  })

  it('calcola la prossima scadenza (giorni lavorativi, settimane, mesi a fine mese)', () => {
    expect(nextRecurrenceDate({ every: 'daily', interval: 1, workdaysOnly: true }, '2026-12-04')).toBe(
      '2026-12-07',
    )
    expect(nextRecurrenceDate({ every: 'weekly', interval: 2 }, '2026-12-02')).toBe('2026-12-16')
    expect(nextRecurrenceDate({ every: 'monthly', interval: 1 }, '2026-01-31')).toBe('2026-02-28')
  })

  it('crea l’occorrenza successiva pulita e mai nel passato', () => {
    const done = newTask({
      title: 'Report',
      dueDate: '2026-11-01',
      recurrence: { every: 'weekly', interval: 1 },
      comments: [{ id: 'c', text: 'x', createdAt: '2026-11-01T00:00:00.000Z' }],
      timeEntries: [{ id: 'a', start: '2026-11-01T09:00:00.000Z', end: '2026-11-01T10:00:00.000Z' }],
      completed: true,
      status: 'done',
    })
    const next = nextOccurrence(done, '2026-12-02')
    expect(next?.dueDate).toBe('2026-12-06')
    expect(next).toMatchObject({
      completed: false,
      status: 'todo',
      comments: [],
      timeEntries: [],
      title: 'Report',
    })
    expect(next?.id).not.toBe(done.id)
    expect(nextOccurrence(newTask())).toBeNull()
  })
})

describe('markdownEdit', () => {
  it('grassetto: avvolge, toglie e usa il segnaposto', async () => {
    const { applyMarkdown } = await import('../src/shared/markdownEdit')
    expect(applyMarkdown('ciao mondo', 5, 10, 'bold').text).toBe('ciao **mondo**')
    expect(applyMarkdown('ciao **mondo**', 5, 14, 'bold').text).toBe('ciao mondo')
    expect(applyMarkdown('', 0, 0, 'italic').text).toBe('_testo in corsivo_')
  })
  it('elenchi: prefisso su ogni riga e rimozione', async () => {
    const { applyMarkdown } = await import('../src/shared/markdownEdit')
    expect(applyMarkdown('a\nb', 0, 3, 'bullet').text).toBe('- a\n- b')
    expect(applyMarkdown('- a\n- b', 0, 7, 'bullet').text).toBe('a\nb')
    expect(applyMarkdown('a\nb', 0, 3, 'numbered').text).toBe('1. a\n2. b')
    expect(applyMarkdown('- a', 0, 3, 'task').text).toBe('- [ ] a')
  })
})

describe('totali del planner', () => {
  it('le ferie non contano la pausa pranzo, la preparazione sì', async () => {
    const { minutesByType } = await import('../src/shared/planner/scheduleEngine')
    const { DEFAULT_SETTINGS } = await import('../src/shared/planner/scheduler')
    const ferie = {
      id: 'v',
      title: 'Ferie',
      start: '2026-12-07T09:00:00',
      end: '2026-12-07T18:00:00',
      type: 'VACATION' as const,
      source: 'manual' as const,
    }
    expect(minutesByType([ferie], DEFAULT_SETTINGS).VACATION).toBe(480)
    expect(minutesByType([ferie]).VACATION).toBe(540)
  })
})

describe('più progetti P1/P2', () => {
  it('ripartisce il budget condiviso in proporzione e rispetta il massimo', async () => {
    const { shareTargets } = await import('../src/shared/planner/scheduleEngine')
    const mk = (id: string, budgetMinutes?: number) => ({
      id,
      name: id,
      description: '',
      priority: 'P1' as const,
      budgetMinutes,
    })
    // il budget scritto a mano vale anche sotto il minimo; senza budget si usa il minimo
    expect(shareTargets([mk('a', 300)], 600, 1200).get('a')).toBe(300)
    expect(shareTargets([mk('a')], 600, 1200).get('a')).toBe(600)
    expect(shareTargets([mk('a', 1500)], 600, 1200).get('a')).toBe(1200)
    // due progetti 6 h + 6 h: il totale (12 h) supera il minimo e resta com'è
    const two = shareTargets([mk('a', 360), mk('b', 360)], 600, 1200)
    expect(two.get('a')).toBe(360)
    expect(two.get('b')).toBe(360)
    // 3 h + 3 h: restano 3 h ciascuno (il minimo è solo un avviso)
    const low = shareTargets([mk('a', 180), mk('b', 180)], 600, 1200)
    expect(low.get('a')).toBe(180)
    expect(low.get('b')).toBe(180)
    // budget oltre il massimo: il totale resta 20 h, in proporzione 3:1
    const over = shareTargets([mk('a', 1800), mk('b', 600)], 600, 1200)
    expect((over.get('a') ?? 0) + (over.get('b') ?? 0)).toBeLessThanOrEqual(1200)
    expect(over.get('a')).toBe(900)
  })
})

describe('Rigenera piano con più progetti P1', () => {
  it('piazza slot per entrambi i progetti e segnala il superamento del limite', async () => {
    const { regeneratePlan, frameEvents } = await import('../src/shared/planner/scheduleEngine')
    const { DEFAULT_SETTINGS, getMonday, durationOf } = await import('../src/shared/planner/scheduler')
    const settings = { ...structuredClone(DEFAULT_SETTINGS), maxProjects: { P1: 1, P2: 3, P3: 8 } }
    const monday = getMonday(new Date('2026-12-14T08:00:00'))
    const frame = frameEvents(monday, settings, [])
    const projects = [
      { id: 'a', name: 'A', description: '', priority: 'P1' as const, budgetMinutes: 360, taskIds: ['t1'] },
      { id: 'b', name: 'B', description: '', priority: 'P1' as const, budgetMinutes: 360, taskIds: ['t2'] },
    ]
    const result = regeneratePlan(
      { projects, events: [], declinedFixed: [] },
      frame,
      settings,
      monday,
      new Date('2026-12-14T08:00:00'),
    )
    const minutes = (id: string) =>
      result.events.filter((e) => e.projectId === id).reduce((sum, e) => sum + durationOf(e), 0)
    expect(minutes('a')).toBeGreaterThan(0)
    expect(minutes('b')).toBeGreaterThan(0)
    expect(minutes('a') + minutes('b')).toBeLessThanOrEqual(1200)
    expect(result.alerts.some((a) => a.includes('il limite è 1'))).toBe(true)
  })

  it('non mette a calendario i progetti senza task assegnati', async () => {
    const { regeneratePlan, frameEvents } = await import('../src/shared/planner/scheduleEngine')
    const { DEFAULT_SETTINGS, getMonday } = await import('../src/shared/planner/scheduler')
    const settings = structuredClone(DEFAULT_SETTINGS)
    const monday = getMonday(new Date('2026-12-14T08:00:00'))
    const projects = [
      { id: 'a', name: 'A', description: '', priority: 'P1' as const, budgetMinutes: 360 },
      { id: 'c', name: 'C', description: '', priority: 'P3' as const, durationMinutes: 60 },
    ]
    const result = regeneratePlan(
      { projects, events: [], declinedFixed: [] },
      frameEvents(monday, settings, []),
      settings,
      monday,
      new Date('2026-12-14T08:00:00'),
    )
    expect(result.events.filter((e) => e.projectId)).toEqual([])
    expect(result.alerts.filter((a) => a.includes('nessun task assegnato'))).toHaveLength(2)
  })
})
