import {
  boardNotes,
  clampRect,
  defaultRect,
  dueState,
  eventCounts,
  MIN_H,
  MIN_W,
  moveRect,
  normalizeLayout,
  placeNotes,
  resizeRect,
  taskCounts,
  todaysEvents,
  todaysMail,
  todaysTasks,
} from '@shared/board'
import { newNote, newTask } from '@shared/factories'
import { describe, expect, it } from 'vitest'

describe('bacheca: geometria', () => {
  it('tiene il post-it dentro la bacheca e sopra le misure minime', () => {
    expect(clampRect({ x: -20, y: 900, w: 10, h: 10 }, 800, 600)).toEqual({
      x: 0,
      y: 600 - MIN_H,
      w: MIN_W,
      h: MIN_H,
    })
    expect(clampRect({ x: 700, y: 0, w: 300, h: 100 }, 800, 600).x).toBe(500)
  })
  it('sposta e ridimensiona senza uscire dai bordi', () => {
    const r = { x: 100, y: 100, w: 200, h: 150 }
    expect(moveRect(r, 1000, -1000, 800, 600)).toEqual({ x: 600, y: 0, w: 200, h: 150 })
    expect(resizeRect(r, 5000, 5000, 800, 600)).toEqual({ x: 100, y: 100, w: 700, h: 500 })
    expect(resizeRect(r, -500, -500, 800, 600)).toMatchObject({ w: MIN_W, h: MIN_H })
  })
  it('i nuovi post-it si dispongono in griglia senza sovrapporsi', () => {
    const a = defaultRect(0, 800)
    const b = defaultRect(1, 800)
    expect(b.x).toBeGreaterThan(a.x + a.w - 1)
    const placed = placeNotes(['1', '2', '3'], { '2': { x: 400, y: 300, w: 200, h: 150 } }, 800, 600)
    expect(placed['2']).toEqual({ x: 400, y: 300, w: 200, h: 150 })
    expect(placed['1']).toEqual(defaultRect(0, 800))
    expect(placed['3']).toEqual(defaultRect(1, 800))
  })
  it('il layout salvato scarta le voci rotte', () => {
    expect(normalizeLayout({ a: { x: 1, y: 2, w: 3, h: 4 }, b: { x: 'no' }, c: null })).toEqual({
      a: { x: 1, y: 2, w: 3, h: 4 },
    })
    expect(normalizeLayout('boh')).toEqual({})
  })
})

describe('bacheca: contenuti di oggi', () => {
  it('task di oggi e scaduti, non completati né archiviati', () => {
    const tasks = [
      newTask({ title: 'ieri', dueDate: '2026-12-03' }),
      newTask({ title: 'oggi', dueDate: '2026-12-04' }),
      newTask({ title: 'domani', dueDate: '2026-12-05' }),
      newTask({ title: 'fatto', dueDate: '2026-12-04', completed: true }),
      newTask({ title: 'senza' }),
    ]
    expect(todaysTasks(tasks, '2026-12-04').map((t) => t.title)).toEqual(['ieri', 'oggi'])
  })
  it('eventi del giorno in ordine, senza rifiutati né sfondi', () => {
    const at = (h: number) => new Date(2026, 11, 4, h).toISOString()
    const ev = (id: string, h: number, extra = {}) => ({
      id,
      title: id,
      start: at(h),
      end: at(h + 1),
      type: 'MEETING' as const,
      source: 'manual' as const,
      ...extra,
    })
    const out = todaysEvents(
      [ev('b', 15), ev('a', 9), ev('x', 10, { declined: true }), ev('bg', 11, { display: 'background' })],
      '2026-12-04',
    )
    expect(out.map((e) => e.id)).toEqual(['a', 'b'])
    expect(todaysEvents([ev('a', 9)], '2026-12-05')).toEqual([])
  })
  it('sulla bacheca solo i post-it con scadenza, dal più vicino', () => {
    const notes = [
      newNote({ title: 'b', dueDate: '2026-12-10' }),
      newNote({ title: 'senza' }),
      newNote({ title: 'a', dueDate: '2026-12-05' }),
      newNote({ title: 'cestino', dueDate: '2026-12-01', deletedAt: '2026-12-02T00:00:00Z' }),
    ]
    expect(boardNotes(notes).map((n) => n.title)).toEqual(['a', 'b'])
  })
  it('stato della scadenza', () => {
    expect(dueState('2026-12-03', '2026-12-04')).toBe('overdue')
    expect(dueState('2026-12-04T10:00', '2026-12-04')).toBe('today')
    expect(dueState('2026-12-07', '2026-12-04')).toBe('soon')
    expect(dueState('2026-12-09', '2026-12-04')).toBe('later')
  })
})

describe('email ricevute oggi', () => {
  const mail = (id: string, receivedAt: string, extra: Record<string, unknown> = {}) =>
    ({ id, direction: 'in', receivedAt, deletedAt: null, subject: id, from: 'a@b.it', ...extra }) as never

  it('tiene solo la posta in arrivo di oggi, dalla più recente, senza cestino', () => {
    const today = '2026-12-07'
    const noon = new Date(2026, 11, 7, 12, 0).toISOString()
    const early = new Date(2026, 11, 7, 8, 0).toISOString()
    const yesterday = new Date(2026, 11, 6, 23, 0).toISOString()
    const list = [
      mail('vecchia', yesterday),
      mail('mattina', early),
      mail('mezzogiorno', noon),
      mail('inviata', noon, { direction: 'out' }),
      mail('cestino', noon, { deletedAt: '2026-12-07T13:00:00.000Z' }),
    ]
    expect(todaysMail(list, today).map((m) => m.id)).toEqual(['mezzogiorno', 'mattina'])
  })
})

describe('conteggi della bacheca', () => {
  it('divide gli eventi di oggi in programma ed effettuati', () => {
    const now = new Date('2026-12-07T12:00:00.000Z')
    const ev = (end: string) => ({ end }) as never
    const r = eventCounts(
      [ev('2026-12-07T10:00:00.000Z'), ev('2026-12-07T13:00:00.000Z'), ev('2026-12-07T15:00:00.000Z')],
      now,
    )
    expect(r).toEqual({ planned: 2, done: 1 })
  })

  it('conta chiusi, aperti e da fare dei task con scadenza oggi', () => {
    const t = (over: Record<string, unknown>) =>
      ({ deletedAt: null, dueDate: '2026-12-07', completed: false, status: 'todo', ...over }) as never
    const list = [
      t({ status: 'todo' }),
      t({ status: 'backlog' }),
      t({ status: 'progress' }),
      t({ status: 'done', completed: true }),
      t({ status: 'archived' }),
      t({ status: 'todo', dueDate: '2026-12-06' }),
      t({ status: 'todo', deletedAt: '2026-12-07T09:00:00.000Z' }),
    ]
    expect(taskCounts(list, '2026-12-07')).toEqual({ closed: 2, open: 3, todo: 2 })
  })
})
