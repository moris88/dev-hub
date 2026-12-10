import { describe, expect, it } from 'vitest'
import { contextItems } from '../src/shared/context-menu'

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
    expect(items.map((i) => i.action)).toEqual(['copy', 'selectAll', 'translate', 'ask', 'inspect'])
    expect(items[0]?.enabled).toBe(false)
    expect(items[2]).toMatchObject({ enabled: false, separator: true })
    expect(items[3]?.enabled).toBe(true)
    expect(items[4]?.separator).toBe(true)
  })
  it('in un campo con selezione: anche taglia e incolla', () => {
    const items = contextItems({ ...base, isEditable: true, hasSelection: true })
    expect(items.map((i) => [i.action, i.enabled])).toEqual([
      ['cut', true],
      ['copy', true],
      ['paste', true],
      ['selectAll', true],
      ['translate', true],
      ['ask', true],
      ['inspect', true],
    ])
  })
})
