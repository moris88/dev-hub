import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '' }, safeStorage: {} }))

import { createPull, type GhContext, setPullAssignees } from '../src/main/services/github'
import { mapPull, parseAssignees, parsePullInput } from '../src/shared/github'

const ctx: GhContext = {
  token: 'ghp_abcdefghijklmnopqrstuvwxyz0123456789',
  owner: 'o',
  repo: 'r',
}
const calls: { url: string; method: string; body: unknown }[] = []
let replies: unknown[] = []

beforeAll(() => {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({
      url,
      method: String(init.method),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    })
    const body = replies.shift() ?? {}
    return new Response(JSON.stringify(body), { status: 200 })
  })
})
beforeEach(() => {
  calls.length = 0
  replies = []
})
afterAll(() => vi.unstubAllGlobals())

describe('assegnatari: validazione', () => {
  it('accetta i login validi senza doppioni', () => {
    expect(parseAssignees(['alice', 'bob-1', 'alice'])).toEqual(['alice', 'bob-1'])
  })

  it('rifiuta nomi con caratteri non validi', () => {
    expect(() => parseAssignees(['bad name!'])).toThrow(/Nome utente GitHub non valido/)
    expect(() => parseAssignees(['-inizio'])).toThrow(/Nome utente GitHub non valido/)
  })

  it('la creazione della PR porta gli assegnatari', () => {
    const input = parsePullInput({
      base: 'main',
      title: 'T',
      assignees: ['alice'],
    })
    expect(input.assignees).toEqual(['alice'])
  })
})

describe('assegnatari: lettura dalla PR', () => {
  it('mappa gli assegnatari dell’API in login', () => {
    const pull = mapPull({
      number: 3,
      title: 'x',
      state: 'open',
      user: { login: 'me' },
      assignees: [{ login: 'alice' }, { login: 'bob' }],
      head: { ref: 'a' },
      base: { ref: 'main' },
    })
    expect(pull.assignees).toEqual(['alice', 'bob'])
  })
})

describe('assegnatari: chiamate a GitHub', () => {
  it('alla creazione li imposta sull’issue della PR appena creata', async () => {
    replies = [{ number: 7, title: 'x', state: 'open', user: { login: 'me' } }, {}]
    await createPull(ctx, 'feat/x', {
      base: 'main',
      title: 'x',
      body: '',
      draft: false,
      labels: [],
      reviewers: [],
      assignees: ['alice'],
    })
    const assign = calls.find((c) => c.url.endsWith('/issues/7/assignees'))
    expect(assign?.method).toBe('POST')
    expect(assign?.body).toEqual({ assignees: ['alice'] })
  })

  it('in modifica sostituisce la lista intera con PATCH sull’issue', async () => {
    await setPullAssignees(ctx, 7, ['bob'])
    expect(calls[0]?.method).toBe('PATCH')
    expect(calls[0]?.url).toContain('/repos/o/r/issues/7')
    expect(calls[0]?.body).toEqual({ assignees: ['bob'] })
  })
})
