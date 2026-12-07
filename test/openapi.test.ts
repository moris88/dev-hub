import { describe, expect, it } from 'vitest'
import { newApiCollection, newApiRequest } from '../src/shared/factories'
import {
  aiDigest,
  apiDocsPrompt,
  buildOpenApi,
  inferSchema,
  normalizeAiOps,
  normalizeDocNotes,
  redactExample,
  splitTarget,
} from '../src/shared/openapi'
import type { ApiCollection, KeyValue } from '../src/shared/types'

const kv = (key: string, value: string, enabled = true): KeyValue => ({ id: key, key, value, enabled })
const col = (over: Partial<ApiCollection> = {}): ApiCollection =>
  newApiCollection({ id: 'c1', name: 'Ordini', baseUrl: 'https://api.shop.test/v1', ...over })

describe('percorso delle richieste', () => {
  it('usa {{baseUrl}} e converte i segnaposto di percorso in {param}', () => {
    const t = splitTarget('{{baseUrl}}/users/:id/orders/{{orderId}}?x=1', [col()], 'c1')
    expect(t.server).toEqual({ url: 'https://api.shop.test/v1' })
    expect(t.path).toBe('/users/{id}/orders/{orderId}')
    expect(t.pathNames).toEqual(['id', 'orderId'])
  })

  it('riconosce l URL assoluto che inizia con la base della collezione', () => {
    const t = splitTarget('https://api.shop.test/v1/items', [col()], 'c1')
    expect(t.server?.url).toBe('https://api.shop.test/v1')
    expect(t.path).toBe('/items')
  })

  it('senza collezione l origine resta nell URL assoluto', () => {
    const t = splitTarget('https://other.test:8443/a/b/', [], null)
    expect(t.server?.url).toBe('https://other.test:8443')
    expect(t.path).toBe('/a/b')
  })
})

describe('schema ed esempi', () => {
  it('inferisce tipi da un valore JSON', () => {
    expect(inferSchema({ a: 1, b: [true], c: 'x', d: null, e: 1.5 })).toEqual({
      type: 'object',
      properties: {
        a: { type: 'integer' },
        b: { type: 'array', items: { type: 'boolean' } },
        c: { type: 'string' },
        d: { type: 'null' },
        e: { type: 'number' },
      },
    })
  })

  it('redige i valori di chiavi sensibili e rende visibili i segnaposto', () => {
    expect(
      redactExample({ user: 'ada', password: 'hunter2', nested: { apiKey: 'K', ref: '{{userId}}' } }),
    ).toEqual({
      user: 'ada',
      password: '***',
      nested: { apiKey: '***', ref: '<userId>' },
    })
  })
})

describe('buildOpenApi', () => {
  const orders = newApiRequest({
    id: 'r1',
    title: 'Crea ordine',
    method: 'POST',
    collectionId: 'c1',
    url: '{{baseUrl}}/users/:userId/orders',
    pathVars: [kv('userId', '42')],
    params: [kv('notify', 'true'), kv('apikey', 'SECRET-QS')],
    headers: [
      kv('X-Tenant', 'acme'),
      kv('X-Api-Key', 'SECRET-HDR'),
      kv('Authorization', 'Bearer SECRET-AUTH'),
    ],
    bodyType: 'json',
    body: '{"item":"libro","qty":2,"password":"SECRET-BODY"}',
    auth: { type: 'bearer', token: 'SECRET-TOKEN', username: '', password: '' },
  })
  const list = newApiRequest({ id: 'r2', title: 'Lista', url: 'https://free.test/ping', collectionId: null })

  it('genera un documento 3.1 con server, tag e operazioni', () => {
    const { document, warnings } = buildOpenApi({
      title: 'Shop',
      version: '2.0.0',
      collections: [col()],
      requests: [orders, list],
    })
    expect(document.openapi).toBe('3.1.0')
    expect(document.servers).toEqual([{ url: 'https://api.shop.test/v1' }])
    const paths = document.paths as Record<string, Record<string, Record<string, unknown>>>
    expect(Object.keys(paths).sort()).toEqual(['/ping', '/users/{userId}/orders'])
    const post = paths['/users/{userId}/orders']?.post as Record<string, unknown>
    expect(post.tags).toEqual(['Ordini'])
    expect(post.summary).toBe('Crea ordine')
    expect(paths['/ping']?.get).toMatchObject({
      tags: ['Non assegnate'],
      servers: [{ url: 'https://free.test' }],
    })
    expect(warnings).toEqual([])
  })

  it('non porta nel documento nessun valore segreto', () => {
    const { document } = buildOpenApi({
      title: 'Shop',
      version: '1',
      collections: [col()],
      requests: [orders],
    })
    const text = JSON.stringify(document)
    for (const secret of ['SECRET-QS', 'SECRET-HDR', 'SECRET-AUTH', 'SECRET-BODY', 'SECRET-TOKEN'])
      expect(text).not.toContain(secret)
    expect(text).toContain('"password":"***"')
  })

  it('documenta parametri, header e schemi di sicurezza senza duplicare Authorization', () => {
    const { document } = buildOpenApi({
      title: 'Shop',
      version: '1',
      collections: [col()],
      requests: [orders],
    })
    const op = (document.paths as Record<string, Record<string, Record<string, unknown>>>)[
      '/users/{userId}/orders'
    ]?.post as Record<string, unknown>
    const params = op.parameters as { name: string; in: string; example?: string }[]
    expect(params.find((p) => p.name === 'userId')).toMatchObject({ in: 'path', example: '42' })
    expect(params.find((p) => p.name === 'notify')).toMatchObject({ in: 'query', example: 'true' })
    expect(params.find((p) => p.name === 'apikey')?.example).toBeUndefined()
    expect(params.find((p) => p.name === 'X-Tenant')).toMatchObject({ in: 'header', example: 'acme' })
    expect(params.find((p) => p.name === 'Authorization')).toBeUndefined()
    expect(op.security).toEqual([{ bearerAuth: [], 'apiKey_X-Api-Key': [] }])
    expect(document.components).toEqual({
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer' },
        'apiKey_X-Api-Key': { type: 'apiKey', in: 'header', name: 'X-Api-Key' },
      },
    })
  })

  it('usa l ultima risposta come esempio, se presente', () => {
    const { document } = buildOpenApi({
      title: 'Shop',
      version: '1',
      collections: [col()],
      requests: [orders],
      responses: { r1: { status: 201, contentType: 'application/json', body: '{"id":7,"token":"T"}' } },
    })
    const op = (document.paths as Record<string, Record<string, Record<string, unknown>>>)[
      '/users/{userId}/orders'
    ]?.post as Record<string, unknown>
    const responses = op.responses as Record<string, { content: Record<string, { example: unknown }> }>
    expect(Object.keys(responses)).toEqual(['201'])
    expect(responses['201']?.content['application/json']?.example).toEqual({ id: 7, token: '***' })
  })

  it('segnala richieste duplicate (stesso metodo e percorso) e body JSON non valido', () => {
    const bad = newApiRequest({
      id: 'r3',
      title: 'Rotto',
      method: 'POST',
      url: 'https://x.test/a',
      bodyType: 'json',
      body: '{',
    })
    const dup = newApiRequest({ id: 'r4', title: 'Copia', method: 'POST', url: 'https://x.test/a' })
    const { warnings } = buildOpenApi({ title: 'T', version: '1', collections: [], requests: [bad, dup] })
    expect(warnings.some((w) => w.includes('JSON non è valido'))).toBe(true)
    expect(warnings.some((w) => w.includes('saltata'))).toBe(true)
  })

  it('senza server noto lo segnala e usa un server relativo', () => {
    const rel = newApiRequest({ id: 'r5', title: 'Relativa', url: '{{host}}/x' })
    const { document, warnings } = buildOpenApi({
      title: 'T',
      version: '1',
      collections: [],
      requests: [rel],
    })
    expect(document.servers).toEqual([{ url: '/' }])
    expect(warnings[0]).toContain('URL di base non nota')
  })
})

describe('testi dell AI', () => {
  it('il riepilogo per l AI contiene nomi, mai valori o campi sensibili', () => {
    const r = newApiRequest({
      id: 'r1',
      method: 'POST',
      url: '{{baseUrl}}/login',
      params: [kv('token', 'SECRET-Q')],
      headers: [kv('Authorization', 'Bearer SECRET-A'), kv('X-Trace', 'abc')],
      bodyType: 'json',
      body: '{"email":"a@b.it","password":"SECRET-B"}',
    })
    const digest = aiDigest([r], [])
    const json = JSON.stringify(digest)
    expect(json).not.toContain('SECRET')
    expect(json).not.toContain('a@b.it')
    expect(digest[0]).toMatchObject({ id: 'r1', path: '/login', headers: ['X-Trace'], body: ['email'] })
    expect(apiDocsPrompt(digest)).toContain('POST /login')
  })

  it('accetta solo id ben formati e note per id noti, con lunghezze limitate', () => {
    expect(normalizeAiOps([{ id: 'ok-1', method: 'GET', path: '/a' }, { id: 'no good' }, 'x'])).toHaveLength(
      1,
    )
    const notes = normalizeDocNotes(
      {
        operations: [
          { id: 'ok-1', summary: 'Riepilogo', description: 'Descrizione', tag: 'Ordini' },
          { id: 'sconosciuto', summary: 'x' },
        ],
      },
      new Set(['ok-1']),
    )
    expect(Object.keys(notes)).toEqual(['ok-1'])
    expect(notes['ok-1']).toEqual({ summary: 'Riepilogo', description: 'Descrizione', tag: 'Ordini' })
  })

  it('una risposta dell AI con testi molto lunghi viene tagliata', () => {
    const notes = normalizeDocNotes({ operations: [{ id: 'a', summary: 'x'.repeat(500) }] }, new Set(['a']))
    expect(notes.a?.summary?.length).toBe(120)
  })
})
