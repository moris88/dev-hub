import { buildUpdatePrompt, parseUpdateAssessment } from '@shared/git-update-ai'
import { describe, expect, it } from 'vitest'

describe('parseUpdateAssessment', () => {
  it('legge una valutazione completa', () => {
    expect(
      parseUpdateAssessment({
        effort: 'facile',
        estimate: 'circa 30 minuti',
        risks: ['il metodo X è stato rimosso'],
        steps: ['aggiorna', 'esegui i test'],
        notes: 'verifica le note di rilascio',
      }),
    ).toEqual({
      effort: 'facile',
      estimate: 'circa 30 minuti',
      risks: ['il metodo X è stato rimosso'],
      steps: ['aggiorna', 'esegui i test'],
      notes: 'verifica le note di rilascio',
    })
  })

  it('impegno sconosciuto diventa medio; liste con voci non valide vengono ripulite', () => {
    const r = parseUpdateAssessment({
      effort: 'enorme',
      estimate: '1 ora',
      risks: ['ok', 3, '  '],
      steps: 'no',
    })
    expect(r.effort).toBe('medio')
    expect(r.risks).toEqual(['ok'])
    expect(r.steps).toEqual([])
    expect(r.notes).toBe('')
  })

  it('senza stima non restituisce niente di utile: errore', () => {
    expect(() => parseUpdateAssessment({ effort: 'banale', estimate: '' })).toThrow('stima')
    expect(() => parseUpdateAssessment(null)).toThrow('stima')
  })
})

describe('buildUpdatePrompt', () => {
  it('include versioni, sezione e punti d’uso', () => {
    const prompt = buildUpdatePrompt({
      name: 'glob',
      current: '15.0.0',
      wanted: '15.0.0',
      latest: '15.0.3',
      section: 'dependencies',
      pm: 'pnpm',
      usages: [{ path: 'src/a.ts', line: 3, text: "import { glob } from 'glob'" }],
      language: 'it',
    })
    expect(prompt).toContain('da 15.0.0 a 15.0.3')
    expect(prompt).toContain('sezione: dependencies')
    expect(prompt).toContain("src/a.ts:3: import { glob } from 'glob'")
  })
})
