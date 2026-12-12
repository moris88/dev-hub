import { describe, expect, it } from 'vitest'
import { GIT_SECTIONS, isGitSection, searchSections } from '../src/shared/git-sections'

const ids = (q: string) => searchSections(q).flatMap((g) => g.sections.map((s) => s.id))

describe('sezioni della repo', () => {
  it('ha 15 sezioni con id unici', () => {
    expect(GIT_SECTIONS).toHaveLength(15)
    expect(new Set(GIT_SECTIONS.map((s) => s.id)).size).toBe(15)
    expect(isGitSection('history')).toBe(true)
    expect(isGitSection('nope')).toBe(false)
  })

  it('cerca per nome, descrizione e parole chiave, senza accenti', () => {
    expect(ids('')).toHaveLength(15)
    expect(ids('vulnerabilita')).toEqual(['audit'])
    expect(ids('squash')).toEqual(['rebase'])
    expect(ids('github pr')).toEqual(['pulls'])
    expect(ids('COMMIT')).toContain('changes')
    expect(ids('xyz')).toEqual([])
    expect(searchSections('npm').map((g) => g.title)).toEqual(['Progetto'])
  })
})
