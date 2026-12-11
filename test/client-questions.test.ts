import { describe, expect, it } from 'vitest'
import {
  ANALYSIS_STEPS,
  analysisScope,
  analysisToMarkdown,
  normalizeAnalysis,
} from '../src/shared/client-analysis'
import {
  CLIENT_QUESTIONS,
  clientQuestionsFor,
  clientQuestionsMarkdown,
  clientQuestionsOf,
} from '../src/shared/client-questions'

const questions = ANALYSIS_STEPS.flatMap((s) => s.questions)

describe('domande per il cliente', () => {
  it('ogni chiave corrisponde a una domanda e a una voce esistenti', () => {
    for (const key of Object.keys(CLIENT_QUESTIONS)) {
      const [qid, opt] = key.split(':')
      const q = questions.find((x) => x.id === qid)
      expect(q, key).toBeTruthy()
      if (opt)
        expect(
          q?.options.some((o) => o.id === opt),
          key,
        ).toBe(true)
    }
  })

  it('compaiono man mano: generali + specifiche delle voci scelte, solo per domande visibili', () => {
    expect(clientQuestionsFor({})).toEqual([])
    const a = { kind: ['migration'], layer: ['backend'], feScreens: ['m'] }
    const kind = clientQuestionsOf(a, 'kind')
    expect(kind.length).toBe(CLIENT_QUESTIONS.kind.length + CLIENT_QUESTIONS['kind:migration'].length)
    // feScreens non è visibile con ambito backend.
    expect(clientQuestionsOf(a, 'feScreens')).toEqual([])
    expect(clientQuestionsOf({ layer: ['fullstack'], feScreens: ['m'] }, 'feScreens').length).toBeGreaterThan(
      0,
    )
    // «da chiarire» mostra solo le generali.
    expect(clientQuestionsOf({ project: ['unknown'] }, 'project')).toEqual(CLIENT_QUESTIONS.project)
  })

  it('finiscono nel documento', () => {
    const a = { kind: ['fix'] }
    const md = analysisToMarkdown('T', a, 'nota', clientQuestionsMarkdown(a))
    expect(md).toContain('## Domande per il cliente')
    expect(md).toContain('- [ ] Come si riproduce il problema?')
    expect(md.indexOf('## Domande per il cliente')).toBeLessThan(md.indexOf('## Note'))
  })
})

describe('ambito frontend / backend / full-stack', () => {
  it('full-stack e migrazione delle vecchie analisi multi', () => {
    expect(analysisScope({ layer: ['fullstack'] })).toBe('Full-stack')
    expect(analysisScope({ layer: ['frontend'] })).toBe('Frontend')
    const raw = { answers: { layer: ['frontend', 'backend'] } }
    expect(normalizeAnalysis(raw).answers.layer).toEqual(['fullstack'])
    expect(raw.answers.layer).toEqual(['frontend', 'backend'])
    expect(normalizeAnalysis({ answers: { layer: ['backend'] } }).answers.layer).toEqual(['backend'])
  })

  it('i passi Frontend e Backend dipendono dall’ambito', () => {
    const fe = ANALYSIS_STEPS.find((s) => s.id === 'frontend')
    const be = ANALYSIS_STEPS.find((s) => s.id === 'backend')
    expect(fe?.questions.length).toBeGreaterThanOrEqual(8)
    expect(fe?.questions.every((q) => q.when?.anyOf.includes('fullstack'))).toBe(true)
    expect(be?.questions.every((q) => q.when?.anyOf.includes('script'))).toBe(true)
  })
})
