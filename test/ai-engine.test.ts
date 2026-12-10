import { describe, expect, it } from 'vitest'
import { parseAiEngine, promptText } from '../src/shared/ai-engine'

describe('ai-engine', () => {
  it('motore: tutto ciò che non è claude-code è api', () => {
    expect(parseAiEngine('claude-code')).toBe('claude-code')
    expect(parseAiEngine('x')).toBe('api')
    expect(parseAiEngine(null)).toBe('api')
  })
  it('prompt: stringa o blocchi di testo; altri blocchi rifiutati', () => {
    expect(promptText('ciao')).toBe('ciao')
    expect(
      promptText([
        { type: 'text', text: 'a' },
        { type: 'text', text: 'b' },
      ]),
    ).toBe('a\n\nb')
    expect(() => promptText([{ type: 'image' }])).toThrow(/usa l’API/)
  })
})
