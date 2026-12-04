import { normalizeApiRequest } from '@shared/api'
import { newApiRequest, newEmail, newSnippet } from '@shared/factories'
import { normalizeSnippet } from '@shared/snippets'
import { cleanTags, collectTags, hasTag, matchesSearch, parseTags } from '@shared/tags'
import { describe, expect, it } from 'vitest'

describe('tag', () => {
  it('ripulisce # iniziali, vuoti e doppioni ignorando le maiuscole', () => {
    expect(parseTags(' #Cliente, cliente, , ##urgente ')).toEqual(['Cliente', 'urgente'])
    expect(cleanTags(['a', 3, null, 'A'])).toEqual(['a'])
    expect(cleanTags('a,b')).toEqual([])
  })

  it('raccoglie i tag in ordine alfabetico e li confronta senza maiuscole', () => {
    expect(collectTags([{ tags: ['zeta', 'Alfa'] }, { tags: ['alfa'] }])).toEqual(['Alfa', 'zeta'])
    expect(hasTag(['Alfa'], 'alfa')).toBe(true)
  })

  it('cerca in testi e tag; con # solo nei tag', () => {
    expect(matchesSearch('', ['x'], [])).toBe(true)
    expect(matchesSearch('zoho', ['Risposta'], ['Zoho'])).toBe(true)
    expect(matchesSearch('rispo', ['Risposta'], [])).toBe(true)
    expect(matchesSearch('#rispo', ['Risposta'], ['zoho'])).toBe(false)
    expect(matchesSearch('#zo', ['Risposta'], ['zoho'])).toBe(true)
  })

  it('i file senza tag diventano un elenco vuoto; i tag salvati restano', () => {
    expect(newEmail().tags).toEqual([])
    expect(normalizeSnippet({ id: 'a' }).tags).toEqual([])
    expect(normalizeSnippet({ ...newSnippet(), tags: ['js'] }).tags).toEqual(['js'])
    expect(normalizeApiRequest({ ...newApiRequest(), tags: ['#crm'] }).tags).toEqual(['crm'])
  })
})
