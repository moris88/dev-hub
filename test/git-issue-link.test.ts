import { issueBranchName, issueFromBranch, withClosingKeyword } from '@shared/git-issue-link'
import { describe, expect, it } from 'vitest'

describe('issueBranchName', () => {
  it('crea un nome di ramo con slug ASCII', () => {
    expect(issueBranchName(55, 'Sono un test')).toBe('fix/issue-55-sono-un-test')
  })

  it('toglie gli accenti e i simboli', () => {
    expect(issueBranchName(7, 'Città: errore (api)!')).toBe('fix/issue-7-citta-errore-api')
  })

  it('tronca lo slug senza lasciare un trattino finale', () => {
    const name = issueBranchName(1, `${'a'.repeat(30)} ${'b'.repeat(30)}`)
    expect(name.endsWith('-')).toBe(false)
    expect(name.length).toBeLessThanOrEqual('fix/issue-1-'.length + 40)
  })

  it('senza caratteri utili usa solo il numero', () => {
    expect(issueBranchName(12, '!!!')).toBe('fix/issue-12')
  })
})

describe('issueFromBranch', () => {
  it('legge il numero dai rami di issue', () => {
    expect(issueFromBranch('fix/issue-55-sono-un-test')).toBe(55)
    expect(issueFromBranch('fix/issue-3')).toBe(3)
  })

  it('ignora gli altri rami', () => {
    expect(issueFromBranch('feature/issue-55')).toBeNull()
    expect(issueFromBranch('fix/issue-55x')).toBeNull()
    expect(issueFromBranch('main')).toBeNull()
  })
})

describe('withClosingKeyword', () => {
  it('aggiunge Closes al corpo', () => {
    expect(withClosingKeyword('Descrizione', 55)).toBe('Descrizione\n\nCloses #55')
  })

  it('con corpo vuoto restituisce solo la riga', () => {
    expect(withClosingKeyword('  ', 55)).toBe('Closes #55')
  })

  it('non duplica una parola chiave già presente', () => {
    expect(withClosingKeyword('Fixes #55', 55)).toBe('Fixes #55')
    expect(withClosingKeyword('resolved #55 ok', 55)).toBe('resolved #55 ok')
  })

  it('non confonde numeri che iniziano allo stesso modo', () => {
    expect(withClosingKeyword('Closes #550', 55)).toBe('Closes #550\n\nCloses #55')
  })
})
