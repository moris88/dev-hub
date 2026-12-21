import { convertData, FORMAT_CONVERT_MAX_CHARS, readData } from '@shared/format-convert'
import { csvToRecords, recordsOf, recordsToCsv, uniqueHeaders } from '@shared/format-table'
import { decodeEntities, parseXml, toXml } from '@shared/format-xml'
import { describe, expect, it } from 'vitest'

const ok = (r: { ok: true; value: string } | { ok: false; error: string }): string => {
  if (!r.ok) throw new Error(r.error)
  return r.value
}

describe('JSON → CSV', () => {
  it('scrive intestazione e righe, con virgolette dove servono', () => {
    const out = convertData('[{"nome":"Ada","eta":36},{"nome":"Bob, Jr","eta":40}]', 'json', 'csv')
    expect(ok(out)).toBe('nome,eta\r\nAda,36\r\n"Bob, Jr",40')
  })

  it('appiattisce i campi annidati con la notazione a punto e scrive gli array come JSON', () => {
    const out = ok(
      convertData('[{"id":1,"indirizzo":{"citta":"Roma","cap":"00100"},"tag":["a","b"]}]', 'json', 'csv'),
    )
    expect(out).toBe('id,indirizzo.citta,indirizzo.cap,tag\r\n1,Roma,00100,"[""a"",""b""]"')
  })

  it('un oggetto solo diventa una riga e un elenco di valori una colonna «valore»', () => {
    expect(ok(convertData('{"a":1,"b":"x"}', 'json', 'csv'))).toBe('a,b\r\n1,x')
    expect(ok(convertData('[1,2]', 'json', 'csv'))).toBe('valore\r\n1\r\n2')
  })

  it('rifiuta un array di array', () => {
    const r = convertData('[[1,2],[3,4]]', 'json', 'csv')
    expect(r.ok).toBe(false)
  })
})

describe('CSV → JSON', () => {
  it('usa la prima riga come intestazione e lascia i valori come testo', () => {
    const r = readData('nome,eta\nAda,36\n"Bob, Jr",40', 'csv')
    expect(r).toEqual({
      ok: true,
      value: [
        { nome: 'Ada', eta: '36' },
        { nome: 'Bob, Jr', eta: '40' },
      ],
    })
  })

  it('converte numeri e booleani solo se richiesto, senza toccare gli zeri iniziali', () => {
    const r = readData('a,b,c,d\n1,2.5,true,007', 'csv', { inferTypes: true })
    expect(r).toEqual({ ok: true, value: [{ a: 1, b: 2.5, c: true, d: '007' }] })
  })

  it('rinomina intestazioni vuote e doppie', () => {
    expect(uniqueHeaders(['x', 'x', '', ''])).toEqual(['x', 'x_2', 'colonna3', 'colonna4'])
    expect(readData('x,x,,\n1,2,3,4', 'csv')).toEqual({
      ok: true,
      value: [{ x: '1', x_2: '2', colonna3: '3', colonna4: '4' }],
    })
  })

  it('segnala le righe con più campi dell’intestazione', () => {
    const r = csvToRecords('a,b\n1,2,3', false)
    expect(r).toEqual({ ok: false, error: "riga 2: 3 campi, ma l'intestazione ne ha 2." })
  })

  it('riconosce un campo con a capo tra virgolette', () => {
    expect(readData('a\n"linea1\nlinea2"', 'csv')).toEqual({ ok: true, value: [{ a: 'linea1\nlinea2' }] })
  })

  it('un CSV con solo intestazione dà un elenco vuoto', () => {
    expect(ok(convertData('a,b', 'csv', 'json'))).toBe('[]')
  })
})

describe('YAML', () => {
  it('legge YAML e lo scrive come JSON', () => {
    const out = ok(convertData('nome: Ada\neta: 36\ntags:\n  - a\n  - b', 'yaml', 'json'))
    expect(JSON.parse(out)).toEqual({ nome: 'Ada', eta: 36, tags: ['a', 'b'] })
  })

  it('scrive JSON come YAML', () => {
    expect(ok(convertData('{"a":1}', 'json', 'yaml'))).toContain('a: 1')
  })

  it('segnala YAML non valido e più documenti', () => {
    expect(convertData('a: b: c', 'yaml', 'json').ok).toBe(false)
    expect(convertData('a: 1\n---\nb: 2', 'yaml', 'json')).toEqual({
      ok: false,
      error: 'YAML con più documenti: convertine uno alla volta.',
    })
  })
})

describe('XML → valori', () => {
  it('attributi in @_, figli ripetuti come array, testo ed entità', () => {
    const xml = `<?xml version="1.0"?>
<!-- commento -->
<libri>
  <libro id="1"><titolo>Uno &amp; Due</titolo><anno>2020</anno></libro>
  <libro id="2"><titolo>Tre</titolo></libro>
  <nota/>
</libri>`
    expect(parseXml(xml)).toEqual({
      ok: true,
      value: {
        libri: {
          libro: [
            { '@_id': '1', titolo: 'Uno & Due', anno: '2020' },
            { '@_id': '2', titolo: 'Tre' },
          ],
          nota: '',
        },
      },
    })
  })

  it('testo misto con attributi e sezioni CDATA', () => {
    expect(parseXml('<a x="1">hello</a>')).toEqual({
      ok: true,
      value: { a: { '@_x': '1', '#text': 'hello' } },
    })
    expect(parseXml('<m><![CDATA[1 < 2]]></m>')).toEqual({ ok: true, value: { m: '1 < 2' } })
    expect(parseXml('<a b="1"/>')).toEqual({ ok: true, value: { a: { '@_b': '1' } } })
  })

  it('decodifica le entità numeriche ed esadecimali', () => {
    expect(decodeEntities('&#65;&#x42;&lt;&quot;')).toBe('AB<"')
    expect(parseXml('<t>&#65;&#x42;&lt;</t>')).toEqual({ ok: true, value: { t: 'AB<' } })
  })

  it('segnala tag non chiusi, chiusure sbagliate e più radici', () => {
    expect(parseXml('<a><b></a>')).toEqual({ ok: false, error: 'riga 1: </a> non corrisponde a <b>' })
    expect(parseXml('<a/><b/>').ok).toBe(false)
    expect(parseXml('<a>').ok).toBe(false)
    expect(parseXml('<?xml version="1.0"?>')).toEqual({
      ok: false,
      error: 'XML vuoto: manca l’elemento radice.',
    })
  })
})

describe('valori → XML', () => {
  it('usa la chiave unica come radice e scrive attributi, figli e array', () => {
    const value = {
      libri: {
        libro: [
          { '@_id': '1', titolo: 'Uno & Due' },
          { '@_id': '2', titolo: 'Tre' },
        ],
      },
    }
    expect(toXml(value, 'root')).toEqual({
      ok: true,
      value:
        '<?xml version="1.0" encoding="UTF-8"?><libri><libro id="1"><titolo>Uno &amp; Due</titolo></libro><libro id="2"><titolo>Tre</titolo></libro></libri>',
    })
  })

  it('un array sotto la chiave unica non diventa più radici', () => {
    expect(toXml({ libro: [{ a: 1 }, { a: 2 }] }, 'root')).toEqual({
      ok: true,
      value:
        '<?xml version="1.0" encoding="UTF-8"?><root><libro><a>1</a></libro><libro><a>2</a></libro></root>',
    })
  })

  it('un array di primo livello va dentro la radice come item', () => {
    expect(toXml([1, 2], 'root')).toEqual({
      ok: true,
      value: '<?xml version="1.0" encoding="UTF-8"?><root><item>1</item><item>2</item></root>',
    })
  })

  it('escapa testo e attributi', () => {
    expect(toXml({ a: { '@_t': 'dice "ciao"', '#text': 'x < y' } }, 'root')).toEqual({
      ok: true,
      value: '<?xml version="1.0" encoding="UTF-8"?><a t="dice &quot;ciao&quot;">x &lt; y</a>',
    })
  })

  it('rifiuta nomi non validi per XML', () => {
    expect(toXml({ 'nome completo': 'x' }, 'root')).toEqual({
      ok: false,
      error: 'nome della radice non valido: "nome completo".',
    })
    expect(toXml({ a: { 'b c': 1 } }, 'root')).toEqual({
      ok: false,
      error: 'nome non valido per XML: "b c".',
    })
  })

  it('JSON → XML → JSON restituisce gli stessi dati', () => {
    const value = { persona: { '@_id': '7', nome: 'Ada', hobby: ['a', 'b'] } }
    const xml = toXml(value, 'root')
    expect(xml.ok).toBe(true)
    expect(parseXml(ok(xml))).toEqual({ ok: true, value })
  })
})

describe('conversioni incrociate', () => {
  it('XML → CSV usa l’elenco dentro la radice', () => {
    const xml =
      '<libri><libro><titolo>Uno</titolo><anno>2020</anno></libro><libro><titolo>Due</titolo><anno>2021</anno></libro></libri>'
    expect(ok(convertData(xml, 'xml', 'csv'))).toBe('titolo,anno\r\nUno,2020\r\nDue,2021')
  })

  it('CSV → XML produce un elemento item per riga', () => {
    const xml = ok(convertData('nome,eta\nAda,36', 'csv', 'xml'))
    expect(xml).toContain('<item>')
    expect(xml).toContain('<nome>Ada</nome>')
    expect(xml).toContain('<eta>36</eta>')
  })

  it('YAML → XML → JSON mantiene i valori', () => {
    const xml = ok(convertData('persona:\n  nome: Ada\n  eta: "36"', 'yaml', 'xml'))
    expect(ok(convertData(xml, 'xml', 'json'))).toContain('"nome": "Ada"')
  })

  it('riformatta lo stesso formato', () => {
    expect(ok(convertData('{"a":[1,2]}', 'json', 'json'))).toBe('{\n  "a": [\n    1,\n    2\n  ]\n}')
  })
})

describe('dati di ingresso', () => {
  it('rifiuta testo vuoto', () => {
    expect(convertData('   ', 'json', 'csv')).toEqual({
      ok: false,
      error: 'Incolla o apri un testo da convertire.',
    })
  })

  it('rifiuta testo oltre il limite', () => {
    const big = 'a'.repeat(FORMAT_CONVERT_MAX_CHARS + 1)
    expect(convertData(big, 'csv', 'json').ok).toBe(false)
  })

  it('segnala JSON non valido', () => {
    const r = convertData('{', 'json', 'yaml')
    expect(r.ok).toBe(false)
    expect(!r.ok && r.error.startsWith('JSON non valido')).toBe(true)
  })
})

describe('recordsOf e recordsToCsv', () => {
  it('attraversa gli oggetti con una sola chiave fino all’elenco', () => {
    expect(recordsOf({ nome: 'a' })).toEqual([{ nome: 'a' }])
    expect(recordsOf({ a: { x: 1 } })).toEqual([{ x: 1 }])
    expect(recordsOf({ a: { b: [{ x: 1 }] } })).toEqual([{ x: 1 }])
  })

  it('colonne nell’ordine di prima comparsa, con celle vuote per i campi mancanti', () => {
    expect(recordsToCsv([{ a: 1 }, { b: 2, a: 3 }])).toEqual({ ok: true, value: 'a,b\r\n1,\r\n3,2' })
  })

  it('un elenco vuoto è un errore', () => {
    expect(recordsToCsv([])).toEqual({ ok: false, error: 'Nessun elemento da scrivere in CSV.' })
  })
})
