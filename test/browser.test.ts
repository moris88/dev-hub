import { describe, expect, it } from 'vitest'
import {
  httpError,
  isWebUrl,
  loadErrorMessage,
  nextActiveTab,
  normalizeBrowserSite,
  normalizeUrl,
  parseBounds,
  siteError,
  siteIdFromNav,
  siteNavId,
  tabLabel,
} from '../src/shared/browser'
import {
  addVisit,
  bookmarkFor,
  groupByDay,
  normalizeHistory,
  searchHistory,
  setVisitTitle,
} from '../src/shared/browser-history'
import { normalizeSidebar, parseSidebarPrefs } from '../src/shared/sidebar'

describe('browser: indirizzi', () => {
  it('accetta solo http e https', () => {
    expect(isWebUrl('https://example.com')).toBe(true)
    expect(isWebUrl('http://localhost:3000')).toBe(true)
    expect(isWebUrl('file:///C:/x')).toBe(false)
    expect(isWebUrl('javascript:alert(1)')).toBe(false)
    expect(isWebUrl('data:text/html,x')).toBe(false)
  })

  it('completa gli indirizzi scritti a mano', () => {
    expect(normalizeUrl('example.com')).toBe('https://example.com/')
    expect(normalizeUrl(' github.com/foo ')).toBe('https://github.com/foo')
    expect(normalizeUrl('localhost:5173')).toBe('http://localhost:5173/')
    expect(normalizeUrl('http://a.it/x?y=1')).toBe('http://a.it/x?y=1')
  })

  it('rifiuta testo, spazi e protocolli diversi', () => {
    expect(normalizeUrl('')).toBeNull()
    expect(normalizeUrl('ciao')).toBeNull()
    expect(normalizeUrl('due parole.it')).toBeNull()
    expect(normalizeUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeUrl('mailto:a@b.it')).toBeNull()
    expect(normalizeUrl('ftp://a.it')).toBeNull()
  })
})

describe('browser: siti fissati', () => {
  it('normalizza e usa l’host come nome', () => {
    const s = normalizeBrowserSite({
      id: 'a',
      url: 'https://www.zoho.com/crm',
      name: '  ',
    })
    expect(s.name).toBe('zoho.com')
    expect(normalizeBrowserSite({ id: 'b', url: 'file:///x' }).url).toBe('')
  })

  it('valida prima di salvare', () => {
    expect(siteError({ name: 'X', url: 'https://a.it' })).toBeNull()
    expect(siteError({ name: 'X', url: 'nope' })).toMatch(/non valido/)
  })

  it('converte gli id della sidebar', () => {
    expect(siteIdFromNav(siteNavId('abc'))).toBe('abc')
    expect(siteIdFromNav('git')).toBeNull()
    expect(siteIdFromNav('site:')).toBeNull()
  })
})

describe('browser: schede e bordi', () => {
  it('sceglie la scheda dopo la chiusura', () => {
    expect(nextActiveTab(['a', 'b', 'c'], 'b', 'b')).toBe('c')
    expect(nextActiveTab(['a', 'b', 'c'], 'c', 'c')).toBe('b')
    expect(nextActiveTab(['a'], 'a', 'a')).toBeNull()
    expect(nextActiveTab(['a', 'b'], 'a', 'b')).toBe('b')
  })

  it('valida i bordi', () => {
    expect(parseBounds({ x: 1.4, y: -2, width: 100.6, height: 50 })).toEqual({
      x: 1,
      y: 0,
      width: 101,
      height: 50,
    })
    expect(parseBounds({ x: 1, y: 2, width: Number.NaN, height: 1 })).toBeNull()
    expect(parseBounds(null)).toBeNull()
  })

  it('etichetta della scheda', () => {
    expect(tabLabel({ title: '', url: 'https://www.a.it/x' })).toBe('a.it')
    expect(tabLabel({ title: 'Ciao', url: '' })).toBe('Ciao')
  })
})

describe('sidebar con sezioni dinamiche', () => {
  it('conserva gli id sconosciuti finché non si normalizza', () => {
    const raw = parseSidebarPrefs({
      order: ['site:x', 'git', 3],
      hidden: ['site:y'],
    })
    expect(raw).toEqual({ order: ['site:x', 'git'], hidden: ['site:y'] })
    const p = normalizeSidebar(raw, ['dashboard', 'git', 'site:x', 'site:z', 'settings'])
    expect(p.order).toEqual(['site:x', 'git', 'site:z'])
  })
})

describe('browser: errori di caricamento', () => {
  it('spiega gli errori di rete e ignora le navigazioni annullate', () => {
    expect(loadErrorMessage(-105, 'ERR_NAME_NOT_RESOLVED')?.message).toMatch(/non esiste o è scritto male/)
    expect(loadErrorMessage(-3, 'ERR_ABORTED')).toBeNull()
    expect(loadErrorMessage(-999, 'ERR_X')?.message).toMatch(/ERR_X -999/)
  })

  it('crea le pagine di errore HTTP solo da 400 a 599', () => {
    expect(httpError(404, 'Not Found')).toMatchObject({
      kind: 'http',
      code: 404,
      title: 'Pagina non trovata',
    })
    expect(httpError(418, "I'm a teapot")?.title).toBe("I'm a teapot")
    expect(httpError(599, '')?.title).toBe('Errore del server')
    expect(httpError(200, 'OK')).toBeNull()
    expect(httpError(304, '')).toBeNull()
  })
})

describe('browser: cronologia e preferiti', () => {
  const now = new Date('2026-12-09T12:00:00Z')
  it('una voce per indirizzo, la più recente in cima', () => {
    let h = addVisit([], { url: 'https://a.it/', title: 'A' }, '1', new Date('2026-12-09T10:00:00Z'))
    h = addVisit(h, { url: 'https://b.it/', title: 'B' }, '2', new Date('2026-12-09T11:00:00Z'))
    h = addVisit(h, { url: 'https://a.it/', title: '' }, '3', now)
    expect(h.map((e) => e.id)).toEqual(['1', '2'])
    expect(h[0]?.title).toBe('A')
    expect(addVisit(h, { url: 'file:///x', title: '' }, '4', now)).toBe(h)
  })

  it('normalizza, sfoltisce e cerca', () => {
    const raw = [
      {
        id: 'a',
        url: 'https://a.it/',
        title: 'Alfa',
        visitedAt: '2026-12-08T10:00:00Z',
      },
      {
        id: 'b',
        url: 'https://b.it/',
        title: 'Beta',
        visitedAt: '2026-01-01T10:00:00Z',
      },
      {
        id: 'c',
        url: 'javascript:1',
        title: 'x',
        visitedAt: '2026-12-08T10:00:00Z',
      },
      'rotto',
    ]
    const h = normalizeHistory(raw, now)
    expect(h.map((e) => e.id)).toEqual(['a'])
    expect(searchHistory(h, 'ALF')).toHaveLength(1)
    expect(searchHistory(h, 'zzz')).toHaveLength(0)
    expect(setVisitTitle(h, 'https://a.it/', 'Nuovo')[0]?.title).toBe('Nuovo')
  })

  it('raggruppa per giorno e trova il preferito', () => {
    const h = normalizeHistory(
      [
        {
          id: 'a',
          url: 'https://a.it/',
          title: '',
          visitedAt: '2026-12-09T10:00:00',
        },
        {
          id: 'b',
          url: 'https://b.it/',
          title: '',
          visitedAt: '2026-12-09T09:00:00',
        },
        {
          id: 'c',
          url: 'https://c.it/',
          title: '',
          visitedAt: '2026-12-07T09:00:00',
        },
      ],
      now,
    )
    expect(groupByDay(h).map((g) => [g.day, g.items.length])).toEqual([
      ['2026-12-09', 2],
      ['2026-12-07', 1],
    ])
    expect(bookmarkFor([{ url: 'https://a.it/' }], 'https://a.it/')).toBeDefined()
  })
})

describe('parseBarCommand', () => {
  it('riconosce /search e /ai, il resto è un indirizzo', async () => {
    const { parseBarCommand } = await import('../src/shared/browser')
    expect(parseBarCommand('/search react hooks')).toEqual({
      kind: 'search',
      url: 'https://www.google.com/search?q=react%20hooks',
    })
    expect(parseBarCommand('  /AI cosa devo fare oggi? ')).toEqual({
      kind: 'ai',
      question: 'cosa devo fare oggi?',
    })
    expect(parseBarCommand('/search')).toEqual({
      kind: 'empty',
      command: 'search',
    })
    expect(parseBarCommand('/searchx')).toEqual({
      kind: 'url',
      text: '/searchx',
    })
    expect(parseBarCommand('example.com')).toEqual({
      kind: 'url',
      text: 'example.com',
    })
  })
})

describe('googleSearchUrl', () => {
  it('costruisce l’URL di ricerca e rifiuta la ricerca vuota', async () => {
    const { googleSearchUrl } = await import('../src/shared/browser')
    expect(googleSearchUrl('  react hooks ')).toBe('https://www.google.com/search?q=react%20hooks')
    expect(googleSearchUrl('a&b=c')).toBe('https://www.google.com/search?q=a%26b%3Dc')
    expect(googleSearchUrl('   ')).toBeNull()
  })
})
