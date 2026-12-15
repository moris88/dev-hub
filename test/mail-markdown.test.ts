import { describe, expect, it } from 'vitest'
import { htmlToMarkdown } from '../src/main/services/mail-markdown'
import { newDoc } from '../src/shared/factories'
import { classifyFiles } from '../src/shared/stored-files'

describe('email da HTML a Markdown', () => {
  it('converte titoli, grassetto, elenchi e link, e toglie stili e script', () => {
    const md = htmlToMarkdown(
      '<style>p{color:red}</style><script>x()</script><h2>Ciao</h2><p>Testo <b>forte</b> e <a href="https://x.it">link</a></p><ul><li>uno</li><li>due</li></ul>',
      new Map(),
    )
    expect(md).toContain('## Ciao')
    expect(md).toContain('**forte**')
    expect(md).toContain('[link](https://x.it)')
    expect(md).toMatch(/-\s+uno/)
    expect(md).not.toContain('color:red')
    expect(md).not.toContain('x()')
  })

  it('le immagini incorporate puntano agli allegati, le remote diventano link, le altre testo', () => {
    const md = htmlToMarkdown(
      '<img src="cid:logo@x" alt="Logo"><img src="https://t.it/p.gif" alt="pixel"><img src="cid:assente" alt="Manca"><img src="data:image/png;base64,AA">',
      new Map([['logo@x', 'devhub-att:m1/a1']]),
    )
    expect(md).toContain('![Logo](devhub-att:m1/a1)')
    expect(md).toContain('[immagine esterna: pixel](https://t.it/p.gif)')
    expect(md).not.toContain('![pixel]')
    expect(md).toContain('[immagine: Manca]')
    expect(md).not.toContain('data:image')
  })
})

describe('allegati dei documenti nella sezione Allegati', () => {
  it('un file elencato dal documento è «Documenti», altrimenti non collegato', () => {
    const doc = newDoc({
      id: 'd1',
      title: 'Guida',
      attachments: [{ id: 'f1', name: 'schema.png', mime: 'image/png', size: 1, addedAt: '' }],
    })
    const file = (id: string) => ({
      id,
      name: `${id}.png`,
      mime: 'image/png',
      size: 1,
      addedAt: '',
      ownerId: 'd1',
    })
    const [a, b] = classifyFiles([file('f1'), file('f2')], {
      tasks: [],
      notes: [],
      estimates: [],
      docs: [doc],
    })
    expect(a).toMatchObject({
      source: 'doc',
      owner: 'Guida',
      name: 'schema.png',
    })
    expect(b?.source).toBe('orphan')
  })
})

describe('email: immagini non scaricate', () => {
  it('con le immagini spente le incorporate diventano un segnaposto, quelle già salvate restano collegate', () => {
    const html = '<img src="cid:nuova" alt="Nuova"><img src="cid:salvata" alt="Salvata">'
    const md = htmlToMarkdown(html, new Map([['salvata', 'devhub-att:m1/a2']]), false)
    expect(md).toContain('[immagine non scaricata: Nuova]')
    expect(md).toContain('![Salvata](devhub-att:m1/a2)')
    expect(md).not.toContain('![Nuova]')
  })
})
