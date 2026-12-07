import { describe, expect, it } from 'vitest'
import { buildRequestUrl, normalizeApiRequest } from '../src/shared/api'
import {
  assertResolved,
  collectionError,
  findPlaceholders,
  normalizeCollection,
  normalizeEnvironment,
  prepareRequest,
  requestPlaceholders,
  resolveRequest,
  substitute,
  unresolvedPlaceholders,
  variableMap,
  variablesError,
} from '../src/shared/api-collections'
import { newApiCollection, newApiRequest } from '../src/shared/factories'

const kv = (key: string, value: string, enabled = true) => ({ id: key, key, value, enabled })

describe('segnaposto {{nome}}', () => {
  it('trova i nomi senza doppioni e tollera gli spazi interni', () => {
    expect(findPlaceholders('{{ base }}/x/{{id}}?a={{id}}&b={{token-1}}')).toEqual(['base', 'id', 'token-1'])
  })

  it('sostituisce i valori noti e segnala quelli mancanti', () => {
    const r = substitute('{{base}}/{{nope}}', { base: 'https://api.x' })
    expect(r.text).toBe('https://api.x/{{nope}}')
    expect(r.missing).toEqual(['nope'])
  })

  it('non interpreta come segnaposto il valore già sostituito', () => {
    expect(substitute('{{a}}', { a: '{{b}}' }).text).toBe('{{b}}')
  })

  it('assertResolved lancia un errore leggibile', () => {
    expect(() => assertResolved([])).not.toThrow()
    expect(() => assertResolved(['token'])).toThrow('{{token}}')
  })
})

describe('mappa delle variabili', () => {
  it('l environment prevale sulla collezione e si usano solo le voci attive', () => {
    const col = normalizeCollection({
      id: 'c',
      baseUrl: 'https://col.test',
      variables: [kv('tenant', 'acme'), kv('off', 'no', false)],
    })
    const env = normalizeEnvironment({ id: 'e', variables: [kv('baseUrl', 'https://dev.test')] })
    expect(variableMap(col, env)).toEqual({ baseUrl: 'https://dev.test', tenant: 'acme' })
  })

  it('una baseUrl vuota non crea la variabile', () => {
    expect(variableMap(newApiCollection({ baseUrl: '  ' }), null)).toEqual({})
  })
})

describe('risoluzione della richiesta', () => {
  it('sostituisce URL, parametri, header, body, form e autenticazione senza toccare le chiavi di percorso', () => {
    const req = normalizeApiRequest(
      newApiRequest({
        url: '{{baseUrl}}/users/:id',
        pathVars: [kv('id', '{{userId}}')],
        params: [kv('lang', '{{lang}}')],
        headers: [kv('X-Tenant', '{{tenant}}')],
        bodyType: 'json',
        body: '{"name":"{{name}}"}',
        auth: { type: 'bearer', token: '{{token}}', username: '', password: '' },
      }),
    )
    const vars = {
      baseUrl: 'https://api.test',
      userId: '7',
      lang: 'it',
      tenant: 'acme',
      name: 'Ada',
      token: 'T',
    }
    const { request, missing } = resolveRequest(req, vars)
    expect(missing).toEqual([])
    expect(request.url).toBe('https://api.test/users/:id')
    expect(request.pathVars[0]?.key).toBe('id')
    expect(request.pathVars[0]?.value).toBe('7')
    expect(request.body).toBe('{"name":"Ada"}')
    expect(request.auth.token).toBe('T')
    expect(buildRequestUrl(request.url, request.params, request.pathVars)).toBe(
      'https://api.test/users/7?lang=it',
    )
  })

  it('non modifica la richiesta originale', () => {
    const req = newApiRequest({ url: '{{baseUrl}}/x' })
    resolveRequest(req, { baseUrl: 'https://a.test' })
    expect(req.url).toBe('{{baseUrl}}/x')
  })

  it('prepareRequest usa collezione e environment per id e rifiuta gli id sconosciuti', () => {
    const col = normalizeCollection({ id: 'c1', baseUrl: 'https://col.test' })
    const env = normalizeEnvironment({ id: 'e1', variables: [kv('token', 'secret')] })
    const req = newApiRequest({
      collectionId: 'c1',
      url: '{{baseUrl}}/me',
      auth: { type: 'bearer', token: '{{token}}', username: '', password: '' },
    })
    const ready = prepareRequest(req, [col], [env], 'e1')
    expect(ready.url).toBe('https://col.test/me')
    expect(ready.auth.token).toBe('secret')
    expect(() => prepareRequest(req, [col], [env], 'nope')).toThrow('Environment non trovato')
    expect(() => prepareRequest(req, [col], [env], null)).toThrow('{{token}}')
  })

  it('prepareRequest segnala una variabile senza valore', () => {
    const req = newApiRequest({ url: '{{baseUrl}}/me' })
    expect(() => prepareRequest(req, [], [], null)).toThrow('{{baseUrl}}')
  })
})

describe('validazione e normalizzazione', () => {
  it('rifiuta nomi di variabile non validi e doppioni tra le voci attive', () => {
    expect(variablesError([kv('ok_1', 'a')])).toBeNull()
    expect(variablesError([kv('con spazi', 'a')])).toContain('non valido')
    expect(variablesError([kv('x', '1'), kv('x', '2')])).toContain('più volte')
    expect(variablesError([kv('x', '1'), kv('x', '2', false)])).toBeNull()
  })

  it('collectionError controlla la lunghezza sui valori grezzi', () => {
    expect(collectionError({ name: 'a'.repeat(121) })).toContain('120')
    expect(collectionError({ name: 'Alfa', variables: [kv('bad name', 'x')] })).not.toBeNull()
  })

  it('le richieste vecchie senza collezione restano non assegnate', () => {
    expect(normalizeApiRequest({ id: 'r1', url: 'https://x' }).collectionId).toBeNull()
    expect(normalizeApiRequest({ id: 'r1', collectionId: 'c9' }).collectionId).toBe('c9')
  })
})

describe('segnaposto non risolti nella richiesta', () => {
  it('considera solo le parti attive della richiesta', () => {
    const req = newApiRequest({
      url: '{{baseUrl}}/x',
      headers: [kv('X-Key', '{{apiKey}}'), kv('X-Off', '{{spento}}', false)],
      params: [kv('q', '{{term}}')],
    })
    expect(requestPlaceholders(req).sort()).toEqual(['apiKey', 'baseUrl', 'term'])
    expect(unresolvedPlaceholders(req, { baseUrl: 'https://a.test', term: 'x' })).toEqual(['apiKey'])
  })
})

describe('cURL con i valori reali', () => {
  it('il comando generato contiene URL, header e token sostituiti', async () => {
    const { toCurl } = await import('../src/shared/api')
    const col = normalizeCollection({
      id: 'c1',
      baseUrl: 'https://col.test',
      variables: [kv('tenant', 'acme')],
    })
    const env = normalizeEnvironment({ id: 'e1', variables: [kv('token', 'T-123')] })
    const req = newApiRequest({
      collectionId: 'c1',
      url: '{{baseUrl}}/ordini',
      headers: [kv('X-Tenant', '{{tenant}}')],
      auth: { type: 'bearer', token: '{{token}}', username: '', password: '' },
    })
    const ready = prepareRequest(req, [col], [env], 'e1')
    const curl = toCurl(ready)
    expect(curl).toContain("'https://col.test/ordini'")
    expect(curl).toContain("'X-Tenant: acme'")
    expect(curl).toContain("'Authorization: Bearer T-123'")
    expect(curl).not.toContain('{{')
  })
})
