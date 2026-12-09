import { autoSprints, draftFromResult, emptyDraft, resultFromDraft } from '@shared/estimate-manual'
import type { EstimateTask } from '@shared/types'
import { describe, expect, it } from 'vitest'

const task = (id: string, hours: number, title = id): EstimateTask => ({
  id,
  title,
  description: '',
  hours,
  area: 'Frontend',
})

describe('stime manuali', () => {
  it('calcola i totali e scarta i task senza titolo', () => {
    const r = resultFromDraft({
      ...emptyDraft(),
      tasks: [task('a', 10), task('b', 6), task('c', 99, ' ')],
      bufferHours: 4,
      changeRequestHours: 2,
      features: 'Login\n\n Report ',
    })
    expect(r.tasks.map((t) => t.id)).toEqual(['a', 'b'])
    expect(r.totalHours).toBe(22)
    expect(r.totalDays).toBe(3)
    expect(r.features).toEqual(['Login', 'Report'])
  })

  it('il buffer conta anche senza task', () => {
    expect(resultFromDraft({ ...emptyDraft(), tasks: [], bufferHours: 8 }).totalHours).toBe(8)
  })

  it('andata e ritorno tra bozza e risultato', () => {
    const r = resultFromDraft({
      ...emptyDraft(),
      tasks: [task('a', 3)],
      risks: 'x\ny',
    })
    expect(resultFromDraft(draftFromResult(r))).toEqual(r)
  })

  it('crea sprint settimanali riempiendo le 40 ore', () => {
    const s = autoSprints([task('a', 30), task('b', 20), task('c', 90), task('d', 5)])
    expect(s.map((x) => [x.weekNumber, x.durationWeeks, x.taskIds])).toEqual([
      [1, 1, ['a']],
      [2, 1, ['b']],
      [3, 3, ['c']],
      [6, 1, ['d']],
    ])
    expect(autoSprints([])).toEqual([])
  })

  it('gli sprint generati restano validi nel risultato', () => {
    const tasks = [task('a', 8), task('b', 8)]
    const r = resultFromDraft({
      ...emptyDraft(),
      tasks,
      sprints: autoSprints(tasks),
    })
    expect(r.sprints[0]?.taskIds).toEqual(['a', 'b'])
  })
})
