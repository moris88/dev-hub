import { describe, expect, it } from 'vitest'
import { newProject, newSprint, newTask } from '../src/shared/factories'
import { burndown, computeStats, minutesByType } from '../src/shared/stats'

const now = new Date('2026-12-02T10:00:00') // mercoledì
const p = newProject({ id: 'p1', name: 'Alfa' })
const s = newSprint('p1', { id: 's1', status: 'active', name: 'S1' })

describe('statistiche dashboard', () => {
  const tasks = [
    newTask({
      id: 'a',
      projectId: 'p1',
      sprintId: 's1',
      estimateMinutes: 60,
      createdAt: '2026-11-20T09:00:00',
      completed: true,
      status: 'done',
      completedAt: '2026-12-01T09:00:00',
    }),
    newTask({
      id: 'b',
      projectId: 'p1',
      sprintId: 's1',
      estimateMinutes: 120,
      dueDate: '2026-12-01',
      priority: 'high',
      createdAt: '2026-12-01T08:00:00',
    }),
    newTask({
      id: 'c',
      projectId: 'p1',
      estimateMinutes: null,
      status: 'blocked',
      dueDate: '2026-12-02',
      createdAt: '2026-11-01T08:00:00',
    }),
    newTask({ id: 'd', projectId: 'p1', status: 'archived' }),
  ]
  const stats = computeStats(tasks, [p], [s], now, 4)

  it('conta aperti, scaduti, completati e ore residue', () => {
    expect(stats.open).toBe(2)
    expect(stats.overdue).toBe(1)
    expect(stats.completedTotal).toBe(1)
    expect(stats.completedLast7).toBe(1)
    expect(stats.openMinutes).toBe(120 + 120)
    expect(stats.completionRate).toBe(33)
    expect(stats.avgCompletionDays).toBeCloseTo(11, 0)
  })

  it('raggruppa per settimana, stato, scadenza e sprint', () => {
    expect(stats.weekly).toHaveLength(4)
    expect(stats.weekly.at(-1)).toMatchObject({ start: '2026-11-30', completed: 1 })
    expect(stats.byStatus.find((x) => x.key === 'blocked')?.count).toBe(1)
    expect(stats.dueBuckets.find((x) => x.key === 'overdue')?.count).toBe(1)
    expect(stats.dueBuckets.find((x) => x.key === 'today')?.count).toBe(1)
    expect(stats.sprints[0]).toMatchObject({ done: 1, total: 2 })
    expect(stats.projects[0]).toMatchObject({ id: 'p1', open: 2, done: 1 })
  })

  it('somma i minuti del calendario per tipo, senza slot rifiutati', () => {
    const ev = (type: string, start: string, end: string, extra = {}) =>
      ({ id: start, title: 't', type, source: 'auto', start, end, ...extra }) as never
    const r = minutesByType([
      ev('MEETING', '2026-12-02T09:00:00', '2026-12-02T10:00:00'),
      ev('MEETING', '2026-12-02T11:00:00', '2026-12-02T11:30:00'),
      ev('PROJECT_P1', '2026-12-02T12:00:00', '2026-12-02T14:00:00', { declined: true }),
    ])
    expect(r).toEqual({ MEETING: 90 })
  })
})

describe('burndown', () => {
  it('calcola ideale e reale per giorno', () => {
    const sp = newSprint('p1', { id: 's1', startDate: '2026-12-01', dueDate: '2026-12-05' })
    const t = [
      newTask({
        sprintId: 's1',
        estimateMinutes: 120,
        createdAt: '2026-12-01T08:00:00',
        completed: true,
        status: 'done',
        completedAt: '2026-12-02T10:00:00',
      }),
      newTask({ sprintId: 's1', estimateMinutes: 120, createdAt: '2026-12-01T08:00:00' }),
    ]
    const points = burndown(sp, t, new Date('2026-12-03T12:00:00'))
    expect(points).toHaveLength(5)
    expect(points[0]).toMatchObject({ date: '2026-12-01', ideal: 240, actual: 240 })
    expect(points[1]?.actual).toBe(120)
    expect(points[4]).toMatchObject({ ideal: 0, actual: null })
  })
})
