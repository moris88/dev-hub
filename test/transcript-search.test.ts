import { describe, expect, it } from 'vitest'
import { splitMatches } from '../src/shared/transcript-search'

describe('ricerca nel testo del PDF', () => {
  it('evidenzia le corrispondenze senza distinguere maiuscole', () => {
    const result = splitMatches('Budget approvato. Il budget cresce.', 'BUDGET')
    expect(result.count).toBe(2)
    expect(result.parts.filter((p) => p.match).map((p) => p.text)).toEqual(['Budget', 'budget'])
    expect(result.parts.map((p) => p.text).join('')).toBe('Budget approvato. Il budget cresce.')
  })

  it('con ricerca vuota restituisce il testo intero senza evidenziare', () => {
    expect(splitMatches('testo', '  ')).toEqual({ parts: [{ text: 'testo', match: false }], count: 0 })
  })

  it('senza corrispondenze non evidenzia nulla', () => {
    expect(splitMatches('testo', 'altro').count).toBe(0)
  })
})
