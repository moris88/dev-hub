import { newTask } from '@shared/factories'
import { cleanQuickInput, QUICK_TITLE_MAX, quickTaskToTask, sortQuickTasks } from '@shared/quick-tasks'
import type { QuickTask } from '@shared/types'
import { describe, expect, it } from 'vitest'

const quick = (id: string, createdAt: string): QuickTask => ({
  id,
  title: `Titolo ${id}`,
  description: 'Descrizione',
  createdAt,
  updatedAt: createdAt,
})

describe('task al volo', () => {
  it('richiede un titolo e ripulisce la descrizione', () => {
    expect(cleanQuickInput('   ', 'x')).toBeNull()
    expect(cleanQuickInput('  Chiamare Anna  ', '  note  ')).toEqual({
      title: 'Chiamare Anna',
      description: 'note',
    })
    expect(cleanQuickInput('Titolo', '')).toEqual({ title: 'Titolo', description: '' })
  })

  it('taglia il titolo oltre il limite', () => {
    expect(cleanQuickInput('a'.repeat(QUICK_TITLE_MAX + 50), '')?.title).toHaveLength(QUICK_TITLE_MAX)
  })

  it('converte in task mantenendo i campi del base', () => {
    const base = newTask({ projectId: 'p1', estimateMinutes: 90 })
    const out = quickTaskToTask(quick('a', '2026-12-01T10:00:00.000Z'), base)
    expect(out.id).toBe(base.id)
    expect(out.projectId).toBe('p1')
    expect(out.estimateMinutes).toBe(90)
    expect(out.title).toBe('Titolo a')
    expect(out.description).toBe('Descrizione')
  })

  it('ordina dal più recente', () => {
    const list = [quick('old', '2026-11-01T00:00:00.000Z'), quick('new', '2026-12-01T00:00:00.000Z')]
    expect(sortQuickTasks(list).map((q) => q.id)).toEqual(['new', 'old'])
  })
})
