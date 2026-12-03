import { describe, expect, it } from 'vitest'
import { MAX_SYSTEM_PROMPT, mergeSystem, normalizeSystemPrompt } from '../src/shared/system-prompt'

describe('system prompt personalizzato', () => {
  it('normalizza input non validi o troppo lunghi', () => {
    expect(normalizeSystemPrompt(undefined)).toBe('')
    expect(normalizeSystemPrompt(42)).toBe('')
    expect(normalizeSystemPrompt('  ciao \n')).toBe('ciao')
    expect(normalizeSystemPrompt('x'.repeat(MAX_SYSTEM_PROMPT + 50))).toHaveLength(MAX_SYSTEM_PROMPT)
  })

  it('senza istruzioni utente lascia il system invariato', () => {
    expect(mergeSystem('', 'base')).toBe('base')
    expect(mergeSystem('', undefined)).toBeUndefined()
  })

  it('antepone le istruzioni utente a stringhe e blocchi', () => {
    expect(mergeSystem('utente', 'base')).toEqual([
      { type: 'text', text: 'utente' },
      { type: 'text', text: 'base' },
    ])
    expect(mergeSystem('utente', undefined)).toEqual([{ type: 'text', text: 'utente' }])
    const cached = { type: 'text' as const, text: 'dati', cache_control: { type: 'ephemeral' as const } }
    expect(mergeSystem('utente', [cached])).toEqual([{ type: 'text', text: 'utente' }, cached])
  })
})
