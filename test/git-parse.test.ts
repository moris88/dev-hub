import { describe, expect, it } from 'vitest'
import { baseName, newGitRepo, normalizeGitRepo, pathKey } from '../src/shared/git'
import {
  explainGitError,
  isSupportedGit,
  LOG_FORMAT,
  mergeFiles,
  parseGitVersion,
  parseLog,
  parseNameStatus,
  parseNumstat,
  parseStatus,
} from '../src/shared/git-parse'

const HASH_A = 'a'.repeat(40)
const HASH_B = 'b'.repeat(40)

describe('git: repo salvate', () => {
  it('normalizza i file incompleti', () => {
    const repo = normalizeGitRepo({ id: 'x', path: 'E:\\Progetti\\dev-hub' })
    expect(repo.name).toBe('dev-hub')
    expect(repo.aiBlocked).toBe(false)
    expect(repo.lastOpenedAt).toBeNull()
  })

  it('crea una repo nuova con id e nome', () => {
    const repo = newGitRepo('/home/me/app', new Date('2026-12-03T10:00:00Z'), 'App')
    expect(repo.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(repo.name).toBe('App')
    expect(repo.createdAt).toBe('2026-12-03T10:00:00.000Z')
  })

  it('riconosce lo stesso percorso scritto in modi diversi', () => {
    expect(pathKey('E:\\Progetti\\Dev-Hub\\')).toBe(pathKey('e:/progetti/dev-hub'))
    expect(baseName('C:\\a\\b\\')).toBe('b')
  })
})

describe('git: status porcelain v2', () => {
  const out = [
    '# branch.oid 0123456789abcdef0123456789abcdef01234567',
    '# branch.head feature/x',
    '# branch.upstream origin/feature/x',
    '# branch.ab +2 -1',
    '1 .M N... 100644 100644 100644 aaaa bbbb src/a b.ts',
    '1 A. N... 000000 100644 100644 0000 cccc nuovo.ts',
    '1 MM N... 100644 100644 100644 dddd eeee doppio.ts',
    '2 R. N... 100644 100644 100644 ffff gggg R100 nome nuovo.ts',
    'nome vecchio.ts',
    'u UU N... 100644 100644 100644 100644 h1 h2 h3 conflitto.ts',
    '? non tracciato.txt',
    '',
  ].join('\0')

  it('legge ramo, upstream e avanti/indietro', () => {
    const s = parseStatus(out)
    expect(s.branch).toBe('feature/x')
    expect(s.head).toBe('0123456')
    expect(s.upstream).toBe('origin/feature/x')
    expect([s.ahead, s.behind]).toEqual([2, 1])
  })

  it('legge i file con spazi, stati misti, rinominati e conflitti', () => {
    const { files } = parseStatus(out)
    expect(files.map((f) => f.path)).toEqual([
      'src/a b.ts',
      'nuovo.ts',
      'doppio.ts',
      'nome nuovo.ts',
      'conflitto.ts',
      'non tracciato.txt',
    ])
    expect(files[0]).toMatchObject({ index: null, worktree: 'modified' })
    expect(files[1]).toMatchObject({ index: 'added', worktree: null })
    expect(files[2]).toMatchObject({ index: 'modified', worktree: 'modified' })
    expect(files[3]).toMatchObject({ index: 'renamed', origPath: 'nome vecchio.ts' })
    expect(files[4]?.conflict).toBe(true)
    expect(files[5]).toMatchObject({ worktree: 'untracked' })
  })

  it('gestisce HEAD staccato e repo senza commit', () => {
    const s = parseStatus(['# branch.oid (initial)', '# branch.head (detached)', ''].join('\0'))
    expect(s.branch).toBeNull()
    expect(s.head).toBeNull()
    expect(s.upstream).toBeNull()
  })
})

describe('git: log e dettaglio', () => {
  it('legge i commit con decorazioni e genitori', () => {
    const rec = (hash: string, parents: string, refs: string, subject: string) =>
      ['\n' + hash, parents, 'Maurizio', 'm@x.it', '2026-12-03T10:00:00+01:00', refs, subject].join('\x1f') +
      '\x1e'
    const commits = parseLog(
      rec(HASH_A, HASH_B, 'HEAD -> main, origin/main, tag: v1', 'feat: uno') +
        rec(HASH_B, '', '', 'chore: due'),
    )
    expect(commits).toHaveLength(2)
    expect(commits[0]).toMatchObject({ shortHash: 'aaaaaaa', parents: [HASH_B], subject: 'feat: uno' })
    expect(commits[0]?.refs).toEqual(['HEAD → main', 'origin/main', 'tag: v1'])
    expect(commits[1]?.parents).toEqual([])
    expect(LOG_FORMAT.endsWith('%x1e')).toBe(true)
  })

  it('ignora i record non validi', () => {
    expect(parseLog('rumore\x1e')).toEqual([])
  })

  it('unisce name-status e numstat, anche per i rinominati e i binari', () => {
    const names = parseNameStatus(['M', 'a.ts', 'R100', 'old.ts', 'new.ts', 'A', 'img.png', ''].join('\0'))
    const stats = parseNumstat(['3\t1\ta.ts', '0\t0\t', 'old.ts', 'new.ts', '-\t-\timg.png', ''].join('\0'))
    const files = mergeFiles(names, stats)
    expect(files).toEqual([
      { path: 'a.ts', status: 'M', additions: 3, deletions: 1 },
      { path: 'new.ts', origPath: 'old.ts', status: 'R', additions: 0, deletions: 0 },
      { path: 'img.png', status: 'A', additions: null, deletions: null },
    ])
  })
})

describe('git: versione ed errori', () => {
  it('legge la versione e la confronta con il minimo', () => {
    expect(parseGitVersion('git version 2.43.0.windows.1')?.parts).toEqual([2, 43, 0])
    expect(parseGitVersion('boh')).toBeNull()
    expect(isSupportedGit([2, 30, 0])).toBe(true)
    expect(isSupportedGit([2, 29, 9])).toBe(false)
    expect(isSupportedGit([3, 0, 0])).toBe(true)
  })

  it('traduce gli errori più comuni', () => {
    expect(explainGitError('fatal: not a git repository (or any of the parent directories): .git')).toMatch(
      /non è una repo/,
    )
    expect(explainGitError('fatal: detected dubious ownership in repository at x')).toMatch(/safe.directory/)
    expect(explainGitError('fatal: Unable to create .git/index.lock: File exists.')).toMatch(/index\.lock/)
    expect(explainGitError('spawn git ENOENT')).toMatch(/non è installato/)
    expect(explainGitError('fatal: qualcosa di strano\naltra riga')).toBe('qualcosa di strano')
  })
})
