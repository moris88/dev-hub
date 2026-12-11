import { describe, expect, it } from 'vitest'
import { newTask } from '../src/shared/factories'
import {
  cleanLogItems,
  compareEstimates,
  deviation,
  groupHours,
  logTask,
  minutesBetween,
  newRetroReport,
  normalizeRetroReport,
  retroMarkdown,
  retroTrend,
} from '../src/shared/planner/retro-stats'

const from = new Date('2026-12-07T00:00:00')
const to = new Date('2026-12-14T00:00:00')
const now = new Date('2026-12-11T18:00:00')

describe('registrazione', () => {
  it('scarta righe vuote, doppie o fuori misura', () => {
    expect(
      cleanLogItems([
        { taskId: 'a', minutes: 90, done: false },
        { taskId: 'a', minutes: 30, done: false },
        { taskId: 'b', minutes: 0, done: false },
        { taskId: 'c', minutes: 0, done: true },
        { taskId: 'd', minutes: 2000, done: false },
      ]),
    ).toEqual([
      { taskId: 'a', minutes: 90, done: false },
      { taskId: 'c', minutes: 0, done: true },
    ])
  })

  it('aggiunge un intervallo nel giorno e chiude il task con «terminato»', () => {
    const task = newTask({ title: 'X' })
    const out = logTask(
      task,
      '2026-12-09',
      { taskId: task.id, minutes: 90, done: true },
      '2026-12-09T18:00:00.000Z',
    )
    expect(out.timeEntries).toHaveLength(1)
    expect(minutesBetween(out, from, to, now)).toBe(90)
    expect(new Date(out.timeEntries[0]?.start ?? '').getHours()).toBe(9)
    expect(out).toMatchObject({ completed: true, status: 'done', completedAt: '2026-12-09T18:00:00.000Z' })
    const onlyDone = logTask(task, '2026-12-09', { taskId: task.id, minutes: 0, done: true })
    expect(onlyDone.timeEntries).toHaveLength(0)
  })
})

describe('stima vs reale', () => {
  it('confronta i task lavorati o completati nella settimana', () => {
    const a = logTask(newTask({ title: 'A', estimateMinutes: 120 }), '2026-12-08', {
      taskId: 'x',
      minutes: 180,
      done: false,
    })
    const b = logTask(
      newTask({ title: 'B' }),
      '2026-12-09',
      { taskId: 'x', minutes: 60, done: true },
      '2026-12-09T10:00:00.000Z',
    )
    const old = logTask(newTask({ title: 'Vecchio', estimateMinutes: 60 }), '2026-11-30', {
      taskId: 'x',
      minutes: 60,
      done: false,
    })
    const out = compareEstimates([a, b, old, newTask({ title: 'Mai toccato' })], () => 'P', from, to, now)
    expect(out.rows.map((r) => r.title)).toEqual(['A', 'B'])
    expect(out.rows[1]).toMatchObject({ estimateMinutes: 30, defaultEstimate: true, completed: true })
    expect(out.estimateMinutes).toBe(150)
    expect(out.actualMinutes).toBe(240)
    expect(out.deviationPct).toBe(60)
  })

  it('scostamento nullo senza stima', () => {
    expect(deviation(0, 30)).toBeNull()
    expect(deviation(60, 30)).toBe(-50)
  })
})

describe('report salvati', () => {
  const cmp = { rows: [], estimateMinutes: 120, actualMinutes: 180, deviationPct: 50 }
  const base = {
    weekLabel: 'w',
    hoursByType: [{ label: 'P1', minutes: 60 }],
    slotMinutes: 60,
    comparison: cmp,
    completedCount: 1,
    note: '',
  }

  it('normalizza dati sporchi e ricalcola lo scostamento', () => {
    const r = normalizeRetroReport({
      weekKey: 'x',
      comparison: { estimateMinutes: 60, actualMinutes: 30, rows: [{ title: 'a', estimateMinutes: -5 }] },
      hoursByType: [{ minutes: 3 }],
    })
    expect(r.weekKey).toBe('')
    expect(r.comparison.deviationPct).toBe(-50)
    expect(r.comparison.rows[0]?.estimateMinutes).toBe(0)
    expect(r.hoursByType).toEqual([])
  })

  it('statistiche: un punto per settimana (l’ultimo salvato), in ordine', () => {
    const a = newRetroReport({ ...base, weekKey: '2026-12-07' }, '2026-12-11T10:00:00Z')
    const b = newRetroReport(
      { ...base, weekKey: '2026-12-07', comparison: { ...cmp, actualMinutes: 60 } },
      '2026-12-11T12:00:00Z',
    )
    const c = newRetroReport({ ...base, weekKey: '2026-11-30' }, '2026-12-04T10:00:00Z')
    const t = retroTrend([a, b, c])
    expect(t.points.map((p) => p.weekKey)).toEqual(['2026-11-30', '2026-12-07'])
    expect(t.points[1]?.actualMinutes).toBe(60)
    expect(t.estimateMinutes).toBe(240)
    expect(t.actualMinutes).toBe(240)
  })

  it('raggruppa le ore e crea il Markdown', () => {
    expect(
      groupHours([
        { label: 'P1', minutes: 30 },
        { label: 'Meeting', minutes: 60 },
        { label: 'P1', minutes: 45 },
      ]),
    ).toEqual([
      { label: 'P1', minutes: 75 },
      { label: 'Meeting', minutes: 60 },
    ])
    const md = retroMarkdown({
      weekLabel: '7–11 dic',
      completed: [{ title: 'Login', project: 'App', minutes: 60 }],
      comparison: {
        rows: [
          {
            taskId: '1',
            title: 'Lo|gin',
            project: 'App',
            estimateMinutes: 60,
            defaultEstimate: false,
            actualMinutes: 30,
            totalMinutes: 90,
            completed: true,
          },
        ],
        estimateMinutes: 60,
        actualMinutes: 90,
        deviationPct: 50,
      },
      note: 'Riprendere',
      format: (m) => `${m}m`,
    })
    expect(md).toContain('### App')
    expect(md).toContain('| Lo/gin | App | 60m | 90m |')
    expect(md).toContain('(+50%)')
    expect(md).toContain('## Nota per la prossima settimana')
  })
})
