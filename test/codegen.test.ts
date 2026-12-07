import { describe, expect, it } from 'vitest'
import { SNIPPET_LANGS, toSnippet } from '../src/shared/codegen'
import { newApiRequest } from '../src/shared/factories'
import type { KeyValue } from '../src/shared/types'

const kv = (key: string, value: string, enabled = true): KeyValue => ({ id: key, key, value, enabled })
const base = () =>
  newApiRequest({
    method: 'POST',
    url: 'https://api.test/ordini',
    params: [kv('q', 'a b')],
    headers: [kv('X-Tenant', 'acme')],
    bodyType: 'json',
    body: '{"nome":"Ada \'Lovelace\'"}',
    auth: { type: 'bearer', token: 'T-1', username: '', password: '' },
    timeoutSec: 20,
  })

describe('codice della chiamata', () => {
  it('ogni linguaggio contiene URL, metodo, header e corpo', () => {
    for (const { id } of SNIPPET_LANGS) {
      const code = toSnippet(id, base())
      expect(code).toContain('https://api.test/ordini?q=a+b')
      expect(code).toContain('X-Tenant')
      expect(code).toContain('Bearer T-1')
      expect(code).toContain('Ada')
      expect(code).not.toContain('{{')
    }
    expect(toSnippet('fetch', base())).toContain('method: "POST"')
    expect(toSnippet('python', base())).toContain('requests.request("POST"')
    expect(toSnippet('php', base())).toContain("CURLOPT_CUSTOMREQUEST, 'POST'")
  })

  it('il PHP escapa gli apici nel corpo', () => {
    const code = toSnippet('php', base())
    expect(code).toContain("Ada \\'Lovelace\\'")
  })

  it('il Python con form usa un dizionario', () => {
    const req = newApiRequest({
      method: 'POST',
      url: 'https://x.test/login',
      bodyType: 'form',
      form: [kv('user', 'ada'), kv('off', 'no', false)],
    })
    const code = toSnippet('python', req)
    expect(code).toContain('data = {')
    expect(code).toContain('"user": "ada"')
    expect(code).not.toContain('"off"')
  })

  it('GET senza corpo e senza header non genera né body né headers', () => {
    const code = toSnippet('python', newApiRequest({ method: 'GET', url: 'https://x.test/a' }))
    expect(code).not.toContain('data')
    expect(code).not.toContain('headers')
  })
})
