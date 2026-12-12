import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseReleases } from '../src/shared/releases'

describe('parseReleases', () => {
  it('legge versioni, data e novità', () => {
    const html = `<ol class="releases"><li class="current"><div class="release-head"><h3>Versione 1.1</h3><span class="badge">Corrente</span></div><ul class="changes"><li>Nuovo &amp; <b>bello</b></li></ul></li>
<li><div class="release-head"><h3>Versione 1.0</h3><span class="mist">1 gennaio</span></div><ul class="changes"><li>A</li><li>B</li></ul></li></ol>`
    expect(parseReleases(html)).toEqual([
      { version: '1.1', current: true, date: '', changes: ['Nuovo & bello'] },
      { version: '1.0', current: false, date: '1 gennaio', changes: ['A', 'B'] },
    ])
  })
  it('la versione corrente del sito coincide con package.json', () => {
    const site = parseReleases(readFileSync('siteweb/public/index.html', 'utf8'))
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
    expect(site.find((r) => r.current)?.version).toBe(pkg.version)
  })
})
