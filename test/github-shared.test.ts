import { describe, expect, it } from 'vitest'
import {
  buildIssuePrompt,
  buildPrPrompt,
  isGithubPageUrl,
  mapIssue,
  mapPull,
  mapRelease,
  parseGithubRemote,
  parseIssueDraft,
  parseIssueFilter,
  parseIssueInput,
  parseNotesRequest,
  parsePrDraft,
  parsePullInput,
  parseReleaseInput,
  parseReleaseUpdate,
  validateTokenShape,
} from '../src/shared/github'

describe('parseGithubRemote', () => {
  it.each([
    ['https://github.com/moris88/dev-hub.git', 'moris88', 'dev-hub'],
    ['https://github.com/moris88/dev-hub', 'moris88', 'dev-hub'],
    ['https://github.com/moris88/dev-hub/', 'moris88', 'dev-hub'],
    ['https://user:tok@github.com/o/r.git', 'o', 'r'],
    ['git@github.com:moris88/dev-hub.git', 'moris88', 'dev-hub'],
    ['ssh://git@github.com/o/r.name.git', 'o', 'r.name'],
    ['ssh://git@github.com:22/o/r.git', 'o', 'r'],
    ['https://www.github.com/o/r', 'o', 'r'],
  ])('%s', (url, owner, repo) => expect(parseGithubRemote(url)).toEqual({ owner, repo }))

  it.each([
    'https://gitlab.com/o/r.git',
    'git@bitbucket.org:o/r.git',
    'https://github.com/solo-owner',
    'https://github.com/o/r/tree/main',
    'https://evil.com/github.com/o/r',
    'file:///tmp/repo',
    'C:\\repo',
    '',
  ])('rifiuta %s', (url) => expect(parseGithubRemote(url)).toBeNull())
})

describe('isGithubPageUrl', () => {
  it('accetta solo https su github.com senza credenziali', () => {
    expect(isGithubPageUrl('https://github.com/o/r/pull/3')).toBe(true)
    expect(isGithubPageUrl('http://github.com/o/r')).toBe(false)
    expect(isGithubPageUrl('https://github.com.evil.com/x')).toBe(false)
    expect(isGithubPageUrl('https://u:p@github.com/x')).toBe(false)
    expect(isGithubPageUrl('javascript:alert(1)')).toBe(false)
    expect(isGithubPageUrl(42)).toBe(false)
  })
})

describe('token e input', () => {
  it('controlla la forma del token', () => {
    expect(validateTokenShape('github_pat_11ABCDEFG0abcdefghijklmnop')).toBeNull()
    expect(validateTokenShape('ghp_abcdefghijklmnopqrstuvwxyz0123456789')).toBeNull()
    expect(validateTokenShape('')).toMatch(/Incolla/)
    expect(validateTokenShape('ghp_ con spazi dentro e lungo abbastanza')).toMatch(/spazi/)
    expect(validateTokenShape('corto')).toMatch(/Non sembra/)
    expect(validateTokenShape(5)).toMatch(/Incolla/)
  })

  it('parsePullInput valida titolo e base, ripulisce le liste', () => {
    const ok = parsePullInput({
      title: ' Aggiunge X ',
      base: 'main',
      body: 'b',
      draft: true,
      labels: ['bug', 'bug', ' '],
      reviewers: ['ann'],
    })
    expect(ok).toMatchObject({
      title: 'Aggiunge X',
      base: 'main',
      draft: true,
      labels: ['bug'],
      reviewers: ['ann'],
    })
    expect(() => parsePullInput({ title: '', base: 'main' })).toThrow(/titolo/)
    expect(() => parsePullInput({ title: 'a', base: '--evil' })).toThrow(/base/)
    expect(() => parsePullInput({ title: 'a', base: 'a..b' })).toThrow(/base/)
    expect(() => parsePullInput({ title: 'x'.repeat(300), base: 'main' })).toThrow(/lungo/)
    expect(parsePullInput({ title: 'a', base: 'release/1.2' }).base).toBe('release/1.2')
  })

  it('parseIssueInput e parseIssueFilter', () => {
    expect(parseIssueInput({ title: 'T', milestone: 3, assignees: ['a'] })).toMatchObject({
      title: 'T',
      milestone: 3,
      assignees: ['a'],
    })
    expect(parseIssueInput({ title: 'T', milestone: -1 }).milestone).toBeNull()
    expect(() => parseIssueInput({ title: ' ' })).toThrow(/titolo/)
    expect(parseIssueFilter({ state: 'boh', page: 0 })).toMatchObject({ state: 'open', page: 1 })
    expect(parseIssueFilter({ state: 'all', page: 3, text: ' x ' })).toMatchObject({
      state: 'all',
      page: 3,
      text: 'x',
    })
  })
})

describe('mapper', () => {
  it('mappa una PR e distingue la unita (merged)', () => {
    const p = mapPull({
      number: 7,
      title: 'T',
      state: 'closed',
      merged_at: '2026-01-01',
      draft: false,
      user: { login: 'ann' },
      head: { ref: 'f' },
      base: { ref: 'main' },
      html_url: 'https://github.com/o/r/pull/7',
    })
    expect(p).toMatchObject({ number: 7, state: 'merged', author: 'ann', head: 'f', base: 'main' })
  })
  it('regge risposte incomplete', () => {
    expect(mapPull(null)).toMatchObject({ number: 0, state: 'open', author: 'sconosciuto' })
    const i = mapIssue({
      number: 2,
      title: 'I',
      state: 'closed',
      state_reason: 'not_planned',
      labels: [{ name: 'bug', color: 'ff0000' }, { name: 'x', color: 'zz' }, {}],
      assignees: [{ login: 'b' }],
      milestone: { title: 'v1' },
      comments: 3,
    })
    expect(i).toMatchObject({
      state: 'closed',
      stateReason: 'not_planned',
      assignees: ['b'],
      milestone: 'v1',
      comments: 3,
    })
    expect(i.labels).toEqual([
      { name: 'bug', color: 'ff0000' },
      { name: 'x', color: '888888' },
    ])
  })
})

describe('prompt e bozze', () => {
  it('il prompt della PR contiene commit, modello e regole sui test', () => {
    const p = buildPrPrompt({
      language: 'it',
      base: 'main',
      head: 'feature/x',
      commits: [{ shortHash: 'abc1234', subject: 'feat: x', body: 'dettaglio' }],
      files: [{ path: 'src/a.ts', additions: 3, deletions: 1, truncated: false }],
      omitted: ['pnpm-lock.yaml'],
      diff: '+x',
      template: '## Cosa\n## Test',
      instructions: 'Cita il ticket',
    })
    expect(p).toContain('«feature/x» verso «main»')
    expect(p).toContain('abc1234 feat: x')
    expect(p).toContain('## Cosa')
    expect(p).toContain('Cita il ticket')
    expect(p).toContain('non che è stato testato')
    expect(p).toContain('pnpm-lock.yaml')
  })
  it('parsePrDraft toglie Co-Authored-By e normalizza il titolo', () => {
    const d = parsePrDraft({
      title: '  feat:   x\n',
      body: 'Testo\n\nCo-Authored-By: Qualcuno <a@b.it>',
      notes: ' n ',
    })
    expect(d).toEqual({ title: 'feat: x', body: 'Testo', notes: 'n' })
  })
  it('parseIssueDraft tiene solo etichette esistenti (max 3)', () => {
    const d = parseIssueDraft(
      { title: ' Bug  ', body: 'b', labels: ['BUG', 'inventata', 'ui', 'a11y', 'altra'] },
      ['bug', 'ui', 'a11y', 'altra'],
    )
    expect(d.labels).toEqual(['bug', 'ui', 'a11y'])
    expect(d.title).toBe('Bug')
    expect(buildIssuePrompt({ language: 'it', text: 'Il pulsante non risponde', labels: [] })).toContain(
      'non ha etichette',
    )
  })
})

describe('release GitHub', () => {
  it('mapRelease normalizza i campi', () => {
    expect(
      mapRelease({ id: 3, tag_name: 'v1', name: null, draft: true, author: { login: 'm' }, html_url: 'u' }),
    ).toMatchObject({
      id: 3,
      tag: 'v1',
      name: '',
      draft: true,
      prerelease: false,
      author: 'm',
      publishedAt: null,
    })
  })

  it('parseReleaseInput: titolo di ripiego sul tag e tag non validi rifiutati', () => {
    expect(parseReleaseInput({ tag: ' v1.2.0 ', draft: true })).toMatchObject({
      tag: 'v1.2.0',
      name: 'v1.2.0',
      draft: true,
      prerelease: false,
    })
    expect(() => parseReleaseInput({ tag: '' })).toThrow()
    expect(() => parseReleaseInput({ tag: 'a b' })).toThrow()
    expect(() => parseReleaseInput({ tag: 'a..b' })).toThrow()
    expect(() => parseReleaseInput({ tag: '-x' })).toThrow()
  })

  it('parseReleaseUpdate e parseNotesRequest validano id e tag', () => {
    expect(() => parseReleaseUpdate({ id: 0, name: 'x' })).toThrow()
    expect(() => parseReleaseUpdate({ id: 1, name: ' ' })).toThrow()
    expect(parseReleaseUpdate({ id: 1, name: 'x' }).id).toBe(1)
    expect(() => parseNotesRequest({ tag: 'v1', previousTag: 'v1' })).toThrow()
    expect(parseNotesRequest({ tag: 'v2', previousTag: 'v1' })).toMatchObject({
      tag: 'v2',
      previousTag: 'v1',
    })
  })
})
