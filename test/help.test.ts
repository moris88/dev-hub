import { describe, expect, it } from 'vitest'
import { HELP_SECTION_IDS, HELP_SECTIONS, helpSectionById } from '../src/shared/help'

/** Voci della barra laterale (lib/nav.ts) più la Chat AI in fondo: la guida deve documentarle tutte. */
const NAV_IDS_FOR_HELP = [
  'dashboard',
  'board',
  'estimates',
  'work',
  'planner',
  'alarms',
  'meetings',
  'diagrams',
  'notes',
  'email',
  'docs',
  'git',
  'claude',
  'ide',
  'terminal',
  'browser',
  'planning',
  'backup',
  'tools',
  'help',
  'settings',
  'chat',
]

describe('shared/help (guida dell’app)', () => {
  it('ha una sezione per ogni id, senza doppioni e senza sezioni vuote', () => {
    const ids = HELP_SECTIONS.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect([...ids].sort()).toEqual([...HELP_SECTION_IDS].sort())
    for (const s of HELP_SECTIONS) {
      expect(s.title.trim()).not.toBe('')
      expect(s.summary.trim()).not.toBe('')
      expect(s.categories.length).toBeGreaterThan(0)
      for (const c of s.categories) {
        expect(c.title.trim()).not.toBe('')
        expect(c.items.length).toBeGreaterThan(0)
        for (const item of c.items) {
          expect(item.title.trim()).not.toBe('')
          expect(item.body.length).toBeGreaterThan(0)
          expect(item.body.every((p) => p.trim().length > 0)).toBe(true)
        }
      }
    }
  })
  it('copre tutte le voci della barra laterale', () => {
    for (const id of NAV_IDS_FOR_HELP) {
      if (id === 'settings' || id === 'help') continue
      expect(helpSectionById(id), id).toBeDefined()
    }
  })
  it('cerca per id e restituisce undefined se assente', () => {
    expect(helpSectionById('git')?.title).toBe('Git')
    expect(helpSectionById('nope')).toBeUndefined()
  })
})
