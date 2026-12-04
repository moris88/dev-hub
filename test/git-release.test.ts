import {
  buildNotesPrompt,
  buildVersionPrompt,
  bumpVersion,
  changelogEntry,
  detectPrefix,
  extractRefs,
  groupCommits,
  hasChangelogVersion,
  insertChangelog,
  latestVersionTag,
  notesToMarkdown,
  parseAiVersion,
  parseConventional,
  parseReleaseNotes,
  parseStepInput,
  parseVersion,
  type ReleaseCommit,
  setPackageVersion,
  suggestVersion,
  tagMessage,
  validateTagName,
} from '@shared/git-release'
import { describe, expect, it } from 'vitest'

const commit = (n: number, subject: string, body = ''): ReleaseCommit => ({
  hash: `${String(n).repeat(40)}`.slice(0, 40),
  shortHash: String(n).repeat(7),
  subject,
  body,
})

describe('versioni', () => {
  it('riconosce semver con e senza prefisso, anche pre-release', () => {
    expect(parseVersion('v1.2.3')).toMatchObject({
      prefix: 'v',
      version: { major: 1, minor: 2, patch: 3, pre: '' },
    })
    expect(parseVersion('2.0.0-rc.1')?.version.pre).toBe('rc.1')
    expect(parseVersion('release-1')).toBeNull()
    expect(parseVersion('v1.2')).toBeNull()
  })

  it('sceglie il tag più alto (la pre-release viene prima della finale) e il prefisso più usato', () => {
    expect(latestVersionTag(['v1.9.0', 'v1.10.0', 'v1.10.0-rc.1', 'nightly'])).toBe('v1.10.0')
    expect(latestVersionTag(['x'])).toBeNull()
    expect(detectPrefix(['1.0.0', '1.1.0', 'v0.9.0'])).toBe('')
    expect(detectPrefix([])).toBe('v')
  })

  it('bumpVersion azzera i livelli sotto e chiude le pre-release', () => {
    const v = (t: string) =>
      parseVersion(t)?.version as NonNullable<ReturnType<typeof parseVersion>>['version']
    expect(bumpVersion('v', v('v1.2.3'), 'major')).toBe('v2.0.0')
    expect(bumpVersion('v', v('v1.2.3'), 'minor')).toBe('v1.3.0')
    expect(bumpVersion('', v('1.2.3'), 'patch')).toBe('1.2.4')
    expect(bumpVersion('v', v('v1.3.0-rc.1'), 'patch')).toBe('v1.3.0')
  })

  it('validateTagName rifiuta nomi che git non accetta', () => {
    expect(validateTagName('v1.2.3')).toBeNull()
    for (const bad of ['', '-x', 'a b', 'a..b', 'a~1', 'x.lock', 'a@{1}', '.hidden', 'a//b', 'a:b'])
      expect(validateTagName(bad), bad).not.toBeNull()
  })
})

describe('suggerimento della versione', () => {
  it('feat → minor, fix → patch, breaking → major (in 0.x solo minor)', () => {
    expect(suggestVersion([commit(1, 'feat: a'), commit(2, 'fix: b')], 'v1.2.3', 'v')).toMatchObject({
      version: 'v1.3.0',
      bump: 'minor',
      conventional: true,
    })
    expect(suggestVersion([commit(1, 'fix: b'), commit(2, 'chore: c')], 'v1.2.3', 'v')).toMatchObject({
      version: 'v1.2.4',
      bump: 'patch',
    })
    expect(suggestVersion([commit(1, 'feat!: a')], 'v1.2.3', 'v')).toMatchObject({
      version: 'v2.0.0',
      bump: 'major',
    })
    expect(suggestVersion([commit(1, 'fix: a', 'BREAKING CHANGE: cambia')], 'v1.2.3', 'v').bump).toBe('major')
    expect(suggestVersion([commit(1, 'feat!: a')], 'v0.4.1', 'v')).toMatchObject({
      version: 'v0.5.0',
      bump: 'minor',
    })
  })

  it('senza Conventional Commits o senza tag non si spaccia per certo', () => {
    const none = suggestVersion([commit(1, 'sistemato il form'), commit(2, 'altro')], 'v1.0.0', 'v')
    expect(none).toMatchObject({ bump: null, conventional: false })
    expect(none.reason).toMatch(/scegli tu/)
    expect(suggestVersion([commit(1, 'feat: a')], null, 'v')).toMatchObject({ version: 'v0.1.0', bump: null })
    expect(suggestVersion([], 'v1.0.0', 'v').reason).toMatch(/Nessun commit/)
  })
})

describe('commit e riferimenti', () => {
  it('parseConventional legge tipo, ambito, ! e BREAKING CHANGE', () => {
    expect(parseConventional('feat(ui)!: nuovo layout')).toEqual({
      type: 'feat',
      scope: 'ui',
      breaking: true,
      description: 'nuovo layout',
    })
    expect(parseConventional('Sistemato tutto')).toMatchObject({ type: null, breaking: false })
    expect(parseConventional('fix: x', 'BREAKING-CHANGE: y').breaking).toBe(true)
  })

  it('extractRefs trova #123 ma non gli ancoraggi dentro le parole', () => {
    expect(extractRefs('fix: login (#12) e #7, vedi issue#9 e a#3 #12')).toEqual([12, 7])
  })

  it('groupCommits ordina le sezioni e mette gli incompatibili in testa', () => {
    const g = groupCommits([
      commit(1, 'chore: x'),
      commit(2, 'fix: y'),
      commit(3, 'feat: z'),
      commit(4, 'feat!: w'),
      commit(5, 'perf: q'),
    ])
    expect(g.map((s) => s.key)).toEqual(['breaking', 'feature', 'fix', 'perf', 'other'])
    expect(g[0]?.commits.map((c) => c.subject)).toEqual(['feat!: w'])
  })
})

describe('note di rilascio', () => {
  const commits = [commit(1, 'feat: a'), commit(2, 'fix: b')]
  it('scarta le voci con commit sconosciuti o ambigui e segnala gli scarti', () => {
    const notes = parseReleaseNotes(
      {
        title: 'Titolo',
        summary: 'Riepilogo.\n\nCo-Authored-By: Claude <noreply@anthropic.com>',
        sections: [
          {
            key: 'feature',
            items: [
              { text: 'Nuovo form', commits: ['1111111111', 'ffffffffff'], pr: 12 },
              { text: 'Inventata', commits: ['9999999999'] },
              { text: '', commits: ['1111111'] },
            ],
          },
          { key: 'boh', items: [{ text: 'Correzione', commits: ['2222222'] }] },
        ],
        breaking: ['Aggiorna la configurazione'],
      },
      commits,
    )
    expect(notes.sections.map((s) => [s.key, s.items.length])).toEqual([
      ['feature', 1],
      ['other', 1],
    ])
    expect(notes.sections[0]?.items[0]).toMatchObject({ commits: [commits[0]?.hash], pr: 12 })
    expect(notes.summary).toBe('Riepilogo.')
    expect(notes.warnings.join()).toMatch(/2 voci scartate/)
    expect(parseReleaseNotes(null, commits)).toMatchObject({ sections: [], title: '' })
  })

  it('genera Markdown, voce di changelog e messaggio del tag', () => {
    const notes = parseReleaseNotes(
      {
        title: 'Più veloce',
        summary: 'Tante novità.',
        sections: [
          { key: 'fix', items: [{ text: 'Il login non si blocca più', commits: ['2222222'], pr: 5 }] },
        ],
        breaking: [],
      },
      commits,
    )
    expect(notesToMarkdown(notes)).toContain('## Correzioni\n\n- Il login non si blocca più (#5, 2222222)')
    const entry = changelogEntry('v1.3.0', '2026-12-04', notes)
    expect(entry.startsWith('## [1.3.0] - 2026-12-04')).toBe(true)
    expect(entry).toContain('### Correzioni')
    expect(tagMessage('v1.3.0', notes)).toBe('v1.3.0 — Più veloce\n\nTante novità.')
    expect(tagMessage('v1.3.0', { title: '', summary: '' })).toBe('v1.3.0')
  })

  it('il prompt elenca i commit con identificatore e il diff solo dove serve', () => {
    const p = buildNotesPrompt({
      language: 'it',
      version: 'v1.3.0',
      previous: 'v1.2.0',
      commits: [
        { id: 'aaaaaaaaaa', subject: 'sistemato', body: '', diff: '+x' },
        { id: 'bbbbbbbbbb', subject: 'feat: b', body: 'corpo', diff: '' },
      ],
    })
    expect(p).toContain('### aaaaaaaaaa — sistemato')
    expect(p).toContain('```diff\n+x\n```')
    expect(p.match(/```diff/g)).toHaveLength(1)
    expect(p).toContain('in italiano')
  })
})

describe('CHANGELOG e package.json', () => {
  const entry = '## [1.3.0] - 2026-12-04\n\n### Correzioni\n\n- x\n'
  it('crea il file se manca, altrimenti mette la voce sopra la più recente', () => {
    expect(insertChangelog(null, entry)).toMatch(/^# Changelog[\s\S]*## \[1\.3\.0\]/)
    const old = '# Changelog\n\nIntro.\n\n## [Unreleased]\n\n- in corso\n\n## [1.2.0] - 2026-11-01\n\n- y\n'
    const out = insertChangelog(old, entry)
    expect(out.indexOf('## [Unreleased]')).toBeLessThan(out.indexOf('## [1.3.0]'))
    expect(out.indexOf('## [1.3.0]')).toBeLessThan(out.indexOf('## [1.2.0]'))
    expect(out).toContain('- in corso')
    expect(insertChangelog('# Changelog\n', entry)).toContain('## [1.3.0]')
  })

  it('riconosce una versione già presente, con o senza v', () => {
    const f = '# Changelog\n\n## [1.3.0] - x\n'
    expect(hasChangelogVersion(f, 'v1.3.0')).toBe(true)
    expect(hasChangelogVersion(f, '1.3.1')).toBe(false)
    expect(hasChangelogVersion(null, '1.3.0')).toBe(false)
  })

  it('setPackageVersion cambia solo il campo version', () => {
    const json = '{\n  "name": "x",\n  "version": "1.2.0",\n  "scripts": {}\n}\n'
    expect(setPackageVersion(json, 'v1.3.0')).toBe(
      '{\n  "name": "x",\n  "version": "1.3.0",\n  "scripts": {}\n}\n',
    )
    expect(setPackageVersion('{}', 'v1.3.0')).toBeNull()
  })

  it('parseStepInput valida passo e versione', () => {
    expect(
      parseStepInput({ step: 'tag', version: 'v1.0.0', message: 'm', updatePackageJson: true }),
    ).toMatchObject({ step: 'tag', updatePackageJson: true })
    expect(() => parseStepInput({ step: 'boh', version: 'v1' })).toThrow(/Passo non valido/)
    expect(() => parseStepInput({ step: 'tag', version: '--evil x' })).toThrow()
    expect(() => parseStepInput(null)).toThrow()
  })
})

describe('versione proposta dall’AI', () => {
  it('accetta una versione successiva e riallinea il prefisso', () => {
    expect(
      parseAiVersion({ version: '1.4.0', reason: 'Nuova funzione', message: 'x\ny' }, 'v1.3.2', 'v'),
    ).toEqual({
      version: 'v1.4.0',
      reason: 'Nuova funzione',
      message: 'x',
    })
  })
  it('rifiuta versioni non valide o non successive', () => {
    expect(parseAiVersion({ version: 'v1.3.2' }, 'v1.3.2', 'v')).toBeNull()
    expect(parseAiVersion({ version: 'v1.0.0' }, 'v1.3.2', 'v')).toBeNull()
    expect(parseAiVersion({ version: 'boh' }, null, 'v')).toBeNull()
    expect(parseAiVersion(null, null, 'v')).toBeNull()
  })
  it('senza messaggio usa la versione; il prompt contiene solo i commit', () => {
    expect(parseAiVersion({ version: 'v0.1.0' }, null, 'v')?.message).toBe('v0.1.0')
    const p = buildVersionPrompt({
      language: 'it',
      last: 'v1.0.0',
      prefix: 'v',
      commits: [{ subject: 'feat: form', body: '' }],
    })
    expect(p).toContain('feat: form')
    expect(p).toContain('v1.0.0')
  })
})
