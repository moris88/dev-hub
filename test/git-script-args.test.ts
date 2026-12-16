import { describe, expect, it } from 'vitest'
import { MAX_SCRIPT_ARGS_LENGTH, parseScriptArgs } from '../src/shared/git-packages'

describe('argomenti extra degli script', () => {
  it('vuoto significa nessun argomento', () => {
    expect(parseScriptArgs('')).toEqual([])
    expect(parseScriptArgs('   ')).toEqual([])
  })

  it('separa gli argomenti per spazi', () => {
    expect(parseScriptArgs('--esempio=true --flag ciao')).toEqual(['--esempio=true', '--flag', 'ciao'])
  })

  it('accetta i simboli innocui di flag, percorsi e versioni', () => {
    expect(parseScriptArgs('--port=3000 -w ./src/a.ts @scope/x:1.2,3+4')).toEqual([
      '--port=3000',
      '-w',
      './src/a.ts',
      '@scope/x:1.2,3+4',
    ])
  })

  it('rifiuta virgolette e simboli di shell', () => {
    for (const bad of ['"x"', "'x'", 'a&b', 'a|b', 'a;b', '$HOME', '`x`', '%PATH%', 'a^b', 'a>b', '(x)']) {
      expect(() => parseScriptArgs(bad)).toThrow()
    }
  })

  it('rifiuta un testo troppo lungo', () => {
    expect(() => parseScriptArgs('a'.repeat(MAX_SCRIPT_ARGS_LENGTH + 1))).toThrow()
  })
})
