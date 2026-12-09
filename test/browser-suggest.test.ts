import { suggestScore, suggestUrls } from '@shared/browser-suggest'
import { describe, expect, it } from 'vitest'

describe('suggestScore', () => {
  it('premia l’inizio del dominio', () => {
    expect(suggestScore('git', 'https://www.github.com/', '')).toBe(4)
    expect(suggestScore('react', 'https://www.npmjs.com/package/react-dom', '')).toBe(3)
    expect(suggestScore('ithu', 'https://github.com', '')).toBe(2)
    expect(suggestScore('documentazione', 'https://a.dev', 'La Documentazione')).toBe(1)
    expect(suggestScore('zzz', 'https://a.dev', 'x')).toBe(0)
    expect(suggestScore('  ', 'https://a.dev', 'x')).toBe(0)
  })
})

describe('suggestUrls', () => {
  const history = [
    { url: 'https://gitlab.com/a', title: 'GitLab' },
    { url: 'https://github.com/', title: 'GitHub' },
    { url: 'https://docs.github.com', title: 'Docs' },
  ]
  it('ordina per punteggio, preferiti prima a parità, senza doppioni', () => {
    const r = suggestUrls('git', [{ url: 'https://www.github.com', name: 'GH' }], history)
    expect(r.map((s) => s.url)).toEqual([
      'https://www.github.com',
      'https://gitlab.com/a',
      'https://docs.github.com',
    ])
    expect(r[0].source).toBe('bookmark')
  })
  it('rispetta il massimo', () => {
    expect(suggestUrls('git', [], history, 1)).toHaveLength(1)
    expect(suggestUrls('', [], history)).toEqual([])
  })
})
