import { COMMIT_OUTPUT_ID, NATIVE_PRE_PUSH_ID, pushStepStates } from '@shared/git-push'
import { describe, expect, it } from 'vitest'

describe('avanzamento del pre-push', () => {
  it('segna in attesa, in corso e terminati', () => {
    expect(pushStepStates(['a', 'b'], {})).toEqual(['waiting', 'waiting'])
    expect(pushStepStates(['a', 'b'], { a: '' })).toEqual(['running', 'waiting'])
    expect(pushStepStates(['a', 'b'], { a: 'x', b: '' })).toEqual(['done', 'running'])
    expect(pushStepStates(['a', 'b'], { a: 'x', b: '', sync: '' })).toEqual(['done', 'done'])
    expect(pushStepStates([], { [NATIVE_PRE_PUSH_ID]: '' })).toEqual([])
  })

  it('per il commit i controlli finiscono quando parte git commit', () => {
    expect(pushStepStates(['a', 'b'], { a: 'x', b: '' }, COMMIT_OUTPUT_ID)).toEqual(['done', 'running'])
    expect(pushStepStates(['a', 'b'], { a: 'x', b: '', sync: '' }, COMMIT_OUTPUT_ID)).toEqual([
      'done',
      'running',
    ])
    expect(pushStepStates(['a', 'b'], { a: 'x', b: '', [COMMIT_OUTPUT_ID]: '' }, COMMIT_OUTPUT_ID)).toEqual([
      'done',
      'done',
    ])
  })
})
