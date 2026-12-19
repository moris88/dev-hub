import { describe, expect, it } from 'vitest'
import { type BarModuleId, barSlots, splitBarModules } from '../src/shared/bar'

describe('barSlots: quante icone entrano', () => {
  it('uno schermo largo entra in molte icone', () => {
    // 1920 px - margini e bordo, più un gap: (1914) / (48 + 4) = 36 icone.
    expect(barSlots(1920, 'normal')).toBe(36)
  })

  it('uno schermo piccolo ne entra meno, e la barra del sottile ne entra di più', () => {
    // (800 - 10 + 4) / (48 + 4) = 15.
    expect(barSlots(800, 'normal')).toBe(15)
    expect(barSlots(800, 'thin')).toBe(Math.floor((800 - 10 + 4) / (36 + 4)))
  })

  it('una barra troppo corta non ha posti, mai un numero negativo', () => {
    expect(barSlots(0, 'normal')).toBe(0)
    expect(barSlots(3, 'large')).toBe(0)
  })
})

describe('splitBarModules: icone visibili e raggruppate', () => {
  const modules: BarModuleId[] = ['quick', 'capture', 'music', 'events', 'clipboard']

  it('se entrano tutte non c’è nulla nel menu «Altre»', () => {
    expect(splitBarModules(modules, 5)).toEqual({ visible: modules, hidden: [] })
    expect(splitBarModules(modules, 9).hidden).toEqual([])
  })

  it('se non entrano, l’ultimo posto va a «Altre» e le restanti finiscono nel menu', () => {
    const { visible, hidden } = splitBarModules(modules, 3)
    expect(visible).toEqual(['quick', 'capture'])
    expect(hidden).toEqual(['music', 'events', 'clipboard'])
  })

  it('senza posti, tutte le icone finiscono nel menu', () => {
    expect(splitBarModules(modules, 0)).toEqual({ visible: [], hidden: modules })
  })
})
