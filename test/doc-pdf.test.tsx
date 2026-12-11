import { describe, expect, it } from 'vitest'
import { docToHtml } from '../src/renderer/src/modules/docs/docPdf'

describe('docToHtml', () => {
  it('rende il Markdown, escapa il titolo e sostituisce le immagini', () => {
    const html = docToHtml(
      'A <b> & C',
      '# Titolo\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n![logo](devhub-att:x/y)',
    )
    expect(html).toContain('<title>A &lt;b&gt; &amp; C</title>')
    expect(html).toContain('<table>')
    expect(html).toContain('[immagine: logo]')
    expect(html).not.toContain('<img')
  })
})
