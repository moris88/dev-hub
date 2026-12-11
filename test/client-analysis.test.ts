import { describe, expect, it } from 'vitest'
import {
  ANALYSIS_STEPS,
  analysisScope,
  analysisToMarkdown,
  classify,
  isVisible,
  openQuestions,
  openQuestionsByStep,
  toggleAnswer,
  UNKNOWN,
} from '../src/shared/client-analysis'

const q = (id: string) => {
  const found = ANALYSIS_STEPS.flatMap((s) => s.questions).find((x) => x.id === id)
  if (!found) throw new Error(id)
  return found
}

describe('client-analysis', () => {
  it('toggleAnswer: single sostituisce, multi aggiunge, da chiarire esclude', () => {
    let a = toggleAnswer({}, q('ui'), 'none')
    a = toggleAnswer(a, q('ui'), 'web')
    expect(a.ui).toEqual(['web'])
    a = toggleAnswer(a, q('trigger'), 'webhook')
    a = toggleAnswer(a, q('trigger'), 'polling')
    expect(a.trigger).toEqual(['webhook', 'polling'])
    a = toggleAnswer(a, q('trigger'), UNKNOWN)
    expect(a.trigger).toEqual([UNKNOWN])
    a = toggleAnswer(a, q('trigger'), 'manual')
    expect(a.trigger).toEqual(['manual'])
    expect(toggleAnswer(a, q('trigger'), 'manual').trigger).toEqual([])
  })

  it('domande condizionate', () => {
    expect(isVisible(q('direction'), {})).toBe(false)
    expect(isVisible(q('direction'), { kind: ['sync'] })).toBe(true)
    expect(isVisible(q('conflicts'), { direction: ['two-way'] })).toBe(true)
  })

  it('classifica ambito e sintesi', () => {
    const a = {
      kind: ['integration'],
      direction: ['two-way'],
      trigger: ['webhook', 'polling'],
      ui: ['none'],
    }
    expect(analysisScope(a)).toBe('Backend')
    expect(classify(a)).toBe(
      'Backend, integrazione bidirezionale, via webhook + polling, senza interfaccia grafica',
    )
    expect(analysisScope({ ui: ['embedded'] })).toBe('Frontend')
    expect(analysisScope({ kind: ['ui-change'] })).toBe('Frontend')
    expect(analysisScope({ ui: ['web'], database: ['new'] })).toBe('Full-stack')
  })

  it('punti aperti e markdown', () => {
    const a = { kind: ['integration'], direction: [UNKNOWN] }
    expect(openQuestions(a)).toContain('Direzione dei dati')
    expect(openQuestions(a)).not.toContain('Cosa chiede il cliente?')
    const byStep = openQuestionsByStep(a)
    expect(byStep.flatMap((g) => g.labels)).toEqual(openQuestions(a))
    expect(byStep.every((g) => g.title && g.labels.length > 0)).toBe(true)
    const md = analysisToMarkdown('Analisi ACME', a, 'nota')
    expect(md).toContain('# Analisi ACME')
    expect(md).toContain('- **Direzione dei dati:** da chiarire')
    expect(md).toContain('- [ ] Direzione dei dati')
    expect(md).toContain('## Note')
  })
})

describe('stepProgress', () => {
  it('conta solo le domande visibili', async () => {
    const { stepProgress } = await import('../src/shared/client-analysis')
    const integration = ANALYSIS_STEPS.find((s) => s.id === 'integration')
    if (!integration) throw new Error('passo mancante')
    expect(stepProgress(integration, {})).toEqual({ answered: 0, total: 0 })
    expect(stepProgress(integration, { kind: ['sync'], direction: ['one-way'] })).toEqual({
      answered: 1,
      total: 3,
    })
  })
})

describe('normalizeAnalysis', () => {
  it('scarta domande e voci sconosciute, una sola voce per le domande singole', async () => {
    const { normalizeAnalysis } = await import('../src/shared/client-analysis')
    const n = normalizeAnalysis({
      id: 'a1',
      client: 'ACME',
      answers: { ui: ['web', 'none'], trigger: ['webhook', 'boh', 'webhook'], fake: ['x'] } as never,
    })
    expect(n.answers).toEqual({ ui: ['web'], trigger: ['webhook'] })
    expect(n.client).toBe('ACME')
    expect(n.notes).toBe('')
  })
})
