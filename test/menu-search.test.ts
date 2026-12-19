import { describe, expect, it } from 'vitest'
import { matchesSearch, normalizeSearch } from '../src/shared/menu-search'

describe('ricerca nei menu', () => {
  it('ignora maiuscole e accenti', () => {
    expect(normalizeSearch('  Intelligenza Artificiale ')).toBe('intelligenza artificiale')
    expect(matchesSearch('Impostazioni', 'IMPOST')).toBe(true)
    expect(matchesSearch('Pianificazione', 'pianifica')).toBe(true)
    expect(matchesSearch('Città', 'citta')).toBe(true)
  })

  it('una ricerca vuota mostra tutte le voci', () => {
    expect(matchesSearch('Git', '')).toBe(true)
    expect(matchesSearch('Git', '   ')).toBe(true)
  })

  it('una ricerca senza corrispondenze esclude la voce', () => {
    expect(matchesSearch('Git', 'email')).toBe(false)
  })
})
