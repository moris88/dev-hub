import {
  filterByLabel,
  parseCommandInput,
  parseThemeArg,
  parseTimerMinutes,
  suggestCommands,
} from '@shared/commands'
import { describe, expect, it } from 'vitest'

describe('parseCommandInput', () => {
  it('riconosce solo il testo che inizia con /', () => {
    expect(parseCommandInput('task')).toBeNull()
    expect(parseCommandInput('/ta')).toEqual({
      name: 'ta',
      args: '',
      complete: false,
    })
    expect(parseCommandInput('  /Task  Rispondere al cliente ')).toEqual({
      name: 'task',
      args: 'Rispondere al cliente',
      complete: true,
    })
  })
})

describe('suggestCommands', () => {
  it('propone i comandi che iniziano col nome', () => {
    const names = suggestCommands({ name: 'p', args: '', complete: false }).map((c) => c.name)
    expect(names).toEqual(['pull', 'push'])
    expect(suggestCommands({ name: '', args: '', complete: false }).length).toBeGreaterThan(10)
  })
  it('col nome concluso solo quello esatto', () => {
    expect(suggestCommands({ name: 'task', args: 'x', complete: true }).map((c) => c.name)).toEqual(['task'])
    expect(suggestCommands({ name: 'ta', args: 'x', complete: true })).toEqual([])
  })
})

describe('argomenti', () => {
  it('minuti del timer', () => {
    expect(parseTimerMinutes('25', 600)).toBe(25)
    expect(parseTimerMinutes('0', 600)).toBeNull()
    expect(parseTimerMinutes('2.5', 600)).toBeNull()
    expect(parseTimerMinutes('601', 600)).toBeNull()
  })
  it('tema', () => {
    expect(parseThemeArg('Scuro')).toBe('dark')
    expect(parseThemeArg('blu')).toBeNull()
  })
  it('filtro per nome senza accenti', () => {
    const items = [{ label: 'Attività' }, { label: 'Git' }]
    expect(filterByLabel(items, 'attivita')).toEqual([{ label: 'Attività' }])
    expect(filterByLabel(items, '')).toEqual(items)
  })
})
