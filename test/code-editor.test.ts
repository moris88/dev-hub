import { describe, expect, it } from 'vitest'
import { formatCode } from '../src/renderer/src/lib/format-code'
import { highlightJs } from '../src/renderer/src/lib/highlight'

const typeOf = (code: string, text: string) => highlightJs(code).find((t) => t.text.trim() === text)?.type

describe('colori del codice', () => {
  const code = `// nota\nconst n = 42\nif (n > 1) { return "ok" }\nconsole.log(n, user.name)\nfunction somma(a, b) { return a + b }\nclass Foo {}`
  it('assegna un tipo ai pezzi principali', () => {
    expect(typeOf(code, '// nota')).toBe('comment')
    expect(typeOf(code, 'const')).toBe('keyword')
    expect(typeOf(code, 'if')).toBe('control')
    expect(typeOf(code, 'return')).toBe('control')
    expect(typeOf(code, '42')).toBe('number')
    expect(typeOf(code, '"ok"')).toBe('string')
    expect(typeOf(code, 'console')).toBe('class')
    expect(typeOf(code, 'name')).toBe('property')
    expect(typeOf(code, 'somma')).toBe('function')
    expect(typeOf(code, 'Foo')).toBe('class')
    expect(typeOf(code, 'n')).toBe('variable')
  })

  it('non perde né aggiunge testo', () => {
    expect(
      highlightJs(code)
        .map((t) => t.text)
        .join(''),
    ).toBe(code)
    // biome-ignore lint/suspicious/noTemplateCurlyInString: è il codice sorgente da colorare, non un template
    const tpl = 'const s = `ciao ${nome} e ${1 + 2}`\nconst r = /ab+c/gi'
    expect(
      highlightJs(tpl)
        .map((t) => t.text)
        .join(''),
    ).toBe(tpl)
  })

  it('gestisce testo vuoto', () => {
    expect(highlightJs('')).toEqual([{ text: '', type: null }])
  })
})

describe('formatta codice', () => {
  it('formatta JavaScript valido', async () => {
    const r = await formatCode('const a={b:1,c:[1,2]};function f(x){return x*2}')
    expect(r.ok).toBe(true)
    expect(r.code).toBe('const a = { b: 1, c: [1, 2] };\nfunction f(x) {\n  return x * 2;\n}\n')
  })
  it('accetta await a livello principale e import', async () => {
    const r = await formatCode("import fs from 'node:fs'\nconst d=await fs.promises.readFile('a')")
    expect(r.ok).toBe(true)
    expect(r.code).toContain('await fs.promises.readFile')
  })
  it('segnala errori di sintassi senza toccare il codice', async () => {
    const r = await formatCode('const = ;')
    expect(r.ok).toBe(false)
    expect(r.code).toBe('const = ;')
    expect(r.error).toBeTruthy()
  })
})
