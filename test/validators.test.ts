import { describe, expect, it } from 'vitest'
import { countWords, generateText, LOREM_LIMITS, seededRng } from '../src/shared/lorem'
import {
  type Validation,
  validateHtml,
  validateSql,
  validateXml,
  validateYaml,
} from '../src/shared/validators'

const errors = (v: Validation) => v.issues.filter((i) => i.severity === 'error')

describe('validatore YAML', () => {
  it('accetta YAML valido e lo riformatta', () => {
    const v = validateYaml('a:   1\nlista:\n    - x\n    - y\n')
    expect(v.valid).toBe(true)
    expect(v.formatted).toBe('a: 1\nlista:\n  - x\n  - y\n')
    expect(v.info).toBe('1 documento')
  })

  it('conta più documenti', () => {
    expect(validateYaml('a: 1\n---\nb: 2\n').info).toBe('2 documenti')
  })

  it('segnala errori con riga e colonna', () => {
    const v = validateYaml('a: 1\nb: [1, 2\nc: 3\n')
    expect(v.valid).toBe(false)
    expect(errors(v)[0]?.line).toBeGreaterThanOrEqual(2)
    expect(v.formatted).toBeUndefined()
    const dup = validateYaml('a: 1\na: 2\n')
    expect(dup.valid).toBe(false)
    expect(validateYaml('a:\n\t- x').valid).toBe(false)
  })
})

describe('validatore XML', () => {
  it('accetta XML ben formato e lo indenta', () => {
    const v = validateXml('<?xml version="1.0"?><a x="1"><b>testo</b><c/><!-- n --><d><e>1</e></d></a>')
    expect(v.valid).toBe(true)
    expect(v.formatted).toBe(
      '<?xml version="1.0"?>\n<a x="1">\n  <b>testo</b>\n  <c/>\n  <!-- n -->\n  <d>\n    <e>1</e>\n  </d>\n</a>',
    )
    expect(v.info).toBe('Elemento radice: <a>')
  })

  it('tag non corrispondenti, con riga', () => {
    const v = validateXml('<a>\n  <b>\n  </a>\n')
    expect(v.valid).toBe(false)
    expect(
      errors(v).some((i) => /non corrisponde a <b> aperto a riga 2/.test(i.message) && i.line === 3),
    ).toBe(true)
  })

  it('errori comuni', () => {
    expect(errors(validateXml('<a>')).some((i) => /mai chiuso/.test(i.message))).toBe(true)
    expect(errors(validateXml('<a/><b/>')).some((i) => /Più di un elemento radice/.test(i.message))).toBe(
      true,
    )
    expect(errors(validateXml('<a x=1/>')).length).toBeGreaterThan(0)
    expect(errors(validateXml('<a x="1" x="2"/>')).some((i) => /ripetuto/.test(i.message))).toBe(true)
    expect(errors(validateXml('<a>Tom & Jerry</a>')).some((i) => /&/.test(i.message))).toBe(true)
    expect(errors(validateXml('ciao'))).not.toHaveLength(0)
    expect(errors(validateXml('<a><!-- x </a>'))).not.toHaveLength(0)
    expect(errors(validateXml('<a>1</a>\n<?xml version="1.0"?>')).length).toBeGreaterThan(0)
    expect(validateXml('<a>Tom &amp; Jerry &#233; &lt;</a>').valid).toBe(true)
    expect(validateXml('<a><![CDATA[ 1 < 2 ]]></a>').valid).toBe(true)
  })
})

describe('validatore HTML', () => {
  const page =
    '<!DOCTYPE html><html><head><title>t</title></head><body><p>ciao<br><img src="a.png" alt="a"></p></body></html>'

  it('accetta una pagina corretta', () => {
    const v = validateHtml(page)
    expect(v.valid).toBe(true)
    expect(v.issues).toEqual([])
    expect(v.info).toBe('7 elementi')
  })

  it('segnala tag non chiusi o in disordine', () => {
    const v = validateHtml('<div>\n<span>testo</div>\n')
    expect(v.valid).toBe(false)
    expect(errors(v).some((i) => /<span> mai chiuso/.test(i.message) && i.line === 2)).toBe(true)
    expect(errors(validateHtml('</div>'))[0]?.message).toMatch(/senza apertura/)
    expect(errors(validateHtml('<br></br>'))[0]?.message).toMatch(/non si chiude/)
    expect(errors(validateHtml('<a href="x>t</a>')).length).toBeGreaterThan(0)
  })

  it('tollera le chiusure facoltative (p, li, tr, td…)', () => {
    expect(validateHtml('<ul><li>a<li>b</ul><p>uno<p>due<table><tr><td>1<td>2<tr><td>3</table>').valid).toBe(
      true,
    )
  })

  it('avvisi: id doppi, img senza alt, doctype e title mancanti, & isolata', () => {
    const v = validateHtml('<html><body><div id="x"></div><p id="x">a & b<img src="a"></p></body></html>')
    expect(v.valid).toBe(true)
    const msgs = v.issues.map((i) => i.message).join('|')
    expect(msgs).toMatch(/id «x» duplicato/)
    expect(msgs).toMatch(/senza attributo alt/)
    expect(msgs).toMatch(/DOCTYPE/)
    expect(msgs).toMatch(/<title>/)
    expect(msgs).toMatch(/&amp;/)
  })

  it('il contenuto di script e style non viene letto come tag', () => {
    expect(
      validateHtml('<script>if (a < b && c > d) { x("</div>") }</script><style>a>b{}</style>').issues.filter(
        (i) => i.severity === 'error',
      ),
    ).toEqual([] as never)
  })

  it('maiuscole e minuscole non contano', () => {
    expect(validateHtml('<DIV><P>x</P></DIV>').valid).toBe(true)
  })
})

describe('validatore SQL', () => {
  it('accetta SQL valido e riassume istruzioni e tabelle', async () => {
    const v = await validateSql(
      'SELECT a.id FROM utenti a JOIN ordini o ON o.u = a.id; DELETE FROM log',
      'mysql',
    )
    expect(v.valid).toBe(true)
    expect(v.info).toContain('2 istruzioni')
    expect(v.info).toContain('SELECT, DELETE')
    expect(v.info).toMatch(/utenti.*ordini|ordini.*utenti/)
  })

  it('segnala la posizione dell’errore', async () => {
    const v = await validateSql('SELECT *\nFROM t\nWHERE', 'postgresql')
    expect(v.valid).toBe(false)
    expect(v.issues[0]?.line).toBe(3)
    expect(v.issues[0]?.message).toMatch(/PostgreSQL/)
  })

  it('il dialetto conta', async () => {
    expect((await validateSql('SELECT TOP 5 * FROM t', 'transactsql')).valid).toBe(true)
    expect((await validateSql('SELECT TOP 5 * FROM t', 'postgresql')).valid).toBe(false)
  })
})

describe('generatore di testo', () => {
  it('parole: esattamente N, comincia con Lorem ipsum', () => {
    const t = generateText({ unit: 'words', count: 25, rng: seededRng(1) })
    expect(t.replace(/\.$/, '').split(' ')).toHaveLength(25)
    expect(t.startsWith('Lorem ipsum dolor sit amet')).toBe(true)
    expect(
      generateText({ unit: 'words', count: 3, classicStart: false, rng: seededRng(1) }).startsWith('Lorem'),
    ).toBe(false)
    expect(generateText({ unit: 'words', count: 2, rng: seededRng(1) })).toBe('Lorem ipsum.')
  })

  it('frasi e paragrafi, in testo e in HTML', () => {
    const s = generateText({ unit: 'sentences', count: 4, rng: seededRng(2) })
    expect(s.match(/\./g)).toHaveLength(4)
    const p = generateText({ unit: 'paragraphs', count: 3, rng: seededRng(3) })
    expect(p.split('\n\n')).toHaveLength(3)
    const h = generateText({ unit: 'paragraphs', count: 2, format: 'html', rng: seededRng(3) })
    expect(h.split('\n').every((l) => l.startsWith('<p>') && l.endsWith('</p>'))).toBe(true)
  })

  it('è ripetibile con lo stesso seme, cambia con un altro', () => {
    const a = generateText({ unit: 'paragraphs', count: 2, rng: seededRng(7) })
    expect(generateText({ unit: 'paragraphs', count: 2, rng: seededRng(7) })).toBe(a)
    expect(generateText({ unit: 'paragraphs', count: 2, rng: seededRng(8) })).not.toBe(a)
  })

  it('italiano, limiti e valori strani', () => {
    expect(generateText({ unit: 'words', count: 4, language: 'italian', rng: seededRng(1) })).toBe(
      'Il lavoro di squadra.',
    )
    expect(countWords(generateText({ unit: 'words', count: 999999 }))).toBe(LOREM_LIMITS.words)
    expect(countWords(generateText({ unit: 'words', count: 0 }))).toBe(1)
    expect(countWords(generateText({ unit: 'words', count: Number.NaN }))).toBe(1)
  })
})
