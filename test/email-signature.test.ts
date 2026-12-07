import { describe, expect, it } from 'vitest'
import { composeHtml, DEFAULT_SIGNATURE_HTML, escapeHtml } from '../src/shared/email/signature'

describe('firma email', () => {
  it('escapa il testo e mantiene i a capo', () => {
    expect(escapeHtml('<b>"A" & \'B\'</b>')).toBe('&lt;b&gt;&quot;A&quot; &amp; &#39;B&#39;&lt;/b&gt;')
    const html = composeHtml('riga 1\nriga <2>', DEFAULT_SIGNATURE_HTML)
    expect(html).toContain('<div>riga 1<br>riga &lt;2&gt;</div>')
    expect(html?.endsWith(DEFAULT_SIGNATURE_HTML)).toBe(true)
  })

  it('senza firma non produce HTML', () => {
    expect(composeHtml('ciao', '   ')).toBeNull()
  })
})
