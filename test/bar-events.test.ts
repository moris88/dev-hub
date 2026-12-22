import { describe, expect, it } from 'vitest'
import { nextEventAfter, POPOVER_WIDTH, popoverRect, todayEvents } from '../src/shared/bar-events'
import type { CalendarEvent } from '../src/shared/planner/scheduler'

const DAY = '2026-12-18'
const base = { type: 'meeting', source: 'manual' } as const

const ev = (over: Partial<CalendarEvent>): CalendarEvent =>
  ({
    id: 'e',
    title: 'Evento',
    start: `${DAY}T09:00`,
    end: `${DAY}T09:30`,
    ...base,
    ...over,
  }) as CalendarEvent

describe('todayEvents', () => {
  it('tiene solo gli eventi del giorno, in ordine d’orario, senza quelli rifiutati o in sfondo', () => {
    const rows = todayEvents(
      [
        ev({ id: 'tardi', start: `${DAY}T15:00`, end: `${DAY}T16:00` }),
        ev({
          id: 'altro-giorno',
          start: '2026-12-19T09:00',
          end: '2026-12-19T10:00',
        }),
        ev({ id: 'rifiutato', declined: true }),
        ev({ id: 'sfondo', display: 'background' }),
        ev({ id: 'presto', start: `${DAY}T08:15`, end: `${DAY}T08:45` }),
      ],
      DAY,
    )
    expect(rows.map((r) => r.id)).toEqual(['presto', 'tardi'])
    expect(rows[0]).toMatchObject({
      start: '08:15',
      end: '08:45',
      meetLink: null,
    })
  })

  it('riconosce il link Meet solo se è https', () => {
    const [a, b] = todayEvents(
      [
        ev({ id: 'ok', meetLink: 'https://meet.google.com/abc-defg-hij' }),
        ev({ id: 'no', start: `${DAY}T10:00`, meetLink: 'http://vecchio.it' }),
      ],
      DAY,
    )
    expect(a?.meetLink).toBe('https://meet.google.com/abc-defg-hij')
    expect(b?.meetLink).toBeNull()
  })

  it('un titolo vuoto diventa «Senza titolo»', () => {
    expect(todayEvents([ev({ title: '   ' })], DAY)[0]?.title).toBe('Senza titolo')
  })

  it('esclude ferie, permessi e festivi', () => {
    const rows = todayEvents(
      [
        ev({ id: 'ferie', type: 'VACATION' }),
        ev({ id: 'permesso', type: 'LEAVE', start: `${DAY}T10:00`, end: `${DAY}T12:00` }),
        ev({ id: 'festivo', type: 'HOLIDAY', start: `${DAY}T11:00`, end: `${DAY}T12:00` }),
        ev({ id: 'riunione', start: `${DAY}T15:00`, end: `${DAY}T16:00` }),
        ev({ id: 'google', origin: 'google', start: `${DAY}T17:00`, end: `${DAY}T18:00` }),
      ],
      DAY,
    )
    expect(rows.map((r) => r.id)).toEqual(['riunione'])
  })
})

describe('nextEventAfter', () => {
  const rows = [
    { id: 'a', title: 'Riunione', start: '09:00', end: '09:30', meetLink: null },
    { id: 'b', title: 'Review', start: '14:30', end: '15:00', meetLink: null },
    { id: 'c', title: 'Senza ora', start: '', end: '', meetLink: null },
  ]

  it('dà i minuti che mancano al prossimo evento non ancora iniziato', () => {
    expect(nextEventAfter(rows, 8 * 60)).toEqual({ title: 'Riunione', minutes: 60 })
    expect(nextEventAfter(rows, 14 * 60 + 30)).toEqual({ title: 'Review', minutes: 0 })
  })

  it('non dà nulla se tutti gli eventi sono già iniziati o non hanno orario', () => {
    expect(nextEventAfter(rows, 15 * 60)).toBeNull()
    expect(nextEventAfter([], 8 * 60)).toBeNull()
  })
})

describe('popoverRect', () => {
  const area = { x: 0, y: 0, width: 1920, height: 1040 }

  it('si apre sotto una barra in alto e sopra una barra in basso', () => {
    const top = { x: 0, y: 0, width: 1920, height: 48 }
    expect(popoverRect(top, 'top', area, 2).y).toBe(48)
    const bottom = { x: 0, y: 992, width: 1920, height: 48 }
    const rect = popoverRect(bottom, 'bottom', area, 2)
    expect(rect.y + rect.height).toBe(992)
  })

  it('si apre a destra di una barra a sinistra e a sinistra di una barra a destra', () => {
    const left = { x: 0, y: 0, width: 48, height: 1040 }
    expect(popoverRect(left, 'left', area, 1).x).toBe(48)
    const right = { x: 1872, y: 0, width: 48, height: 1040 }
    const rect = popoverRect(right, 'right', area, 1)
    expect(rect.x + rect.width).toBe(1872)
  })

  it("con il punto del clic si centra sotto l'icona, senza uscire dallo schermo", () => {
    const top = { x: 0, y: 0, width: 1920, height: 48 }
    const centered = popoverRect(top, 'top', area, 2, { x: 800, y: 20 })
    expect(centered.x + centered.width / 2).toBe(800)
    const edge = popoverRect(top, 'top', area, 2, { x: 1910, y: 20 })
    expect(edge.x + edge.width).toBe(area.width)
  })

  it('resta dentro lo schermo e rispetta la larghezza del menu', () => {
    const rect = popoverRect({ x: 1900, y: 1000, width: 48, height: 48 }, 'top', area, 50)
    expect(rect.width).toBe(POPOVER_WIDTH)
    expect(rect.x + rect.width).toBeLessThanOrEqual(area.width)
    expect(rect.y + rect.height).toBeLessThanOrEqual(area.height)
  })
})
