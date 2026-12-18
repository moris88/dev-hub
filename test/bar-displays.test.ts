import { describe, expect, it } from 'vitest'
import { DEFAULT_BAR, normalizeBar } from '../src/shared/bar'

describe('normalizeBar: schermi', () => {
  it('di base la barra va su un solo schermo', () => {
    expect(DEFAULT_BAR.allDisplays).toBe(false)
    expect(normalizeBar({}).allDisplays).toBe(false)
  })

  it('accetta «tutti gli schermi» solo se è true esplicito', () => {
    expect(normalizeBar({ allDisplays: true }).allDisplays).toBe(true)
    expect(normalizeBar({ allDisplays: 'yes' }).allDisplays).toBe(false)
  })
})
