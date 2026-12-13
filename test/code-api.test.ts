import { mkdtemp, readdir } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { sendRequest } from '../src/main/services/http'
import { runSnippet, stopSnippet } from '../src/main/services/snippets-run'
import { DataStorage } from '../src/main/services/storage'
import {
  buildBody,
  buildHeaders,
  buildRequestUrl,
  formatBytes,
  normalizeApiRequest,
  pathVarNames,
  prettyBody,
  requestTitle,
  statusTone,
  toCurl,
} from '../src/shared/api'
import { newApiRequest, newSnippet } from '../src/shared/factories'
import type { SnippetOutputEvent } from '../src/shared/ipc'
import { needsEsm, normalizeSnippet, snippetTitle } from '../src/shared/snippets'

const kv = (key: string, value: string, enabled = true) => ({
  id: key,
  key,
  value,
  enabled,
})

describe('helper delle richieste API', () => {
  it("costruisce l'URL con schema e parametri attivi", () => {
    expect(
      buildRequestUrl('example.com/api', [kv('a', '1'), kv('b', 'x y'), kv('off', '9', false), kv('', 'v')]),
    ).toBe('https://example.com/api?a=1&b=x+y')
    expect(buildRequestUrl('localhost:3000/x', [])).toBe('http://localhost:3000/x')
    expect(buildRequestUrl('https://a.it/p?z=1', [kv('k', 'v')])).toBe('https://a.it/p?z=1&k=v')
    expect(() => buildRequestUrl('  ', [])).toThrow(/URL/)
    expect(
      buildRequestUrl(
        'https://jsonplaceholder.typicode.com/posts/:id/commenti/:cid?x=1',
        [kv('k', 'v')],
        [kv('id', '5'), kv('cid', 'a b')],
      ),
    ).toBe('https://jsonplaceholder.typicode.com/posts/5/commenti/a%20b?x=1&k=v')
    expect(buildRequestUrl('localhost:3000/u/:id', [], [kv('id', '7')])).toBe('http://localhost:3000/u/7')
    expect(() => buildRequestUrl('https://a.it/p/:id', [])).toThrow(/:id/)
    expect(pathVarNames('localhost:3000/a/:id/b/:id/c?q=:no')).toEqual(['id'])
    expect(() => buildRequestUrl('ftp://a.it', [])).toThrow(/http/)
    expect(() => buildRequestUrl('http://', [])).toThrow(/non valido/)
  })

  it('header: auth e Content-Type automatici, senza sovrascrivere i tuoi', () => {
    const base = newApiRequest({
      method: 'POST',
      bodyType: 'json',
      body: '{}',
    })
    expect(buildHeaders(base)).toEqual([['Content-Type', 'application/json']])
    const bearer = newApiRequest({
      auth: { type: 'bearer', token: ' tok ', username: '', password: '' },
    })
    expect(buildHeaders(bearer)).toEqual([['Authorization', 'Bearer tok']])
    const basic = newApiRequest({
      auth: { type: 'basic', token: '', username: 'mario', password: 'è:pw' },
    })
    expect(buildHeaders(basic)[0]?.[1]).toBe(`Basic ${Buffer.from('mario:è:pw').toString('base64')}`)
    const own = newApiRequest({
      method: 'POST',
      bodyType: 'json',
      headers: [kv('authorization', 'mio'), kv('Content-Type', 'text/x'), kv('X-Off', '1', false)],
      auth: { type: 'bearer', token: 'tok', username: '', password: '' },
    })
    expect(buildHeaders(own)).toEqual([
      ['authorization', 'mio'],
      ['Content-Type', 'text/x'],
    ])
    // Una GET non ha Content-Type né body anche se il tipo di body è impostato.
    const get = newApiRequest({
      method: 'GET',
      bodyType: 'json',
      body: '{"a":1}',
    })
    expect(buildHeaders(get)).toEqual([])
    expect(buildBody(get)).toBeUndefined()
  })

  it('body: json/testo/form', () => {
    expect(buildBody(newApiRequest({ method: 'POST', bodyType: 'json', body: '{"a":1}' }))).toBe('{"a":1}')
    expect(buildBody(newApiRequest({ method: 'POST', bodyType: 'none', body: 'x' }))).toBeUndefined()
    expect(
      buildBody(
        newApiRequest({
          method: 'PUT',
          bodyType: 'form',
          form: [kv('a', 'b c'), kv('x', '1', false)],
        }),
      ),
    ).toBe('a=b+c')
  })

  it('cURL con apici e opzioni', () => {
    const curl = toCurl(
      newApiRequest({
        method: 'POST',
        url: 'api.test/x',
        bodyType: 'json',
        body: `{"n":"l'olio"}`,
        followRedirects: false,
      }),
    )
    expect(curl).toBe(
      `curl -X POST 'https://api.test/x' -H 'Content-Type: application/json' --data-raw '{"n":"l'\\''olio"}' --max-redirs 0`,
    )
  })

  it('titoli, formati e JSON indentato', () => {
    expect(requestTitle({ title: '', method: 'GET', url: ' a.it ' })).toBe('GET a.it')
    expect(requestTitle({ title: '', method: 'GET', url: '' })).toBe('Richiesta senza titolo')
    expect(formatBytes(2048)).toBe('2.0 KB')
    expect(statusTone(204)).toBe('ok')
    expect(statusTone(404)).toBe('client')
    expect(statusTone(503)).toBe('server')
    expect(prettyBody('application/json', '{"a":[1,2]}')).toEqual({
      text: '{\n  "a": [\n    1,\n    2\n  ]\n}',
      json: true,
    })
    expect(prettyBody('text/plain', 'ciao')).toEqual({
      text: 'ciao',
      json: false,
    })
    expect(prettyBody('application/json', '{rotto')).toEqual({
      text: '{rotto',
      json: false,
    })
  })

  it('normalizza richieste incomplete', () => {
    const r = normalizeApiRequest({
      id: 'x',
      method: 'BOH' as never,
      timeoutSec: 9999,
      params: [{ key: 'a' }] as never,
    })
    expect(r).toMatchObject({
      id: 'x',
      method: 'GET',
      timeoutSec: 120,
      bodyType: 'none',
      followRedirects: true,
    })
    expect(r.params[0]).toMatchObject({ key: 'a', value: '', enabled: true })
  })
})

describe('helper degli snippet', () => {
  it('riconosce quando serve un modulo ES', () => {
    expect(needsEsm("import fs from 'node:fs'")).toBe(true)
    expect(needsEsm("import { a } from './x.mjs'")).toBe(true)
    expect(needsEsm('export const a = 1')).toBe(true)
    expect(needsEsm('const r = await fetch("x")')).toBe(true)
    expect(needsEsm('await Promise.resolve()')).toBe(true)
    expect(needsEsm("const fs = require('fs')\nasync function f() {\n  const r = await g()\n}")).toBe(false)
    expect(needsEsm("const m = import('x')")).toBe(false)
    expect(needsEsm("console.log('ciao')")).toBe(false)
  })

  it('titolo e normalizzazione', () => {
    expect(snippetTitle({ title: '', code: '\n  const a = 1\nx' })).toBe('const a = 1')
    expect(snippetTitle({ title: 'Mio', code: 'x' })).toBe('Mio')
    expect(snippetTitle({ title: '', code: '' })).toBe('Snippet senza titolo')
    expect(normalizeSnippet({ id: 'a', code: 5 as never })).toMatchObject({
      id: 'a',
      code: '',
      deletedAt: null,
    })
  })
})

describe('snippet e richieste su disco', () => {
  it('salvano, rileggono, cestinano ed eliminano', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'devhub-ca-'))
    const storage = new DataStorage(dir)
    await storage.init()
    const s = await storage.saveSnippet(newSnippet({ title: 'A', code: 'console.log(1)' }))
    const r = await storage.saveRequest(newApiRequest({ title: 'R', url: 'a.it' }))
    expect(await readdir(path.join(dir, 'snippets'))).toEqual([`${s.id}.json`])
    expect(await readdir(path.join(dir, 'requests'))).toEqual([`${r.id}.json`])
    await storage.saveSnippet({ ...s, deletedAt: '2026-12-03T00:00:00Z' })
    const all = await storage.loadAll()
    expect(all.snippets[0]?.deletedAt).toBe('2026-12-03T00:00:00Z')
    expect(all.requests[0]?.url).toBe('a.it')
    await expect(storage.saveSnippet(newSnippet({ id: '../x' }))).rejects.toThrow(/non valido/)
    await storage.removeSnippet(s.id)
    await storage.removeRequest(r.id)
    expect(await storage.listSnippets()).toEqual([])
    expect(await storage.listRequests()).toEqual([])
  })
})

describe('esecuzione degli snippet con Node', () => {
  const run = async (code: string, timeout?: number) => {
    const out: SnippetOutputEvent[] = []
    const result = await runSnippet(
      `t-${Math.random().toString(36).slice(2)}`,
      code,
      (e) => out.push(e),
      timeout,
    )
    return {
      result,
      stdout: out
        .filter((o) => o.stream === 'stdout')
        .map((o) => o.text)
        .join(''),
      stderr: out
        .filter((o) => o.stream === 'stderr')
        .map((o) => o.text)
        .join(''),
    }
  }

  it('esegue CommonJS e mostra stdout e stderr', async () => {
    const { result, stdout, stderr } = await run(
      "const os = require('os')\nconsole.log('ciao', 1 + 2)\nconsole.error('attenzione')\nconsole.log(typeof os.platform())",
    )
    expect(result).toMatchObject({
      exitCode: 0,
      timedOut: false,
      stopped: false,
      truncated: false,
    })
    expect(stdout).toBe('ciao 3\nstring\n')
    expect(stderr).toBe('attenzione\n')
  })

  it('esegue moduli ES con await a livello principale', async () => {
    const { result, stdout } = await run(
      "import path from 'node:path'\nconst v = await Promise.resolve(path.basename('/a/b.txt'))\nconsole.log(v)",
    )
    expect(result.exitCode).toBe(0)
    expect(stdout).toBe('b.txt\n')
  })

  it('un errore dà exit code 1 e lo stack su stderr', async () => {
    const { result, stderr } = await run("throw new Error('boom')")
    expect(result.exitCode).toBe(1)
    expect(stderr).toMatch(/Error: boom/)
  })

  it("un codice di uscita scelto dall'utente viene riportato", async () => {
    expect((await run('process.exit(3)')).result.exitCode).toBe(3)
  })

  it('si ferma allo scadere del tempo', async () => {
    const { result } = await run('setInterval(() => {}, 1000)', 400)
    expect(result.timedOut).toBe(true)
    expect(result.exitCode).not.toBe(0)
  })

  it('si può fermare a mano', async () => {
    const id = 'stop-test-1'
    // Si ferma solo quando lo snippet è partito davvero (il processo si registra dopo la scrittura del file).
    let started = () => {}
    const ready = new Promise<void>((resolve) => {
      started = resolve
    })
    const promise = runSnippet(id, "console.log('via'); setInterval(() => {}, 1000)", (event) => {
      if (event.text.includes('via')) started()
    })
    await ready
    stopSnippet(id)
    const result = await promise
    expect(result.stopped).toBe(true)
  })

  it('interrompe chi stampa troppo', async () => {
    const { result, stdout } = await run("setInterval(() => process.stdout.write('x'.repeat(100000)), 1)")
    expect(result.truncated).toBe(true)
    expect(stdout.length).toBeLessThanOrEqual(1_000_000)
  }, 20_000)

  it('rifiuta codice vuoto e id non validi', async () => {
    await expect(runSnippet('ok-1', '   ', () => undefined)).rejects.toThrow(/codice/)
    await expect(runSnippet('../x', 'a', () => undefined)).rejects.toThrow(/non valida/)
  })
})

describe('invio delle richieste HTTP', () => {
  let server: Server
  let base = ''
  const seen: {
    method?: string
    url?: string
    headers: IncomingMessage['headers']
    body: string
  }[] = []

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = ''
      req.on('data', (c) => {
        body += c
      })
      req.on('end', () => {
        seen.push({
          method: req.method,
          url: req.url,
          headers: req.headers,
          body,
        })
        if (req.url?.startsWith('/redir')) {
          res.writeHead(302, { Location: '/json' })
          res.end()
        } else if (req.url?.startsWith('/slow')) {
          setTimeout(() => res.end('tardi'), 3000)
        } else if (req.url?.startsWith('/bin')) {
          res.writeHead(200, { 'Content-Type': 'image/png' })
          res.end(Buffer.from([137, 80, 78, 71, 0, 255]))
        } else if (req.url?.startsWith('/404')) {
          res.writeHead(404, { 'Content-Type': 'text/plain' })
          res.end('nope')
        } else {
          res.writeHead(200, {
            'Content-Type': 'application/json',
            'X-Test': 'si',
          })
          res.end(JSON.stringify({ ok: true, method: req.method }))
        }
      })
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterAll(() => new Promise<void>((r) => server.close(() => r())))

  it('invia metodo, parametri, header, auth e body JSON', async () => {
    const res = await sendRequest(
      'r1',
      newApiRequest({
        method: 'POST',
        url: `${base}/json`,
        params: [kv('q', 'a b')],
        headers: [kv('X-Mio', 'ciao')],
        bodyType: 'json',
        body: '{"n":1}',
        auth: { type: 'bearer', token: 'tok', username: '', password: '' },
      }),
    )
    expect(res.status).toBe(200)
    expect(JSON.parse(res.body)).toEqual({ ok: true, method: 'POST' })
    expect(res.isText).toBe(true)
    expect(res.headers.find(([k]) => k === 'x-test')?.[1]).toBe('si')
    expect(res.durationMs).toBeGreaterThan(0)
    const got = seen.at(-1)
    expect(got?.url).toBe('/json?q=a+b')
    expect(got?.headers['x-mio']).toBe('ciao')
    expect(got?.headers.authorization).toBe('Bearer tok')
    expect(got?.headers['content-type']).toBe('application/json')
    expect(got?.body).toBe('{"n":1}')
  })

  it('segue o non segue i redirect', async () => {
    const followed = await sendRequest('r2', newApiRequest({ url: `${base}/redir` }))
    expect(followed.status).toBe(200)
    expect(followed.url).toBe(`${base}/json`)
    const manual = await sendRequest('r3', newApiRequest({ url: `${base}/redir`, followRedirects: false }))
    expect(manual.status).toBe(302)
  })

  it('riporta gli errori HTTP come risposta, non come eccezione', async () => {
    const res = await sendRequest('r4', newApiRequest({ url: `${base}/404` }))
    expect(res).toMatchObject({ status: 404, body: 'nope' })
  })

  it('non mostra il contenuto binario', async () => {
    const res = await sendRequest('r5', newApiRequest({ url: `${base}/bin` }))
    expect(res).toMatchObject({ isText: false, body: '', sizeBytes: 6 })
  })

  it('timeout e annullamento', async () => {
    await expect(sendRequest('r6', newApiRequest({ url: `${base}/slow`, timeoutSec: 1 }))).rejects.toThrow(
      /entro 1 s/,
    )
    const { cancelRequest } = await import('../src/main/services/http')
    const promise = sendRequest('r7', newApiRequest({ url: `${base}/slow` }))
    setTimeout(() => cancelRequest('r7'), 150)
    await expect(promise).rejects.toThrow(/annullata/)
  }, 15_000)

  it('errori di rete comprensibili e validazione', async () => {
    // Porta libera trovata e subito richiusa: nessuno ascolta, quindi la connessione viene rifiutata.
    const closed = createServer()
    await new Promise<void>((r) => closed.listen(0, '127.0.0.1', r))
    const port = (closed.address() as AddressInfo).port
    await new Promise<void>((r) => closed.close(() => r()))
    await expect(sendRequest('r8', newApiRequest({ url: `http://127.0.0.1:${port}/x` }))).rejects.toThrow(
      /rifiutata/,
    )
    await expect(sendRequest('r9', newApiRequest({ url: '' }))).rejects.toThrow(/URL/)
    await expect(sendRequest('../x', newApiRequest({ url: base }))).rejects.toThrow(/non valida/)
  })
})
