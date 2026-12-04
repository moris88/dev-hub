import { describe, expect, it } from 'vitest'
import {
  buildReviewPrompt,
  filterFindings,
  parseReview,
  prepareReview,
  type ReviewResult,
  reviewToMarkdown,
  scopeLabel,
} from '../src/shared/git-review'

const file = (path: string, lines: number, body = 'x') =>
  `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n@@ -1,1 +1,${lines} @@\n${Array.from({ length: lines }, (_, i) => `+${body}${i}`).join('\n')}\n`

describe('prepareReview', () => {
  it('esclude lockfile e segnala i segreti, senza restituirne il valore', () => {
    const patch = [
      file('src/a.ts', 3),
      file('pnpm-lock.yaml', 3),
      `diff --git a/src/k.ts b/src/k.ts\n--- a/src/k.ts\n+++ b/src/k.ts\n@@ -1,1 +1,2 @@\n+const key = 'AKIAABCDEFGHIJKLMNOP'\n`,
    ].join('')
    const p = prepareReview(patch)
    expect(p.included.map((f) => f.path)).toEqual(['src/a.ts', 'src/k.ts'])
    expect(p.excluded.map((f) => f.path)).toEqual(['pnpm-lock.yaml'])
    expect(p.secrets).toHaveLength(1)
    expect(JSON.stringify(p.secrets)).not.toContain('AKIAABCDEFGHIJKLMNOP')
    expect(p.chunks).toHaveLength(1)
  })

  it('divide in gruppi entro il budget e lascia fuori i file oltre il limite', () => {
    const patch = ['a', 'b', 'c', 'd'].map((n) => file(`src/${n}.ts`, 200, 'riga lunga di prova ')).join('')
    const split = prepareReview(patch, { chunkTokens: 1500 })
    expect(split.chunks.length).toBeGreaterThan(1)
    expect(split.chunks.flatMap((c) => c.paths).sort()).toEqual([
      'src/a.ts',
      'src/b.ts',
      'src/c.ts',
      'src/d.ts',
    ])
    const capped = prepareReview(patch, { chunkTokens: 1500, maxGroups: 2 })
    expect(capped.chunks).toHaveLength(2)
    expect(capped.notReviewed.length).toBeGreaterThan(0)
    expect(capped.included.length + capped.notReviewed.length).toBe(4)
  })

  it('un file enorme viene troncato ma resta in un gruppo', () => {
    const p = prepareReview(file('src/big.ts', 5000, 'contenuto '), { chunkTokens: 1000 })
    expect(p.included[0]?.truncated).toBe(true)
    expect(p.chunks).toHaveLength(1)
    expect(p.chunks[0]?.text).toContain('diff troncato')
  })

  it('rispetta le esclusioni dell’utente', () => {
    const p = prepareReview(file('src/a.ts', 2) + file('src/b.ts', 2), { excludePaths: ['src/b.ts'] })
    expect(p.included.map((f) => f.path)).toEqual(['src/a.ts'])
  })
})

describe('parseReview', () => {
  const raw = {
    summary: ' Ok ',
    verdict: 'Da sistemare',
    findings: [
      {
        category: 'bug',
        severity: 'low',
        file: 'src/a.ts',
        line: 4,
        title: 'Basso',
        explanation: 'x',
        suggestion: '',
      },
      {
        category: 'security',
        severity: 'high',
        file: 'src/a.ts',
        line: 2,
        title: 'XSS',
        explanation: 'y',
        suggestion: 'usa textContent',
      },
      {
        category: 'security',
        severity: 'high',
        file: 'src/a.ts',
        line: 2,
        title: 'xss',
        explanation: 'doppione',
        suggestion: '',
      },
      {
        category: 'duplication',
        severity: 'low',
        file: 'src/a.ts',
        line: 6,
        title: 'Blocco copiato',
        explanation: 'Due blocchi identici.',
        suggestion: 'Estrai una funzione.',
      },
      { category: 'inventata', severity: 'high', file: 'src/a.ts', title: 'Scartata', explanation: 'z' },
      {
        category: 'bug',
        severity: 'medium',
        file: 'src/altro.ts',
        line: 9,
        title: 'File ignoto',
        explanation: 'w',
      },
      { category: 'bug', severity: 'medium', title: '', explanation: 'senza titolo' },
    ],
  }
  const out = parseReview(raw, ['src/a.ts'])
  it('scarta voci non valide e doppioni, ordina per gravità', () => {
    expect(out.findings.map((f) => f.title)).toEqual(['XSS', 'File ignoto', 'Basso', 'Blocco copiato'])
    expect(out.summary).toBe('Ok')
  })
  it('toglie file e riga se il file non è nel diff', () => {
    const f = out.findings.find((x) => x.title === 'File ignoto')
    expect(f).toMatchObject({ file: '', line: null })
  })
  it('regge una risposta vuota o strana', () => {
    expect(parseReview(null, []).findings).toEqual([])
    expect(parseReview({ findings: 'no' }, []).findings).toEqual([])
  })
  it('filtra per categoria e gravità', () => {
    expect(filterFindings(out.findings, { category: 'bug' })).toHaveLength(2)
    expect(filterFindings(out.findings, { category: 'bug', severity: 'low' })).toHaveLength(1)
    expect(filterFindings(out.findings, {})).toHaveLength(4)
    expect(filterFindings(out.findings, { category: 'duplication' })).toHaveLength(1)
  })
})

describe('prompt ed export', () => {
  it('il prompt elenca i file, il diff e le aree a11y/sicurezza', () => {
    const p = buildReviewPrompt({
      scopeLabel: 'ramo rispetto a main',
      language: 'it',
      paths: ['src/a.ts'],
      diff: '+x',
      part: { index: 2, total: 3 },
    })
    expect(p).toContain('gruppo 2 di 3')
    expect(p).toContain('- src/a.ts')
    expect(p).toContain('WCAG')
    expect(p).toContain('OWASP')
    expect(p).toContain('duplicazione del codice')
    expect(p).toContain('```diff')
  })
  it('esporta in Markdown con avviso e segnalazioni', () => {
    const r: ReviewResult = {
      summary: 'Sintesi',
      verdict: 'Quasi',
      groups: 1,
      notReviewed: [],
      patches: {},
      findings: [
        {
          category: 'accessibility',
          severity: 'medium',
          file: 'src/a.tsx',
          line: 7,
          title: 'Manca l’etichetta',
          explanation: 'Il campo non ha label.',
          suggestion: '<label htmlFor="x">',
        },
      ],
    }
    const md = reviewToMarkdown(r, {
      repo: 'dev-hub',
      scope: scopeLabel({ kind: 'branch', base: 'main' }),
      date: '2026-12-04',
    })
    expect(md).toContain('# Revisione AI — dev-hub')
    expect(md).toContain('suggerimento, non un verdetto')
    expect(md).toContain('`src/a.tsx:7`')
    expect(md).toContain('Accessibilità · gravità media')
  })
})
