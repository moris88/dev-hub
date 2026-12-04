import { stripAnsi } from '@shared/ansi'
import { describe, expect, it } from 'vitest'

const E = String.fromCharCode(27)

describe('stripAnsi', () => {
  it('toglie i colori dell’output di vitest', () => {
    const raw = ` ${E}[32m✓${E}[39m test/a.test.ts ${E}[2m(${E}[22m${E}[2m5 tests${E}[22m${E}[2m)${E}[22m${E}[33m 5188${E}[2mms${E}[22m${E}[39m`
    expect(stripAnsi(raw)).toBe(' ✓ test/a.test.ts (5 tests) 5188ms')
  })
  it('toglie link e titoli e lascia il testo normale, parentesi quadre comprese', () => {
    expect(stripAnsi(`${E}]8;;https://x.it${String.fromCharCode(7)}link${E}]8;;${E}\\ [1] ok`)).toBe(
      'link [1] ok',
    )
  })
  it('un codice spezzato in due pezzi sparisce quando si completa', () => {
    expect(stripAnsi(`${stripAnsi(`a${E}[3`)}2mb`)).toBe('ab')
  })
})
