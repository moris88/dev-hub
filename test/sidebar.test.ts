import { describe, expect, it } from 'vitest'
import {
  cleanSectionName,
  moveSection,
  normalizeSidebar,
  parseSidebarPrefs,
  renameSection,
  SIDEBAR_NAME_MAX,
  sectionLabel,
  sidebarOrder,
  toggleHidden,
} from '../src/shared/sidebar'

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

describe('shared/sidebar: nomi delle sezioni', () => {
  it('pulisce il nome: spazi compressi e lunghezza massima', () => {
    expect(cleanSectionName('  Il   mio  progetto ')).toBe('Il mio progetto')
    expect(cleanSectionName('   ')).toBe('')
    expect(cleanSectionName('x'.repeat(SIDEBAR_NAME_MAX + 10))).toHaveLength(SIDEBAR_NAME_MAX)
    expect(cleanSectionName(42)).toBe('')
  })
  it('rinomina e ripristina; un nome vuoto toglie la personalizzazione', () => {
    const p = renameSection({ order: ['work'], hidden: [] }, 'work', 'Lavoro')
    expect(p.labels).toEqual({ work: 'Lavoro' })
    expect(sectionLabel(p, 'work', 'Progetti e task')).toBe('Lavoro')
    expect(sectionLabel(p, 'git', 'Git')).toBe('Git')
    const reset = renameSection(p, 'work', '   ')
    expect(reset.labels).toBeUndefined()
    expect(sectionLabel(reset, 'work', 'Progetti e task')).toBe('Progetti e task')
  })
  it('tiene i nomi validi nelle preferenze lette e scarta quelli delle sezioni sconosciute', () => {
    const raw = parseSidebarPrefs({
      order: [],
      hidden: [],
      labels: { work: '  Lavoro  ', x: '' },
    })
    expect(raw.labels).toEqual({ work: 'Lavoro' })
    const p = normalizeSidebar({ labels: { work: 'Lavoro', ghost: 'Fantasma' } }, ALL)
    expect(p.labels).toEqual({ work: 'Lavoro' })
    expect(normalizeSidebar(null, ALL)).not.toHaveProperty('labels')
  })
})
