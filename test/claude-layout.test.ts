import { describe, expect, it } from 'vitest'
import { classifyPath, claudePath, kindsFor } from '../src/shared/git-claude'

describe('ambito della configurazione generale', () => {
  it('CLAUDE.md sta in .claude/ e le skill restano nella stessa cartella', () => {
    expect(claudePath('claude-md', '', 'user')).toBe('.claude/CLAUDE.md')
    expect(claudePath('skill', 'revisione', 'user')).toBe('.claude/skills/revisione/SKILL.md')
    expect(claudePath('claude-md')).toBe('CLAUDE.md')
  })

  it('non espone i file di pianificazione né il locale', () => {
    const user = kindsFor('user')
    expect(user).not.toContain('plan')
    expect(user).not.toContain('settings-local')
    expect(user).toContain('settings')
    expect(() => claudePath('settings-local', '', 'user')).toThrow()
  })

  it('riconosce i file dell ambito e rifiuta quelli della repo', () => {
    expect(classifyPath('.claude/CLAUDE.md', 'user')?.kind).toBe('claude-md')
    expect(classifyPath('.claude/rules/stile.md', 'user')).toEqual({ kind: 'rule', name: 'stile' })
    expect(classifyPath('CLAUDE.md', 'user')).toBeNull()
    expect(classifyPath('.claude/CLAUDE.md')).toBeNull()
  })
})

describe('repo della cartella di Claude Code', () => {
  it('trova la repo più interna che contiene la cartella, ignorando maiuscole e separatori', async () => {
    const { repoForFolder } = await import('../src/shared/git')
    const repos = [
      { id: 'a', path: 'C:/repo' },
      { id: 'b', path: 'C:\\repo\\app' },
    ]
    expect(repoForFolder(repos, 'c:\\Repo\\App\\src')?.id).toBe('b')
    expect(repoForFolder(repos, 'C:/repo/altro')?.id).toBe('a')
    expect(repoForFolder(repos, 'C:/repository')).toBeNull()
    expect(repoForFolder(repos, '')).toBeNull()
  })
})
