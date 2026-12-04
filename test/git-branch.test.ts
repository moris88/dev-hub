import { normalizeGitRepo } from '@shared/git'
import {
  isProtectedBranch,
  normalizePullStrategy,
  parseBranches,
  parseStashList,
  validateBranchName,
} from '@shared/git-branch'
import { describe, expect, it } from 'vitest'

const row = (f: string[]) => `${f.join('\x1f')}\x1e\n`

describe('git-branch: parser dei rami', () => {
  const out =
    row([
      '*',
      'refs/heads/main',
      'main',
      'origin/main',
      '[ahead 2, behind 1]',
      'abc1234',
      'feat: uno',
      '2026-12-01T10:00:00+01:00',
    ]) +
    row([' ', 'refs/heads/feature/x', 'feature/x', '', '', 'def5678', 'wip', '2026-11-30T10:00:00+01:00']) +
    row([
      ' ',
      'refs/heads/vecchio',
      'vecchio',
      'origin/vecchio',
      '[gone]',
      '1112223',
      'old',
      '2026-10-01T10:00:00+01:00',
    ]) +
    row([
      ' ',
      'refs/remotes/origin/main',
      'origin/main',
      '',
      '',
      'abc1234',
      'feat: uno',
      '2026-12-01T10:00:00+01:00',
    ]) +
    row([
      ' ',
      'refs/remotes/origin/HEAD',
      'origin',
      '',
      '',
      'abc1234',
      'feat: uno',
      '2026-12-01T10:00:00+01:00',
    ]) +
    row([' ', 'refs/tags/v1', 'v1', '', '', 'abc1234', 'x', ''])

  it('legge corrente, upstream, avanti/indietro, gone e remoti', () => {
    const list = parseBranches(out, new Set(['feature/x']))
    expect(list.map((b) => b.name)).toEqual(['main', 'feature/x', 'vecchio', 'origin/main'])
    const main = list[0]
    expect(main).toMatchObject({
      current: true,
      upstream: 'origin/main',
      ahead: 2,
      behind: 1,
      gone: false,
      remote: false,
    })
    expect(list[1]).toMatchObject({ merged: true, ahead: 0, upstream: '' })
    expect(list[2]?.gone).toBe(true)
    expect(list[3]).toMatchObject({ remote: true, remoteName: 'origin' })
  })
  it('ignora input vuoto', () => {
    expect(parseBranches('')).toEqual([])
  })
})

describe('git-branch: nomi e rami protetti', () => {
  it('accetta nomi validi', () => {
    for (const n of ['feature/git-3', 'fix/bug_12', 'release-1.2', 'a'.repeat(50), 'città/è'])
      expect(validateBranchName(n), n).toBeNull()
  })
  it('rifiuta quelli non validi', () => {
    for (const n of [
      '',
      'a b',
      '-x',
      '/x',
      'x/',
      'a..b',
      'a//b',
      'x.',
      'a.lock',
      'a/.b',
      'a@{b',
      'a~b',
      'a^b',
      'a:b',
      'a?b',
      'a*b',
      'a[b',
      'a\\b',
      '@',
    ])
      expect(validateBranchName(n), n).not.toBeNull()
  })
  it('protegge main, master e il ramo predefinito', () => {
    expect(isProtectedBranch('main', '')).toBe(true)
    expect(isProtectedBranch('origin/master', '')).toBe(true)
    expect(isProtectedBranch('develop', 'develop')).toBe(true)
    expect(isProtectedBranch('origin/develop', 'develop')).toBe(true)
    expect(isProtectedBranch('feature/x', 'develop')).toBe(false)
  })
  it('la strategia di pull è ff-only salvo scelta valida', () => {
    expect(normalizePullStrategy(undefined)).toBe('ff-only')
    expect(normalizePullStrategy('rebase')).toBe('rebase')
    expect(normalizePullStrategy('boh')).toBe('ff-only')
    expect(normalizeGitRepo({ id: 'a', path: 'C:/x', pullStrategy: 'merge' }).pullStrategy).toBe('merge')
    expect(normalizeGitRepo({ id: 'a', path: 'C:/x' }).pullStrategy).toBe('ff-only')
  })
})

describe('git-branch: stash', () => {
  it('legge indice, ramo e messaggio (WIP e con -m)', () => {
    const out =
      row(['stash@{0}', 'On main: lavoro a metà', '2026-12-03T10:00:00+01:00']) +
      row(['stash@{1}', 'WIP on feature/x: abc1234 feat: qualcosa', '2026-12-02T10:00:00+01:00']) +
      row(['stash@{2}', 'strano senza ramo', '2026-12-01T10:00:00+01:00'])
    const list = parseStashList(out)
    expect(list).toEqual([
      {
        index: 0,
        ref: 'stash@{0}',
        message: 'lavoro a metà',
        branch: 'main',
        date: '2026-12-03T10:00:00+01:00',
      },
      {
        index: 1,
        ref: 'stash@{1}',
        message: 'feat: qualcosa',
        branch: 'feature/x',
        date: '2026-12-02T10:00:00+01:00',
      },
      {
        index: 2,
        ref: 'stash@{2}',
        message: 'strano senza ramo',
        branch: '',
        date: '2026-12-01T10:00:00+01:00',
      },
    ])
  })
})
