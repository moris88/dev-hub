import { describe, expect, it } from 'vitest'
import { isToolSection } from '../src/shared/tools-sections'

describe('sezioni dentro Strumenti', () => {
  it('Snippets, Prompt, API e SQL sono sottosezioni di Strumenti', () => {
    for (const view of ['code', 'prompts', 'api', 'sql']) expect(isToolSection(view)).toBe(true)
  })

  it('le altre viste restano nella barra laterale', () => {
    for (const view of ['git', 'ide', 'terminal', 'tools', 'docs']) expect(isToolSection(view)).toBe(false)
  })
})
