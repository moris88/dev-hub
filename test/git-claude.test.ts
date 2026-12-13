import { describe, expect, it } from 'vitest'
import {
  classifyPath,
  claudePath,
  claudeTemplate,
  parseClaudeFile,
  splitFrontmatter,
  summarizePackageJson,
  validateClaudeContent,
  validateClaudeName,
  validateSettings,
} from '../src/shared/git-claude'

describe('percorsi', () => {
  it('costruisce e riconosce i percorsi', () => {
    expect(claudePath('claude-md')).toBe('CLAUDE.md')
    expect(claudePath('skill', 'revisione-api')).toBe('.claude/skills/revisione-api/SKILL.md')
    expect(claudePath('rule', 'test')).toBe('.claude/rules/test.md')
    expect(classifyPath('.claude/agents/x.md')).toEqual({ kind: 'agent', name: 'x' })
    expect(classifyPath('.claude/skills/a/SKILL.md')).toEqual({ kind: 'skill', name: 'a' })
    expect(classifyPath('PLAN.md')).toEqual({ kind: 'plan', name: '' })
    expect(classifyPath('src/index.ts')).toBeNull()
  })

  it('rifiuta nomi che uscirebbero dalla cartella', () => {
    for (const bad of ['', '../x', 'a/b', 'A', '-x', 'x_y', '.hidden'])
      expect(validateClaudeName(bad), bad).not.toBeNull()
    expect(() => claudePath('skill', '../../etc')).toThrow()
    expect(validateClaudeName('ok-1')).toBeNull()
  })
})

describe('validazione', () => {
  it('settings: JSON rigoroso e forma di permessi, env e hook', () => {
    expect(validateSettings(claudeTemplate('settings'))).toBeNull()
    expect(validateSettings('{ "a": 1, }')).toMatch(/JSON non valido/)
    expect(validateSettings('[]')).toMatch(/oggetto/)
    expect(validateSettings('{"permissions":{"allow":"x"}}')).toMatch(/allow/)
    expect(validateSettings('{"env":{"A":1}}')).toMatch(/env/)
    expect(validateSettings('{"hooks":{"PostToolUse":[{"matcher":"x"}]}}')).toMatch(/hooks/)
    expect(
      validateSettings(
        '{"hooks":{"PostToolUse":[{"matcher":"Edit","hooks":[{"type":"command","command":"npm run lint"}]}]}}',
      ),
    ).toBeNull()
  })

  it('skill: serve frontmatter con description e name uguale alla cartella', () => {
    expect(validateClaudeContent('skill', 'x', claudeTemplate('skill', 'x'))).toBeNull()
    expect(validateClaudeContent('skill', 'x', '# solo testo')).toMatch(/frontmatter/)
    expect(validateClaudeContent('skill', 'x', '---\nname: x\n---\nciao')).toMatch(/description/)
    expect(validateClaudeContent('skill', 'x', '---\nname: y\ndescription: d\n---\nc')).toMatch(/coincidere/)
    expect(validateClaudeContent('agent', 'x', '---\ndescription: d\n---\nc')).toMatch(/name/)
  })

  it('regole e comandi: il frontmatter è facoltativo ma se c’è va chiuso', () => {
    expect(validateClaudeContent('rule', 'r', '# regola\n- a')).toBeNull()
    expect(validateClaudeContent('rule', 'r', claudeTemplate('rule'))).toBeNull()
    expect(validateClaudeContent('rule', 'r', '---\npaths:\n  - a\n# manca chiusura')).toMatch(/non chiuso/)
    expect(validateClaudeContent('claude-md', '', '   ')).toMatch(/vuoto/)
    expect(validateClaudeContent('plan', '', 'x'.repeat(210 * 1024))).toMatch(/grande/)
  })

  it('splitFrontmatter legge chiavi ed elenchi', () => {
    const fm = splitFrontmatter('---\nname: a\npaths:\n  - "src/**"\n  - lib/**\n---\ncorpo')
    expect(fm?.meta).toEqual({ name: 'a', paths: ['src/**', 'lib/**'] })
    expect(fm?.body).toBe('corpo')
    expect(splitFrontmatter('niente')).toBeNull()
  })
})

describe('contesto e risposte AI', () => {
  it('package.json: tiene script e nomi dei pacchetti, non le versioni', () => {
    const out = summarizePackageJson(
      JSON.stringify({ name: 'a', scripts: { test: 'vitest' }, dependencies: { react: '^19.0.0' } }),
    )
    expect(out).toContain('vitest')
    expect(out).toContain('react')
    expect(out).not.toContain('19.0.0')
  })

  it('parseClaudeFile toglie i recinti di codice e normalizza il fine riga', () => {
    expect(parseClaudeFile({ content: '```md\n# t\n```', notes: ' n ' })).toEqual({
      content: '# t\n',
      notes: 'n',
    })
    expect(parseClaudeFile({ content: '   ' }).content).toBe('')
  })
})
