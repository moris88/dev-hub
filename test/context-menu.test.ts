import { describe, expect, it } from 'vitest'
import {
  contextItems,
  MENU_HINT_HEIGHT,
  MENU_ITEM_HEIGHT,
  MENU_SEPARATOR_HEIGHT,
  MENU_WIDTH,
  menuSize,
} from '../src/shared/context-menu'

const base = {
  isEditable: false,
  hasSelection: false,
  canCut: true,
  canCopy: true,
  canPaste: true,
  canSelectAll: true,
}

describe('context-menu', () => {
  it('fuori dai campi: copia, seleziona tutto e ispeziona', () => {
    const items = contextItems(base)
    expect(items.map((i) => i.action)).toEqual([
      'copy',
      'selectAll',
      'sticky',
      'captureRegion',
      'captureScreen',
      'translate',
      'ask',
      'inspect',
    ])
    expect(items[0]?.enabled).toBe(false)
    expect(items[2]).toMatchObject({ enabled: true, separator: true })
    expect(items[5]).toMatchObject({ enabled: false, separator: true })
    expect(items[6]?.enabled).toBe(true)
    expect(items[7]?.separator).toBe(true)
  })
  it('in un campo con selezione: anche taglia e incolla', () => {
    const items = contextItems({ ...base, isEditable: true, hasSelection: true })
    expect(items.map((i) => [i.action, i.enabled])).toEqual([
      ['cut', true],
      ['copy', true],
      ['paste', true],
      ['selectAll', true],
      ['sticky', true],
      ['captureRegion', true],
      ['captureScreen', true],
      ['translate', true],
      ['ask', true],
      ['inspect', true],
    ])
  })
})

describe('menuSize', () => {
  it('conta voci, separatori e bordo', () => {
    const items = [
      { action: 'copy' as const, label: 'Copia', enabled: true },
      { action: 'inspect' as const, label: 'Ispeziona', enabled: true, separator: true },
    ]
    expect(menuSize(items)).toEqual({
      width: MENU_WIDTH,
      height: 2 * MENU_ITEM_HEIGHT + MENU_SEPARATOR_HEIGHT + 10,
    })
  })
})

describe('descrizioni del menu', () => {
  it('ogni voce ha una descrizione e l’altezza la include', () => {
    const items = contextItems(base)
    expect(items.every((i) => i.hint && i.hint.length > 0)).toBe(true)
    const withHints = items.filter((i) => i.hint).length
    expect(menuSize(items).height).toBe(
      items.length * MENU_ITEM_HEIGHT +
        withHints * MENU_HINT_HEIGHT +
        items.filter((i) => i.separator).length * MENU_SEPARATOR_HEIGHT +
        10,
    )
  })
})
