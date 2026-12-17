import { describe, expect, it } from 'vitest'
import { commandLine, windowsShellArgs } from '../src/main/services/spawn-package-manager'

describe('riga di comando per pnpm/npm su Windows', () => {
  it("racchiude l'intera riga in una coppia di virgolette per cmd /s", () => {
    expect(windowsShellArgs('npm', ['audit', '--json'])).toEqual(['/d', '/s', '/c', '"npm "audit" "--json""'])
  })

  it('mette ogni argomento tra virgolette, così i caratteri speciali restano letterali', () => {
    expect(commandLine('pnpm', ['add', 'react@^18.2.0', 'a&b|c'])).toBe('pnpm "add" "react@^18.2.0" "a&b|c"')
  })

  it('non accetta un nome di programma con caratteri strani', () => {
    expect(() => commandLine('pnpm"x', [])).toThrow()
    expect(() => commandLine('C:\\bin\\pnpm', [])).toThrow()
  })

  it('rifiuta virgolette, % e a capo', () => {
    expect(() => commandLine('pnpm', ['add', 'x"y'])).toThrow()
    expect(() => commandLine('pnpm', ['add', '%PATH%'])).toThrow()
    expect(() => commandLine('pnpm', ['add', 'x\ny'])).toThrow()
  })
})
