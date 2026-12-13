import { describe, expect, it } from 'vitest'
import { composeBranchName, validateBranchSlug } from '../src/shared/git-branch-name'

describe('nome del ramo con prefisso', () => {
  it('compone prefisso, trattino e nome', () => {
    expect(composeBranchName('feat', 'login')).toBe('feat-login')
    expect(composeBranchName('chore', 'maurizio_2')).toBe('chore-maurizio_2')
  })

  it('accetta lettere ASCII, cifre, - e _', () => {
    expect(validateBranchSlug('mario-rossi_2')).toBeNull()
  })

  it('rifiuta vuoto, spazi, accenti e altri simboli', () => {
    expect(validateBranchSlug('')).not.toBeNull()
    expect(validateBranchSlug('mario rossi')).not.toBeNull()
    expect(validateBranchSlug('città')).not.toBeNull()
    expect(validateBranchSlug('mario/rossi')).not.toBeNull()
    expect(validateBranchSlug('mario.rossi')).not.toBeNull()
    expect(validateBranchSlug('mario@x')).not.toBeNull()
  })
})
