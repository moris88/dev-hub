import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  checkApiKey,
  compileRoute,
  findMock,
  matchRoute,
  normalizeMock,
  parseTrigger,
  resolveReply,
  routeFromRequest,
  validateMock,
} from '../src/shared/api-mock'
import { newApiRequest } from '../src/shared/factories'
import type { ApiMock, MockRoute } from '../src/shared/types'

const route = (over: Partial<MockRoute> = {}): MockRoute => ({
  id: 'r',
  enabled: true,
  method: 'GET',
  path: '/users/:id',
  status: 200,
  contentType: 'application/json',
  headers: [],
  body: '{"ok":true}',
  delayMs: 0,
  errors: [{ id: 'e', status: 503, contentType: 'application/json', body: '{"err":1}' }],
  ...over,
})

const mock = (over: Partial<ApiMock> = {}): ApiMock =>
  normalizeMock({
    id: 'm1',
    name: 'Ordini',
    collectionId: 'c1',
    slug: 'ordini',
    cors: false,
    apiKey: { enabled: false, header: 'X-API-Key', value: '' },
    routes: [route()],
    ...over,
  })

describe('percorsi del mock', () => {
  it('compila i parametri in stile express', () => {
    const { pattern, names } = compileRoute('/users/:id/orders/:oid')
    expect(names).toEqual(['id', 'oid'])
    expect(pattern.test('/users/7/orders/9')).toBe(true)
    expect(pattern.test('/users/7/orders')).toBe(false)
  })

  it('trova la route per metodo e percorso e decodifica i parametri', () => {
    const hit = matchRoute([route()], 'GET', '/users/Ada%20L')
    expect(hit?.params).toEqual({ id: 'Ada L' })
    expect(matchRoute([route()], 'POST', '/users/7')).toBeNull()
  })

  it('ignora le route disattivate', () => {
    expect(matchRoute([route({ enabled: false })], 'GET', '/users/7')).toBeNull()
  })

  it('riconosce il mock dal primo segmento, senza confondere prefissi simili', () => {
    const mocks = [mock({ slug: 'ordini' }), mock({ id: 'm2', collectionId: 'c2', slug: 'ordini-v2' })]
    expect(findMock(mocks, '/ordini/users/1')?.rest).toBe('/users/1')
    expect(findMock(mocks, '/ordini-v2/x')?.mock.slug).toBe('ordini-v2')
    expect(findMock(mocks, '/altro')).toBeNull()
  })
})

describe('API key, errori e risposta', () => {
  it('con API key attiva l header deve corrispondere esattamente', () => {
    const m = mock({ apiKey: { enabled: true, header: 'X-API-Key', value: 'S3' } })
    expect(checkApiKey(m, { 'x-api-key': 'S3' })).toBe(true)
    expect(checkApiKey(m, { 'x-api-key': 'altra' })).toBe(false)
    expect(checkApiKey(m, {})).toBe(false)
    expect(checkApiKey(mock(), {})).toBe(true)
  })

  it('l errore si sceglie con mock_error o con l header X-Mock-Error', () => {
    expect(parseTrigger(new URLSearchParams('mock_error=503'), {})).toBe(503)
    expect(parseTrigger(new URLSearchParams(), { 'x-mock-error': '404' })).toBe(404)
    expect(parseTrigger(new URLSearchParams('mock_error=abc'), {})).toBeNull()
    expect(parseTrigger(new URLSearchParams('mock_error=99'), {})).toBeNull()
  })

  it('senza errore richiesto o senza quell errore torna la risposta normale', () => {
    expect(resolveReply(route(), 503).error).toBe(true)
    expect(resolveReply(route(), 500)).toMatchObject({ status: 200, error: false, body: '{"ok":true}' })
    expect(resolveReply(route(), null).error).toBe(false)
  })

  it('le intestazioni della route si inviano solo se attive', () => {
    const r = route({
      headers: [
        { id: 'a', key: 'X-Versione', value: '2', enabled: true },
        { id: 'b', key: 'X-Off', value: '1', enabled: false },
      ],
    })
    expect(resolveReply(r, null).headers).toEqual([['X-Versione', '2']])
  })
})

describe('validazione', () => {
  it('controlla indirizzo unico, una collezione per mock, API key e route duplicate', () => {
    const other = mock({ id: 'm2', collectionId: 'c2', slug: 'altro' })
    expect(validateMock(mock(), [other])).toBeNull()
    expect(validateMock(mock({ slug: 'altro' }), [other])).toContain('già usato')
    expect(validateMock(mock({ collectionId: 'c2' }), [other])).toContain('ha già un mock')
    expect(validateMock(mock({ slug: 'Non Valido' }), [])).toContain('lettere minuscole')
    expect(validateMock(mock({ apiKey: { enabled: true, header: 'X-API-Key', value: ' ' } }), [])).toContain(
      'valore della API key',
    )
    expect(validateMock(mock({ routes: [route(), route({ id: 'x' })] }), [])).toContain('Route duplicata')
    expect(validateMock(mock({ routes: [route({ path: 'senza-slash' })] }), [])).toContain(
      'deve iniziare con /',
    )
  })

  it('una route nata da una richiesta salvata usa il percorso express e la risposta salvata', () => {
    const req = newApiRequest({ method: 'GET', url: 'https://api.test/users/:id' })
    const r = routeFromRequest(req, [], {
      id: 'r1',
      status: 201,
      statusText: '',
      contentType: 'application/json',
      body: '{"a":1}',
      truncated: false,
      updatedAt: '',
    })
    expect(r.path).toBe('/users/:id')
    expect(r.status).toBe(201)
    expect(r.body).toBe('{"a":1}')
    expect(routeFromRequest(req, [], undefined).status).toBe(200)
  })
})

// Test di integrazione: server vero su 127.0.0.1, con storage simulato.
const storedMocks: ApiMock[] = []
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({ listApiMocks: async () => storedMocks }),
}))

describe('server dei mock (HTTP reale)', () => {
  let start: (port: number) => Promise<unknown>
  let stop: () => Promise<unknown>
  const port = 46_000 + Math.floor(Math.random() * 1000)

  beforeAll(async () => {
    storedMocks.push(
      mock({
        cors: true,
        apiKey: { enabled: true, header: 'X-API-Key', value: 'segreta' },
        routes: [
          route({ path: '/utenti/:id', body: '{"id":"x"}' }),
          route({ id: 'p', method: 'POST', path: '/ordini', status: 201, body: '{"creato":true}' }),
        ],
      }),
    )
    const mod = await import('../src/main/services/api-mock')
    start = mod.startMockServer as unknown as (p: number) => Promise<unknown>
    stop = mod.stopMockServer
    await start(port)
  })

  afterAll(async () => {
    await stop()
  })

  it('risponde con la route, con i parametri e l intestazione CORS', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/ordini/utenti/7`, {
      headers: { 'X-API-Key': 'segreta' },
    })
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('{"id":"x"}')
    expect(res.headers.get('access-control-allow-origin')).toBe('*')
  })

  it('senza API key o con chiave errata risponde 401', async () => {
    expect((await fetch(`http://127.0.0.1:${port}/ordini/utenti/7`)).status).toBe(401)
    expect(
      (await fetch(`http://127.0.0.1:${port}/ordini/utenti/7`, { headers: { 'X-API-Key': 'no' } })).status,
    ).toBe(401)
  })

  it('mostra l errore richiesto con ?mock_error e risponde al preflight CORS', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/ordini/utenti/7?mock_error=503`, {
      headers: { 'X-API-Key': 'segreta' },
    })
    expect(res.status).toBe(503)
    const pre = await fetch(`http://127.0.0.1:${port}/ordini/utenti/7`, { method: 'OPTIONS' })
    expect(pre.status).toBe(204)
  })

  it('percorsi sconosciuti e metodi non previsti danno 404', async () => {
    expect(
      (await fetch(`http://127.0.0.1:${port}/ordini/nope`, { headers: { 'X-API-Key': 'segreta' } })).status,
    ).toBe(404)
    expect((await fetch(`http://127.0.0.1:${port}/altro/x`)).status).toBe(404)
  })

  it('registra le richieste ricevute', async () => {
    const mod = await import('../src/main/services/api-mock')
    const state = mod.mockServerState()
    expect(state.running).toBe(true)
    expect(state.log.length).toBeGreaterThan(0)
    expect(state.log.some((entry) => entry.mock === 'Ordini')).toBe(true)
  })

  it('ogni voce indica il mock, la query, la route e la durata', async () => {
    await fetch(`http://127.0.0.1:${port}/ordini/utenti/9?x=1`, { headers: { 'X-API-Key': 'segreta' } })
    const mod = await import('../src/main/services/api-mock')
    const entry = mod.mockServerState().log.find((e) => e.query === '?x=1')
    expect(entry?.mockId).toBe('m1')
    expect(entry?.route).toBe('/utenti/:id')
    expect(typeof entry?.ms).toBe('number')
  })

  it('il registro si svuota', async () => {
    const mod = await import('../src/main/services/api-mock')
    expect(mod.clearMockLog().log).toEqual([])
  })
})
