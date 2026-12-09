import { describe, expect, it } from 'vitest'
import { moveSection, normalizeSidebar, sidebarOrder, toggleHidden } from '../src/shared/sidebar'

const ALL = ['dashboard', 'board', 'work', 'git', 'ide', 'tools', 'settings']

describe('shared/sidebar', () => {
  it('normalizza: scarta sconosciute, fisse e doppioni, aggiunge le nuove in fondo', () => {
    expect(
      normalizeSidebar({ order: ['ide', 'x', 'ide', 'tools'], hidden: ['dashboard', 'git'] }, ALL),
    ).toEqual({
      order: ['ide', 'work', 'git'],
      hidden: ['git'],
    })
    expect(normalizeSidebar(null, ALL)).toEqual({
      order: ['work', 'git', 'ide'],
      hidden: [],
    })
  })
  it('ordina con le fisse ai bordi e senza le nascoste', () => {
    expect(sidebarOrder({ order: ['ide', 'work', 'git'], hidden: ['work'] }, ALL)).toEqual([
      'dashboard',
      'board',
      'ide',
      'git',
      'tools',
      'settings',
    ])
  })
  it('sposta e nasconde, mai le fisse', () => {
    const p = { order: ['work', 'git', 'ide'], hidden: [] }
    expect(moveSection(p, 'git', -1).order).toEqual(['git', 'work', 'ide'])
    expect(moveSection(p, 'work', -1)).toBe(p)
    expect(toggleHidden(p, 'git').hidden).toEqual(['git'])
    expect(toggleHidden(toggleHidden(p, 'git'), 'git').hidden).toEqual([])
    expect(toggleHidden(p, 'settings')).toBe(p)
  })
})
