import { describe, expect, it } from 'vitest'
import { filterPresets, isPermissionRule, PERMISSION_PRESETS } from '../src/shared/claude-presets'

describe('regole pronte di Claude', () => {
  it('id e regole unici, tutte con forma valida', () => {
    expect(PERMISSION_PRESETS.length).toBeGreaterThanOrEqual(80)
    expect(new Set(PERMISSION_PRESETS.map((p) => p.id)).size).toBe(PERMISSION_PRESETS.length)
    expect(new Set(PERMISSION_PRESETS.map((p) => p.rule)).size).toBe(PERMISSION_PRESETS.length)
    for (const p of PERMISSION_PRESETS) expect(isPermissionRule(p.rule), p.rule).toBe(true)
  })

  it('ricerca su etichetta, regola e descrizione, filtro per categoria', () => {
    expect(filterPresets('push --force').map((p) => p.id)).toContain('deny-force')
    expect(filterPresets('', 'docker').every((p) => p.category === 'docker')).toBe(true)
    expect(filterPresets('zzz-nessuna')).toEqual([])
  })

  it('isPermissionRule rifiuta testo libero', () => {
    expect(isPermissionRule('Bash(npm test *)')).toBe(true)
    expect(isPermissionRule('mcp__github__create_issue')).toBe(true)
    expect(isPermissionRule('fai quello che vuoi')).toBe(false)
    expect(isPermissionRule('Bash')).toBe(true)
  })
})
