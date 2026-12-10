import { describe, expect, it } from 'vitest'
import { ASSIST_MAX_PROMPT, assistPrompt, parseAssistOutput, parseAssistRequest } from '../src/shared/assist'

describe('assist', () => {
  it('valida la richiesta', () => {
    expect(
      parseAssistRequest({ kind: 'translate', text: ' ciao ', language: 'Inglese', engine: 'x' }),
    ).toEqual({
      kind: 'translate',
      engine: 'api',
      text: 'ciao',
      language: 'Inglese',
    })
    expect(() => parseAssistRequest({ kind: 'translate', text: 'a', language: 'Klingon' })).toThrow(/Lingua/)
    expect(() => parseAssistRequest({ kind: 'ask', text: '  ' })).toThrow(/domanda/)
    expect(() => parseAssistRequest({ kind: 'ask', text: 'a'.repeat(ASSIST_MAX_PROMPT + 1) })).toThrow(
      /lungo/,
    )
  })
  it('prompt e risposta', () => {
    const req = parseAssistRequest({
      kind: 'translate',
      text: 'hello',
      language: 'Italiano',
      engine: 'claude-code',
    })
    expect(req.engine).toBe('claude-code')
    expect(assistPrompt(req)).toBe('Traduci in Italiano questo testo:\n\nhello')
    expect(parseAssistOutput('translate', { translation: ' ciao ' })).toBe('ciao')
    expect(parseAssistOutput('ask', { answer: 'sì' })).toBe('sì')
    expect(() => parseAssistOutput('ask', {})).toThrow()
  })
})
