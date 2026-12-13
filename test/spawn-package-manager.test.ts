import { describe, expect, it } from 'vitest'
import { commandLine } from '../src/main/services/spawn-package-manager'

describe('riga di comando per pnpm/npm su Windows', () => {
  it('mette ogni argomento tra virgolette, così i caratteri speciali restano letterali', () => {
    expect(commandLine('pnpm', ['add', 'react@^18.2.0', 'a&b|c'])).toBe(
      '"pnpm" "add" "react@^18.2.0" "a&b|c"',
    )
  })

  it('rifiuta virgolette, % e a capo', () => {
    expect(() => commandLine('pnpm', ['add', 'x"y'])).toThrow()
    expect(() => commandLine('pnpm', ['add', '%PATH%'])).toThrow()
    expect(() => commandLine('pnpm', ['add', 'x\ny'])).toThrow()
  })
})
