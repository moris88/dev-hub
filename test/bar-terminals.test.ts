import { describe, expect, it } from 'vitest'
import { MAX_BAR_TERMINALS, normalizeBarTerminals } from '../src/shared/bar-terminals'

describe('normalizeBarTerminals', () => {
  it('tiene le voci valide e scarta il resto', () => {
    const list = normalizeBarTerminals([
      { key: 1, title: 'Claude', detail: 'E:/progetto', view: 'claude' },
      { key: 2, title: 'Build', detail: 'npm run build', view: 'tools', tool: 'terminal' },
      { key: 'x', title: 'Senza chiave', view: 'git' },
      { key: 3, title: 'Senza sezione', view: '' },
      null,
      'testo',
    ])
    expect(list.map((t) => t.key)).toEqual([1, 2])
    expect(list[1]).toEqual({
      key: 2,
      title: 'Build',
      detail: 'npm run build',
      view: 'tools',
      tool: 'terminal',
      repoId: null,
    })
  })

  it('non accetta due voci con la stessa chiave', () => {
    expect(
      normalizeBarTerminals([
        { key: 7, title: 'A', view: 'ide' },
        { key: 7, title: 'B', view: 'ide' },
      ]),
    ).toHaveLength(1)
  })

  it('senza titolo usa un nome generico, e tronca i testi lunghi', () => {
    const [t] = normalizeBarTerminals([{ key: 1, view: 'terminal', detail: 'x'.repeat(500) }])
    expect(t?.title).toBe('Terminale')
    expect(t?.detail).toHaveLength(200)
  })

  it('rispetta il limite massimo e un valore non lista dà un elenco vuoto', () => {
    const many = Array.from({ length: MAX_BAR_TERMINALS + 5 }, (_, i) => ({ key: i, view: 'ide' }))
    expect(normalizeBarTerminals(many)).toHaveLength(MAX_BAR_TERMINALS)
    expect(normalizeBarTerminals('non una lista')).toEqual([])
  })
})
