import { describe, expect, it } from 'vitest'
import { MAX_ANALYSIS_INPUT, parseAnalysisInput, parseAnalysisSummary } from '../src/shared/analysis-ai'
import { normalizeAnalysis } from '../src/shared/client-analysis'

describe('analysis-ai', () => {
  it('rifiuta input vuoto o troppo lungo', () => {
    expect(() => parseAnalysisInput('  ')).toThrow()
    expect(() => parseAnalysisInput(42)).toThrow()
    expect(() => parseAnalysisInput('x'.repeat(MAX_ANALYSIS_INPUT + 1))).toThrow()
    expect(parseAnalysisInput('# Analisi')).toBe('# Analisi')
  })
  it('accetta solo un riassunto non vuoto', () => {
    expect(parseAnalysisSummary({ summary: '  ## Obiettivo\n' })).toBe('## Obiettivo')
    expect(() => parseAnalysisSummary({ summary: '' })).toThrow()
    expect(() => parseAnalysisSummary(null)).toThrow()
  })
  it('normalizeAnalysis tiene il riassunto solo se è testo', () => {
    expect(normalizeAnalysis({ summary: 'ok' }).summary).toBe('ok')
    expect(normalizeAnalysis({}).summary).toBe('')
  })
})
