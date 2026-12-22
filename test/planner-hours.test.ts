import { describe, expect, it } from 'vitest'
import { hoursProblem } from '../src/shared/planner/hours'
import { DEFAULT_SETTINGS } from '../src/shared/planner/scheduler'

const base = { ...DEFAULT_SETTINGS, workStart: '09:00', workEnd: '18:00', shortDays: {}, lateStartDays: {} }

describe('coerenza degli orari del Calendario', () => {
  it('orari validi non danno errore', () => {
    expect(hoursProblem(base)).toBeNull()
    expect(hoursProblem({ ...base, lateStartDays: { '1': '10:00' }, shortDays: { '4': '16:00' } })).toBeNull()
  })
  it('inizio giornata non prima della fine', () => {
    expect(hoursProblem({ ...base, workStart: '18:00', workEnd: '09:00' })).toContain('Inizio giornata')
    expect(hoursProblem({ ...base, workStart: '09:00', workEnd: '09:00' })).toContain('Inizio giornata')
  })
  it("inizio ritardato non può essere prima dell'inizio generale né dopo la fine del giorno", () => {
    expect(hoursProblem({ ...base, lateStartDays: { '0': '08:00' } })).toContain('Lunedì')
    expect(hoursProblem({ ...base, lateStartDays: { '2': '18:00' } })).toContain('Mercoledì')
    expect(hoursProblem({ ...base, lateStartDays: { '3': '09:00' } })).toBeNull()
  })
  it("fine ridotta non può essere prima dell'inizio del giorno (es. 7:00 con inizio 9:00)", () => {
    expect(hoursProblem({ ...base, shortDays: { '4': '07:00' } })).toContain('Venerdì')
    expect(hoursProblem({ ...base, lateStartDays: { '1': '11:00' }, shortDays: { '1': '10:00' } })).toContain(
      'Martedì',
    )
  })
  it('fine ridotta non può essere dopo la fine generale', () => {
    expect(hoursProblem({ ...base, shortDays: { '0': '19:00' } })).toContain('Lunedì')
  })
})
