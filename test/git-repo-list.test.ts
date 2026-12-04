import { filterRepos, MAX_TAGS, newGitRepo, normalizeGitRepo, normalizeTags, tagCounts } from '@shared/git'
import { describe, expect, it } from 'vitest'

const repo = (name: string, extra: Record<string, unknown> = {}) =>
  normalizeGitRepo({ ...newGitRepo(`C:/p/${name}`, new Date(0), name), ...extra })

describe('descrizione e tag delle repo', () => {
  it('normalizeTags toglie #, spazi e doppioni (maiuscole ignorate) e rispetta i limiti', () => {
    expect(normalizeTags([' #Cliente ', 'cliente', 'due  parole', '', 3, 'x'.repeat(50)])).toEqual([
      'Cliente',
      'due parole',
      'x'.repeat(30),
    ])
    expect(normalizeTags('a, b\nc,,A')).toEqual(['a', 'b', 'c'])
    expect(normalizeTags(Array.from({ length: 30 }, (_, i) => `t${i}`))).toHaveLength(MAX_TAGS)
    expect(normalizeTags(undefined)).toEqual([])
  })

  it('le repo salvate prima di questa funzione si leggono senza descrizione né tag', () => {
    const old = normalizeGitRepo({ id: 'a', name: 'vecchia', path: 'C:/x' })
    expect(old).toMatchObject({ description: '', tags: [] })
    expect(normalizeGitRepo({ description: 'y'.repeat(500) }).description).toHaveLength(300)
  })

  it('filterRepos cerca in nome, percorso, descrizione e tag; tutte le parole devono comparire', () => {
    const list = [
      repo('dev-hub', { description: 'App desktop personale', tags: ['personale'] }),
      repo('widget', { description: 'Per il cliente Rangers', tags: ['Cliente', 'zoho'] }),
    ]
    expect(filterRepos(list, '', null)).toHaveLength(2)
    expect(filterRepos(list, 'RANGERS cliente', null).map((r) => r.name)).toEqual(['widget'])
    expect(filterRepos(list, 'c:/p/dev', null).map((r) => r.name)).toEqual(['dev-hub'])
    expect(filterRepos(list, '', 'cliente').map((r) => r.name)).toEqual(['widget'])
    expect(filterRepos(list, 'desktop', 'zoho')).toEqual([])
  })

  it('tagCounts conta le repo per tag, in ordine alfabetico', () => {
    const list = [repo('a', { tags: ['zoho', 'Cliente'] }), repo('b', { tags: ['cliente'] })]
    expect(tagCounts(list)).toEqual([
      { tag: 'Cliente', count: 2 },
      { tag: 'zoho', count: 1 },
    ])
  })
})
