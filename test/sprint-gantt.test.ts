import {
  buildGantt,
  dayNumber,
  dueSprintsByDay,
  GANTT_PAD_DAYS,
  keyFromDay,
  projectSpan,
} from '@shared/sprint-gantt'
import type { Project, Sprint, Task } from '@shared/types'
import { describe, expect, it } from 'vitest'

const sprint = (over: Partial<Sprint>): Sprint => ({
  id: 's1',
  name: 'Sprint 1',
  color: '#ff0000',
  description: '',
  startDate: '2026-12-01',
  dueDate: '2026-12-10',
  status: 'active',
  projectId: 'p1',
  estimateId: null,
  createdAt: '2026-11-30T00:00:00.000Z',
  updatedAt: null,
  deletedAt: null,
  ...over,
})

const task = (over: Partial<Task>): Task =>
  ({
    id: 't',
    sprintId: 's1',
    completed: false,
    deletedAt: null,
    estimateMinutes: 60,
    ...over,
  }) as Task

describe('dayNumber / keyFromDay', () => {
  it('fa il giro andata e ritorno e conta i giorni in modo esatto', () => {
    expect(keyFromDay(dayNumber('2026-12-13'))).toBe('2026-12-13')
    expect(dayNumber('2026-12-14') - dayNumber('2026-12-13')).toBe(1)
  })
})

describe('buildGantt', () => {
  it('disegna una barra proporzionale alle date e include oggi nel tracciato', () => {
    const model = buildGantt([sprint({})], [], '2026-12-05')
    expect(model.bars).toHaveLength(1)
    const bar = model.bars[0]
    expect(model.from).toBe(dayNumber('2026-12-01') - GANTT_PAD_DAYS)
    expect(bar.left).toBeGreaterThan(0)
    expect(bar.left + bar.width).toBeLessThan(100)
    expect(model.todayPct).toBeGreaterThan(bar.left)
    expect(model.todayPct).toBeLessThan(bar.left + bar.width)
  })

  it('separa gli sprint senza date o con scadenza prima dell’inizio', () => {
    const model = buildGantt(
      [
        sprint({ id: 'a', dueDate: null }),
        sprint({ id: 'b', startDate: '2026-12-10', dueDate: '2026-12-01' }),
      ],
      [],
      '2026-12-05',
    )
    expect(model.bars).toHaveLength(0)
    expect(model.undated.map((s) => s.id)).toEqual(['a', 'b'])
  })

  it('calcola l’avanzamento solo sui task dello sprint, senza quelli nel cestino', () => {
    const tasks = [
      task({ id: 'x', completed: true }),
      task({ id: 'y', completed: false }),
      task({ id: 'z', completed: true, deletedAt: '2026-12-02' }),
      task({ id: 'w', sprintId: 'altro', completed: true }),
    ]
    const bar = buildGantt([sprint({})], tasks, '2026-12-05').bars[0]
    expect(bar.taskCount).toBe(2)
    expect(bar.progress).toBe(0.5)
  })

  it('segna lo sprint scaduto solo se non è chiuso', () => {
    const late = sprint({ dueDate: '2026-12-03' })
    expect(buildGantt([late], [], '2026-12-05').bars[0].overdue).toBe(true)
    expect(buildGantt([{ ...late, status: 'completed' }], [], '2026-12-05').bars[0].overdue).toBe(false)
  })

  it('produce tacche sul lunedì dentro il tracciato', () => {
    const model = buildGantt([sprint({})], [], '2026-12-05')
    for (const tick of model.ticks) {
      expect(new Date(tick.day * 86_400_000).getUTCDay()).toBe(1)
      expect(tick.pct).toBeGreaterThanOrEqual(0)
      expect(tick.pct).toBeLessThanOrEqual(100)
    }
  })
})

describe('projectSpan', () => {
  const project = {
    id: 'p1',
    name: 'Progetto',
    color: '#00ff00',
    deletedAt: null,
  } as Project

  it('riassume intervallo, giorni rimanenti e lavoro aperto', () => {
    const sprints = [
      sprint({ id: 's1' }),
      sprint({ id: 's2', startDate: '2026-12-11', dueDate: '2026-12-20' }),
    ]
    const tasks = [
      task({ id: 'a', sprintId: 's1', estimateMinutes: 120 }),
      task({ id: 'b', sprintId: 's2', completed: true }),
    ]
    const span = projectSpan(project, sprints, tasks, '2026-12-05')
    expect(span.start).toBe('2026-12-01')
    expect(span.end).toBe('2026-12-20')
    expect(span.totalDays).toBe(20)
    expect(span.daysLeft).toBe(15)
    expect(span.openMinutes).toBe(120)
  })

  it('senza sprint datati non inventa un intervallo', () => {
    const span = projectSpan(project, [sprint({ dueDate: null })], [], '2026-12-05')
    expect(span.start).toBeNull()
    expect(span.totalDays).toBe(0)
  })
})

describe('dueSprintsByDay', () => {
  const project = { id: 'p1', name: 'Progetto', color: '#00ff00', deletedAt: null } as Project

  it('raggruppa per giorno solo gli sprint attivi o in pianificazione', () => {
    const map = dueSprintsByDay(
      [
        sprint({ id: 'a', status: 'active', dueDate: '2026-12-10' }),
        sprint({ id: 'b', status: 'planning', dueDate: '2026-12-10' }),
        sprint({ id: 'c', status: 'completed', dueDate: '2026-12-10' }),
        sprint({ id: 'd', status: 'active', dueDate: '2026-12-20', deletedAt: '2026-12-01' }),
        sprint({ id: 'e', status: 'active', dueDate: null }),
      ],
      [project],
    )
    expect(Object.keys(map)).toEqual(['2026-12-10'])
    expect(map['2026-12-10'].map((s) => s.id)).toEqual(['a', 'b'])
    expect(map['2026-12-10'][0].label).toBe('Sprint 1 · Progetto')
  })
})
