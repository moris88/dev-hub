import { describe, expect, it } from 'vitest'
import { buildPermissionsPrompt, parsePermissionsAi } from '../src/shared/claude-permissions-ai'

describe('permessi proposti dall’AI', () => {
  it('scarta regole non valide e doppioni; la lista più restrittiva vince', () => {
    const r = parsePermissionsAi({
      allow: ['Bash(pnpm test *)', 'Read(./.env)', 'fai tutto', 'Bash(pnpm test *)'],
      ask: ['Bash(git push *)'],
      deny: ['Read(./.env)'],
      notes: ' ok ',
    })
    expect(r.deny).toEqual(['Read(./.env)'])
    expect(r.ask).toEqual(['Bash(git push *)'])
    expect(r.allow).toEqual(['Bash(pnpm test *)'])
    expect(r.rejected).toEqual(['fai tutto'])
    expect(r.notes).toBe('ok')
  })

  it('senza regole valide è un errore', () => {
    expect(() => parsePermissionsAi({ allow: ['niente'], ask: [], deny: [] })).toThrow()
    expect(() => parsePermissionsAi(null)).toThrow()
  })

  it('il prompt manda solo i permessi attuali, non le variabili', () => {
    const p = buildPermissionsPrompt({
      request: 'test liberi',
      current: JSON.stringify({ env: { API_TOKEN: 'segreto' }, permissions: { allow: ['Bash(ls *)'] } }),
      packageSummary: '{"scripts":{"test":"vitest"}}',
      packageManager: 'pnpm',
    })
    expect(p).toContain('Bash(ls *)')
    expect(p).toContain('pnpm')
    expect(p).not.toContain('segreto')
    const user = buildPermissionsPrompt({ request: 'x', current: '', packageSummary: '', packageManager: '' })
    expect(user).toContain('Configurazione generale')
  })
})
