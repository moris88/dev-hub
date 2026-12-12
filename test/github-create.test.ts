import { describe, expect, it } from 'vitest'
import { mapCreatedRepo, parseGithubCreate, validateGithubRepoName } from '../src/shared/github-create'

describe('creazione di repo su GitHub', () => {
  it('valida il nome con le regole di GitHub', () => {
    expect(validateGithubRepoName('dev-hub_2.0')).toBeNull()
    expect(validateGithubRepoName('')).toMatch(/nome/)
    expect(validateGithubRepoName('con spazi')).toMatch(/solo lettere/)
    expect(validateGithubRepoName('..')).toMatch(/«\.»/)
    expect(validateGithubRepoName('repo.git')).toMatch(/\.git/)
    expect(validateGithubRepoName('a'.repeat(101))).toMatch(/100/)
  })

  it('legge l’input del renderer: privata se non detto, rifiuta il resto', () => {
    expect(parseGithubCreate({ name: ' app ', description: ' Una app ', extra: 1 })).toEqual({
      name: 'app',
      description: 'Una app',
      private: true,
    })
    expect(parseGithubCreate({ name: 'app', description: '', private: false }).private).toBe(false)
    expect(() => parseGithubCreate({ name: 'a b' })).toThrow()
    expect(() => parseGithubCreate({ name: 'a', description: 'riga\naltra' })).toThrow(/riga/)
  })

  it('accetta solo indirizzi di github.com nella risposta', () => {
    expect(
      mapCreatedRepo({
        full_name: 'moris/app',
        html_url: 'https://github.com/moris/app',
        clone_url: 'https://github.com/moris/app.git',
      }),
    ).toEqual({
      fullName: 'moris/app',
      htmlUrl: 'https://github.com/moris/app',
      cloneUrl: 'https://github.com/moris/app.git',
    })
    expect(() =>
      mapCreatedRepo({ html_url: 'https://github.com/x/y', clone_url: 'https://evil.test/x/y.git' }),
    ).toThrow()
  })
})
