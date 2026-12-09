import { AWS_CRON_FIELDS } from '@shared/devtools'
import { AWS_FIELD_HELP, parseToolsAi } from '@shared/tools-ai'
import { describe, expect, it } from 'vitest'

describe('strumenti con AI', () => {
  it('ha una guida per ogni campo di cron', () => {
    expect(AWS_FIELD_HELP).toHaveLength(AWS_CRON_FIELDS.length)
  })

  it('accetta solo espressioni AWS valide', () => {
    expect(
      parseToolsAi('aws', {
        expression: 'cron(0 7 ? * MON-FRI *)',
        explanation: 'x',
      }).value,
    ).toBe('cron(0 7 ? * MON-FRI *)')
    expect(() => parseToolsAi('aws', { expression: 'ogni giorno', explanation: '' })).toThrow()
  })

  it('accetta solo regex valide e pulisce i flag', () => {
    expect(
      parseToolsAi('regex', {
        pattern: '\\d+',
        flags: 'gg i!',
        explanation: '',
      }),
    ).toEqual({
      value: '\\d+',
      flags: 'gi',
      explanation: '',
    })
    expect(() => parseToolsAi('regex', { pattern: '(', flags: '', explanation: '' })).toThrow()
    expect(() => parseToolsAi('regex', { pattern: '', flags: '', explanation: '' })).toThrow()
  })
})
