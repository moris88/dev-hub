import { describe, expect, it } from 'vitest'
import { MAX_PUSH_BLOCKED, normalizeBranchNames, normalizeGitRepo } from '../src/shared/git'

describe('rami con push bloccato', () => {
  it('toglie spazi, doppioni e valori non validi', () => {
    expect(normalizeBranchNames([' main ', 'main', '', 'feature/x', 'con spazi', 42, null])).toEqual([
      'main',
      'feature/x',
    ])
  })

  it('non accetta più di MAX_PUSH_BLOCKED rami', () => {
    const many = Array.from({ length: MAX_PUSH_BLOCKED + 20 }, (_, i) => `ramo-${i}`)
    expect(normalizeBranchNames(many)).toHaveLength(MAX_PUSH_BLOCKED)
  })

  it('le repo vecchie non hanno rami bloccati', () => {
    expect(normalizeGitRepo({ id: 'r', path: '/x' }).pushBlockedBranches).toEqual([])
    expect(normalizeBranchNames('main')).toEqual([])
  })
})
