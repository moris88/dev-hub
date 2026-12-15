import { describe, expect, it } from 'vitest'
import { DEFAULT_SITE_ICON, normalizeSiteIcon, SITE_ICONS, searchSiteIcons } from '../src/shared/site-icons'

describe('icone dei siti fissati', () => {
  it('accetta solo icone del catalogo, altrimenti quella predefinita', () => {
    expect(normalizeSiteIcon('Code')).toBe('Code')
    expect(normalizeSiteIcon('NonEsiste')).toBe(DEFAULT_SITE_ICON)
    expect(normalizeSiteIcon(undefined)).toBe(DEFAULT_SITE_ICON)
  })

  it('il catalogo non ha nomi ripetuti', () => {
    const names = SITE_ICONS.map((i) => i.name)
    expect(new Set(names).size).toBe(names.length)
  })

  it('la ricerca trova per nome e per parola chiave in italiano', () => {
    expect(searchSiteIcons('soldi').map((i) => i.name)).toContain('Coins')
    expect(searchSiteIcons('HOME').map((i) => i.name)).toContain('Home')
    expect(searchSiteIcons('zzzz-nessuna')).toEqual([])
    expect(searchSiteIcons('')).toHaveLength(SITE_ICONS.length)
  })
})
