import { describe, expect, it } from 'vitest'
import { classifyRef, refBadges } from '../src/shared/git-refs'

describe('etichette dei riferimenti', () => {
  it('riconosce HEAD, tag, remoti e rami locali con la barra', () => {
    expect(classifyRef('HEAD → feat/site-express')).toMatchObject({
      kind: 'head',
      label: 'HEAD → feat/site-express',
    })
    expect(classifyRef('HEAD -> main').kind).toBe('head')
    expect(classifyRef('HEAD').title).toMatch(/staccato/)
    expect(classifyRef('tag: v0.4.13')).toMatchObject({ kind: 'tag', label: 'v0.4.13' })
    expect(classifyRef('origin/feat/site-express').kind).toBe('remote')
    expect(classifyRef('feat/linux-support').kind).toBe('local')
    expect(classifyRef('fork/main', ['fork']).kind).toBe('remote')
  })

  it('mette HEAD prima, poi locali, tag e remoti, e conta le etichette in più', () => {
    const { shown, hidden } = refBadges(
      ['origin/main', 'tag: v1.0.0', 'main', 'HEAD → dev', 'origin/HEAD'],
      2,
    )
    expect(shown.map((r) => r.label)).toEqual(['HEAD → dev', 'main'])
    expect(hidden.map((r) => r.label)).toEqual(['v1.0.0', 'origin/main'])
    expect(refBadges([], 2).shown).toEqual([])
    expect(refBadges(['a', 'b'], 0).shown).toHaveLength(1)
  })
})
