import { describe, expect, it } from 'vitest'
import { CLOSE_ANSWER_MS, parseCloseAnswer } from '../src/shared/close-choice'

describe('close-choice', () => {
  it('accetta solo le tre risposte previste', () => {
    expect(parseCloseAnswer('confirm')).toBe('confirm')
    expect(parseCloseAnswer('alt')).toBe('alt')
    expect(parseCloseAnswer('cancel')).toBe('cancel')
    expect(parseCloseAnswer('quit')).toBeNull()
    expect(parseCloseAnswer(undefined)).toBeNull()
    expect(parseCloseAnswer({ answer: 'alt' })).toBeNull()
  })

  it('aspetta qualche secondo prima di ricorrere alla finestra nativa', () => {
    expect(CLOSE_ANSWER_MS).toBeGreaterThanOrEqual(1000)
  })
})
