import { describe, expect, it } from 'vitest'
import { notesDueOn } from '../src/shared/note-due'

describe('note in scadenza', () => {
  const notes = [
    { dueDate: '2026-12-22', deletedAt: null },
    { dueDate: '2026-12-22', deletedAt: null },
    { dueDate: '2026-12-22', deletedAt: '2026-12-21T10:00:00.000Z' },
    { dueDate: '2026-12-23', deletedAt: null },
    { dueDate: null, deletedAt: null },
  ]
  it('conta solo le note non cestinate con scadenza nel giorno indicato', () => {
    expect(notesDueOn(notes, '2026-12-22')).toBe(2)
  })
  it('restituisce zero se nessuna nota scade quel giorno', () => {
    expect(notesDueOn(notes, '2026-12-24')).toBe(0)
    expect(notesDueOn([], '2026-12-22')).toBe(0)
  })
})
