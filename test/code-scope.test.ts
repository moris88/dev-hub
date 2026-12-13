import { describe, expect, it } from 'vitest'
import { codeQueryOk, codeScopeRoot } from '../src/shared/code-scope'

const dirs = {
  ideDir: ' C:/repo/a ',
  claudeDir: 'C:/repo/b',
  gitRepoPath: 'C:/repo/c',
}

describe('cartella della ricerca nel codice', () => {
  it('usa la cartella della sezione in cui si è, senza mescolare le altre', () => {
    expect(codeScopeRoot('ide', dirs)).toBe('C:/repo/a')
    expect(codeScopeRoot('claude', dirs)).toBe('C:/repo/b')
    expect(codeScopeRoot('git', dirs)).toBe('C:/repo/c')
  })

  it('nelle altre sezioni non cerca nel codice', () => {
    expect(codeScopeRoot('dashboard', dirs)).toBe('')
    expect(codeScopeRoot('notes', dirs)).toBe('')
  })

  it('senza una cartella o una repo non cerca nulla', () => {
    expect(codeScopeRoot('git', { ...dirs, gitRepoPath: '  ' })).toBe('')
  })
})

describe('testo da cercare nel codice', () => {
  it('serve almeno due caratteri e non parte per i comandi', () => {
    expect(codeQueryOk('a')).toBe(false)
    expect(codeQueryOk(' ab ')).toBe(true)
    expect(codeQueryOk('/task')).toBe(false)
  })
})
