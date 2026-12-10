import { describe, expect, it } from 'vitest'
import { buildMatcher, findMatches, parseSearchOptions, replaceAll } from '../src/shared/ide-search'

const off = { matchCase: false, wholeWord: false, regex: false }

describe('ide-search', () => {
  it('senza opzioni trova anche con maiuscole diverse e prende il testo alla lettera', () => {
    const re = buildMatcher('a.b', off)
    expect(re).not.toBeNull()
    const m = findMatches('A.B\naxb\n  a.b', re as RegExp)
    expect(m.map((x) => [x.line, x.col])).toEqual([
      [1, 1],
      [3, 3],
    ])
    expect(m[1]?.preview).toBe('  a.b')
  })

  it('maiuscole e parola intera', () => {
    const re = buildMatcher('val', { ...off, matchCase: true, wholeWord: true }) as RegExp
    expect(findMatches('val Val value val', re).map((m) => m.col)).toEqual([1, 15])
  })

  it('espressioni regolari e gruppi nella sostituzione', () => {
    const opts = { ...off, regex: true }
    const re = buildMatcher('(\\w+)@(\\w+)', opts) as RegExp
    expect(replaceAll('a@b c@d', re, '$2@$1', opts)).toEqual({ text: 'b@a d@c', count: 2 })
    expect(() => buildMatcher('(', opts)).toThrow('non valida')
  })

  it('senza regex il $ della sostituzione resta letterale', () => {
    const re = buildMatcher('x', off) as RegExp
    expect(replaceAll('x X', re, '$1', off)).toEqual({ text: '$1 $1', count: 2 })
  })

  it('testo vuoto e opzioni non valide', () => {
    expect(buildMatcher('', off)).toBeNull()
    expect(parseSearchOptions({ matchCase: 'si' })).toEqual(off)
  })
})
