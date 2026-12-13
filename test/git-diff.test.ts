import { COMMIT_TYPES } from '@shared/git-commit'
import {
  buildCommitPrompt,
  composeMessage,
  inferCommitStyle,
  parseSplit,
  stripSignatures,
} from '@shared/git-commit-prompt'
import {
  defaultExcludeReason,
  excludeReason,
  matchesGlob,
  prepareDiff,
  scanSecrets,
  splitDiff,
} from '@shared/git-diff'
import { describe, expect, it } from 'vitest'

const file = (path: string, added: string[], removed: string[] = []) =>
  `diff --git a/${path} b/${path}\nindex 1..2 100644\n--- a/${path}\n+++ b/${path}\n@@ -1,${removed.length || 1} +1,${added.length} @@\n${removed
    .map((l) => `-${l}`)
    .join('\n')}${removed.length ? '\n' : ''}${added.map((l) => `+${l}`).join('\n')}\n`

describe('git-diff: divisione ed esclusioni', () => {
  it('divide il diff per file e conta le righe', () => {
    const patch = file('src/a.ts', ['uno', 'due'], ['vecchio']) + file('doc/b md.md', ['x'])
    const files = splitDiff(patch)
    expect(files.map((f) => f.path)).toEqual(['src/a.ts', 'doc/b md.md'])
    expect(files[0]).toMatchObject({
      additions: 2,
      deletions: 1,
      binary: false,
    })
  })

  it('riconosce file eliminati, rinominati e binari', () => {
    const del =
      'diff --git a/x.ts b/x.ts\ndeleted file mode 100644\n--- a/x.ts\n+++ /dev/null\n@@ -1 +0,0 @@\n-a\n'
    const ren = 'diff --git a/v.ts b/n.ts\nsimilarity index 90%\nrename from v.ts\nrename to n.ts\n'
    const bin = 'diff --git a/i.png b/i.png\nBinary files a/i.png and b/i.png differ\n'
    const f = splitDiff(del + ren + bin)
    expect(f.map((x) => x.path)).toEqual(['x.ts', 'n.ts', 'i.png'])
    expect(f[2]?.binary).toBe(true)
  })

  it('esclude per impostazione predefinita segreti, lockfile, build e binari', () => {
    for (const p of [
      '.env',
      '.env.local',
      'a/chiave.pem',
      'id_rsa',
      'pnpm-lock.yaml',
      'dist/x.js',
      'out/a/b.js',
      'logo.PNG',
      'x.min.js',
      'src/a.map',
    ])
      expect(defaultExcludeReason(p), p).not.toBeNull()
    for (const p of ['src/a.ts', 'README.md', 'environment.ts', 'src/outer/a.ts'])
      expect(defaultExcludeReason(p), p).toBeNull()
  })

  it('applica i glob della repo e le esclusioni manuali', () => {
    expect(matchesGlob('src/gen/a.ts', 'src/gen/**')).toBe(true)
    expect(matchesGlob('src/a.generated.ts', '*.generated.ts')).toBe(true)
    expect(matchesGlob('a/b/c.sql', '*.sql')).toBe(true)
    expect(matchesGlob('src/a.ts', 'src/*.js')).toBe(false)
    expect(matchesGlob('cliente/x/y.ts', 'cliente/')).toBe(true)
    expect(excludeReason('src/a.ts', ['src/**'])).toBe('esclusione della repo')
    expect(excludeReason('src/a.ts', [], ['src/a.ts'])).toBe('escluso da te')
  })
})

describe('git-diff: segreti', () => {
  const secret = (line: string) => scanSecrets(splitDiff(file('c.ts', [line]))[0] as never)
  it('trova i modelli comuni senza restituire il valore', () => {
    const cases: [string, string][] = [
      ['const k = "AKIAABCDEFGHIJKLMNOP"', 'chiave AWS'],
      ['t = "ghp_abcdefghijklmnopqrstuvwxyz0123456789"', 'token GitHub'],
      ['key: sk-abcdefghijklmnopqrstuvwx', 'chiave API (sk-…)'],
      ['-----BEGIN RSA PRIVATE KEY-----', 'chiave privata'],
      ['url = "https://user:segreta@host.it/x"', 'password in un indirizzo'],
      ['const password = "supersegreta1"', 'segreto assegnato'],
    ]
    for (const [line, kind] of cases) {
      const found = secret(line)
      expect(
        found.map((f) => f.kind),
        line,
      ).toContain(kind)
      expect(JSON.stringify(found)).not.toContain('supersegreta')
    }
  })
  it('ignora righe normali e righe tolte, e dà il numero di riga', () => {
    expect(secret('const nome = "ciao"')).toEqual([])
    const removed = splitDiff(file('c.ts', ['ok'], ['password = "vecchiasegreta"']))[0]
    expect(scanSecrets(removed as never)).toEqual([])
    const patch =
      'diff --git a/c.ts b/c.ts\n--- a/c.ts\n+++ b/c.ts\n@@ -1,2 +10,3 @@\n a\n+b\n+token = "abcdefgh1234"\n'
    expect(scanSecrets(splitDiff(patch)[0] as never)[0]?.line).toBe(12)
  })
  it('mostra la riga con il valore oscurato, senza perdere il contesto', () => {
    const [token] = secret('t = "ghp_abcdefghijklmnopqrstuvwxyz0123456789"')
    expect(token?.excerpt).toBe('t = "••••••"')
    const [pwd] = secret('const password = "supersegreta1"')
    expect(pwd?.excerpt).toBe('const password = "••••••"')
    expect(pwd?.excerpt).not.toContain('supersegreta')
  })
})

describe('git-diff: budget', () => {
  it('lascia interi i file piccoli e riassume le esclusioni', () => {
    const p = prepareDiff(file('a.ts', ['x']) + file('pnpm-lock.yaml', ['y']))
    expect(p.included.map((f) => f.path)).toEqual(['a.ts'])
    expect(p.excluded).toEqual([{ path: 'pnpm-lock.yaml', reason: 'lockfile' }])
    expect(p.text).toContain('+x')
    expect(p.included[0]?.truncated).toBe(false)
  })
  it('tronca i file grandi, tenendo le intestazioni di tutti', () => {
    const big = Array.from({ length: 2000 }, (_, i) => `riga ${i}`)
    const p = prepareDiff(file('grande.ts', big) + file('piccolo.ts', ['ok']), {
      maxTokens: 500,
    })
    const g = p.included.find((f) => f.path === 'grande.ts')
    expect(g?.truncated).toBe(true)
    expect(p.text).toContain('righe omesse')
    expect(p.text).toContain('piccolo.ts')
    expect(p.included.find((f) => f.path === 'piccolo.ts')?.truncated).toBe(false)
    expect(p.tokens).toBeLessThan(700)
  })
  it('con troppi file lascia solo le statistiche', () => {
    const many = Array.from({ length: 40 }, (_, i) =>
      file(
        `f${i}.ts`,
        Array.from({ length: 50 }, (_, j) => `r${j}`),
      ),
    ).join('')
    const p = prepareDiff(many, { maxTokens: 100 })
    expect(p.included).toHaveLength(40)
    expect(p.text).toContain('contenuto omesso')
  })
  it('non invia i file esclusi a mano', () => {
    const p = prepareDiff(file('a.ts', ['x']) + file('b.ts', ['y']), {
      excludePaths: ['b.ts'],
    })
    expect(p.text).not.toContain('+y')
    expect(p.secrets).toEqual([])
  })
})

describe('git-commit-prompt: stile, prompt e risposta', () => {
  it('ricava lo stile dalla cronologia', () => {
    const msgs = [
      'feat(git): nuova cosa\n\nperché',
      'fix(git): bug',
      'feat(ui): bottone',
      'Merge branch x',
      'aggiornamenti vari',
      'feat(git): altro',
    ]
    const s = inferCommitStyle(msgs)
    expect(s.sample).toBe(5)
    expect(s.conventionalRatio).toBeCloseTo(0.8)
    expect(s.scopes).toEqual(['git'])
    expect(s.bodyRatio).toBeCloseTo(0.2)
  })
  it('il prompt contiene lingua, regole e diff, e niente co-autore', () => {
    const prompt = buildCommitPrompt({
      language: 'it',
      conventional: true,
      style: inferCommitStyle([]),
      rules: ['Note della repo: usa il ticket nel corpo'],
      files: [{ path: 'a.ts', additions: 1, deletions: 0, truncated: false }],
      omitted: ['pnpm-lock.yaml'],
      diff: '+x',
      problems: ['prima riga troppo lunga'],
    })
    expect(prompt).toMatch(/italiano/)
    expect(prompt).toMatch(/Conventional Commits/)
    expect(prompt).toMatch(/Non aggiungere righe «Co-Authored-By»/)
    expect(prompt).toContain('Note della repo')
    expect(prompt).toContain('prima riga troppo lunga')
    expect(prompt).toContain('pnpm-lock.yaml')
    expect(COMMIT_TYPES.every((t) => prompt.includes(t))).toBe(true)
  })
  it('compone il messaggio e toglie le firme', () => {
    expect(
      composeMessage(
        {
          type: 'feat',
          scope: 'git',
          subject: 'aggiunge X.',
          body: 'Perché sì',
        },
        true,
      ),
    ).toBe('feat(git): aggiunge X\n\nPerché sì')
    expect(composeMessage({ type: 'fix', subject: 'x', breaking: true }, true)).toBe('fix!: x')
    expect(composeMessage({ type: 'strano', subject: 'x' }, true)).toBe('x')
    expect(composeMessage({ type: 'feat', subject: 'x' }, false)).toBe('x')
    expect(stripSignatures('feat: x\n\nCorpo\n\nCo-Authored-By: Claude <a@b.c>')).toBe('feat: x\n\nCorpo')
  })
  it('accetta la divisione solo con almeno due gruppi', () => {
    const g = (f: string) => ({
      files: [f],
      message: `fix: ${f}`,
      reason: 'r',
    })
    expect(parseSplit({ split: [g('a')] }, true)).toEqual([])
    expect(parseSplit({ split: [g('a'), g('b')] }, true)).toHaveLength(2)
    expect(parseSplit({}, true)).toEqual([])
  })
})
