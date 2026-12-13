import { COMMIT_TEMPLATES, validateConventional } from '@shared/git-commit'
import { describe, expect, it } from 'vitest'

describe('modelli di messaggio di commit', () => {
  it('ogni modello è un messaggio Conventional Commits da completare', () => {
    expect(COMMIT_TEMPLATES.length).toBeGreaterThan(0)
    for (const t of COMMIT_TEMPLATES) expect(validateConventional(t.text).ok, t.label).toBe(true)
  })
  it('gli identificativi sono unici', () => {
    const ids = COMMIT_TEMPLATES.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
