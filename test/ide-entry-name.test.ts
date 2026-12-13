import { describe, expect, it } from 'vitest'
import { ideEntryName } from '../src/shared/ide'

describe('ideEntryName', () => {
  it('accetta un nome semplice e toglie gli spazi ai bordi', () => {
    expect(ideEntryName('  App.tsx ')).toBe('App.tsx')
    expect(ideEntryName('cartella nuova')).toBe('cartella nuova')
  })

  it('rifiuta nomi vuoti, punti e nomi con separatori', () => {
    expect(() => ideEntryName('')).toThrow()
    expect(() => ideEntryName('   ')).toThrow()
    expect(() => ideEntryName('.')).toThrow()
    expect(() => ideEntryName('..')).toThrow()
    expect(() => ideEntryName('a/b')).toThrow()
    expect(() => ideEntryName('a\\b')).toThrow()
  })

  it('rifiuta i caratteri vietati su Windows e i caratteri di controllo', () => {
    for (const bad of ['a:b', 'a*b', 'a?b', 'a"b', 'a<b', 'a>b', 'a|b', 'a\tb']) {
      expect(() => ideEntryName(bad)).toThrow()
    }
  })

  it('rifiuta .git, nome riservato, e valori non stringa', () => {
    expect(() => ideEntryName('.git')).toThrow()
    expect(() => ideEntryName(42)).toThrow()
    expect(() => ideEntryName('x'.repeat(256))).toThrow()
  })
})
