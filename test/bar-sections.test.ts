import { describe, expect, it } from 'vitest'
import {
  BAR_SECTION_GROUPS,
  BAR_SECTION_VIEWS,
  barSectionRows,
  isBarSectionView,
} from '../src/shared/bar-sections'

describe('catalogo «Tutte le sezioni»', () => {
  it('ogni sezione compare una sola volta', () => {
    expect(new Set(BAR_SECTION_VIEWS).size).toBe(BAR_SECTION_VIEWS.length)
  })

  it('ogni categoria ha un titolo e almeno una sezione', () => {
    for (const group of BAR_SECTION_GROUPS) {
      expect(group.title.trim()).not.toBe('')
      expect(group.items.length).toBeGreaterThan(0)
    }
  })

  it('riconosce solo le sezioni del catalogo', () => {
    expect(isBarSectionView('board')).toBe(true)
    expect(isBarSectionView('sql')).toBe(true)
    expect(isBarSectionView('dashboard')).toBe(true)
    expect(isBarSectionView('nonEsiste')).toBe(false)
    expect(isBarSectionView(null)).toBe(false)
  })

  it('conta le righe: una per sezione più un titolo per categoria', () => {
    expect(barSectionRows()).toBe(BAR_SECTION_VIEWS.length + BAR_SECTION_GROUPS.length)
  })
})
