import { flattenRow, jsonToMatrix, pickPath, searchJson } from '@shared/json-query'
import { describe, expect, it } from 'vitest'

const doc = {
  data: {
    items: [
      { id: 1, nome: 'Mario', indirizzo: { citta: 'Roma' }, tag: ['a', 'b'] },
      { id: 2, nome: 'Anna', attivo: true },
    ],
  },
}

describe('JSON → tabella', () => {
  it('segue il percorso', () => {
    expect(pickPath(doc, 'data.items[1].nome')).toEqual({
      ok: true,
      value: 'Anna',
    })
    expect(pickPath(doc, '')).toEqual({ ok: true, value: doc })
    expect(pickPath(doc, 'data.manca').ok).toBe(false)
  })

  it('appiattisce oggetti annidati e lascia gli array come JSON', () => {
    expect(flattenRow(doc.data.items[0])).toEqual({
      id: '1',
      nome: 'Mario',
      'indirizzo.citta': 'Roma',
      tag: '["a","b"]',
    })
  })

  it('unisce le colonne di tutte le righe', () => {
    expect(jsonToMatrix(doc.data.items)).toEqual([
      ['id', 'nome', 'indirizzo.citta', 'tag', 'attivo'],
      ['1', 'Mario', 'Roma', '["a","b"]', ''],
      ['2', 'Anna', '', '', 'true'],
    ])
    expect(jsonToMatrix([1, 'x'])).toEqual([['valore'], ['1'], ['x']])
  })
})

describe('ricerca nel JSON', () => {
  it('trova chiavi e valori con il percorso', () => {
    expect(searchJson(doc, 'roma')).toEqual([
      { path: 'data.items[0].indirizzo.citta', where: 'value', value: 'Roma' },
    ])
    expect(searchJson(doc, 'citta')[0]).toMatchObject({
      path: 'data.items[0].indirizzo.citta',
      where: 'key',
    })
    expect(searchJson(doc, '  ')).toEqual([])
  })

  it('non converte interi i rami trovati per chiave', () => {
    expect(searchJson(doc, 'items')[0]?.value).toBe('[2 elementi]')
    expect(searchJson(doc, 'data')[0]?.value).toBe('{1 chiavi}')
    expect(searchJson({ testo: 'x'.repeat(5000) }, 'x')[0]?.value).toHaveLength(200)
  })
})
