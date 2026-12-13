import { describe, expect, it } from 'vitest'
import type { HookResult } from '../src/shared/git'
import { hookErrorReport } from '../src/shared/git-hook-report'

const hook = (over: Partial<HookResult>): HookResult => ({
  id: 'h1',
  label: 'Lint',
  command: 'pnpm biome check',
  status: 'failed',
  blocking: true,
  code: 1,
  output: 'errore\n',
  durationMs: 1500,
  ...over,
})

describe('testo degli errori degli hook', () => {
  it('riporta errore, problemi e log di ogni comando', () => {
    const text = hookErrorReport({
      message: 'Un controllo pre-commit è fallito.',
      problems: ['Riga troppo lunga'],
      hooks: [hook({}), hook({ id: 'h2', label: '', status: 'skipped', code: null, output: '' })],
    })
    expect(text).toContain('Errore: Un controllo pre-commit è fallito.')
    expect(text).toContain('- Riga troppo lunga')
    expect(text).toContain('--- Lint (fallito, codice 1, 1.5 s)')
    expect(text).toContain('$ pnpm biome check')
    expect(text).toContain('errore')
    expect(text).toContain('--- pnpm biome check (saltato, 1.5 s)')
    expect(text).toContain('(nessun output)')
  })

  it('toglie i codici di colore dall’output', () => {
    const text = hookErrorReport({ message: 'x', hooks: [hook({ output: '\u001b[31mrosso\u001b[0m' })] })
    expect(text).toContain('rosso')
    expect(text).not.toContain('\u001b')
  })
})
