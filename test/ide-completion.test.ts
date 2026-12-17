import { describe, expect, it } from 'vitest'
import { applyCompletion, completionsAt } from '../src/shared/ide-completion'

/** Completamenti con il cursore alla fine del testo (il marcatore `|` indica dove si trova). */
const at = (code: string, force = false) => {
  const caret = code.indexOf('|')
  const text = code.replace('|', '')
  return completionsAt(text, caret, force)
}
const labels = (code: string, force = false) => at(code, force).items.map((i) => i.label)

describe('parole chiave e identificatori', () => {
  it('suggerisce le parole chiave che iniziano con il prefisso', () => {
    expect(labels('co|')).toEqual(expect.arrayContaining(['const', 'continue']))
    const kw = at('co|')
      .items.filter((i) => i.kind === 'keyword')
      .map((i) => i.label)
    expect(kw).toEqual(['const', 'continue'])
  })

  it('suggerisce new, let e const per il loro inizio', () => {
    expect(labels('n|')).toContain('new')
    expect(labels('l|')).toContain('let')
    expect(labels('c|')).toContain('const')
  })

  it('suggerisce gli identificatori già scritti nel file', () => {
    expect(labels('function calcolaTotale() {}\ncalc|')).toContain('calcolaTotale')
  })

  it('senza prefisso non suggerisce nulla, salvo con Ctrl+Spazio', () => {
    expect(labels('x = |')).toEqual([])
    expect(labels('x = |', true)).toContain('const')
  })

  it('non suggerisce dentro un commento di riga', () => {
    expect(labels('// co|')).toEqual([])
  })

  it('non suggerisce per prefissi che non sono identificatori', () => {
    expect(labels('1co|')).toEqual([])
  })
})

describe('membri dopo il punto', () => {
  it('elenca i metodi di una classe dichiarata nel file', () => {
    const code = `class Cassa {\n  totale = 0\n  aggiungi(x) { this.totale += x }\n  reset() {}\n}\nconst c = new Cassa()\nc.|`
    expect(labels(code)).toEqual(['aggiungi', 'reset', 'totale'])
  })

  it('filtra i membri con il prefisso scritto dopo il punto', () => {
    const code = `class Cassa {\n  aggiungi() {}\n  reset() {}\n}\nconst c = new Cassa()\nc.re|`
    expect(labels(code)).toEqual(['reset'])
  })

  it('con this elenca i membri della classe che contiene il cursore', () => {
    const code = `class Cassa {\n  totale = 0\n  somma() {\n    this.|\n  }\n}`
    expect(labels(code)).toEqual(expect.arrayContaining(['somma', 'totale']))
  })

  it('elenca le chiavi di un oggetto letterale', () => {
    const code = `const config = {\n  porta: 3000,\n  host: 'localhost',\n  avvia() {}\n}\nconfig.|`
    expect(labels(code)).toEqual(['avvia', 'host', 'porta'])
  })

  it('elenca i metodi di un array dalla sua dichiarazione', () => {
    const code = `const righe = []\nrighe.ma|`
    expect(labels(code)).toEqual(['map'])
  })

  it('elenca i metodi di console e Math senza dichiarazione', () => {
    expect(labels('console.|')).toEqual(expect.arrayContaining(['log', 'error', 'warn']))
    expect(labels('Math.ra|')).toEqual(['random'])
  })

  it('su un receiver sconosciuto non inventa membri', () => {
    expect(labels('sconosciuto.|')).toEqual([])
  })

  it('su catene lunghe (a.b.) non suggerisce', () => {
    expect(labels('a.b.|')).toEqual([])
  })

  it('il nome del receiver con il dollaro non rompe la ricerca', () => {
    expect(labels('const $x = []\n$x.ma|')).toEqual(['map'])
  })
})

describe('inserimento', () => {
  it('sostituisce il prefisso con la voce scelta e sposta il cursore', () => {
    const text = 'const x = co'
    const caret = text.length
    const { from, items } = completionsAt(text, caret)
    expect(items.map((i) => i.label)).toContain('const')
    const r = applyCompletion(text, caret, from, 'const')
    expect(r.text).toBe('const x = const')
    expect(r.caret).toBe('const x = const'.length)
  })
})
