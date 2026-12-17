import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '' }, safeStorage: {} }))

import { findOpenPull, type GhContext } from '../src/main/services/github'

const ctx: GhContext = {
  token: 'ghp_abcdefghijklmnopqrstuvwxyz0123456789',
  owner: 'o',
  repo: 'r',
}
let urls: string[] = []
let body: unknown = []

beforeAll(() => {
  vi.stubGlobal('fetch', async (url: string) => {
    urls.push(url)
    return new Response(JSON.stringify(body), { status: 200 })
  })
})
afterAll(() => vi.unstubAllGlobals())

describe('findOpenPull: la PR aperta del ramo', () => {
  it('cerca le PR aperte con head = proprietario:ramo', async () => {
    urls = []
    body = []
    await findOpenPull(ctx, 'feat/x')
    expect(urls[0]).toContain('/repos/o/r/pulls?')
    expect(urls[0]).toContain('state=open')
    expect(urls[0]).toContain('head=o%3Afeat%2Fx')
  })

  it('restituisce la PR trovata', async () => {
    body = [
      {
        number: 12,
        title: 'Nuova funzione',
        state: 'open',
        draft: false,
        user: { login: 'maurizio' },
        head: { ref: 'feat/x' },
        base: { ref: 'main' },
        html_url: 'https://github.com/o/r/pull/12',
        updated_at: '2026-12-01T10:00:00Z',
      },
    ]
    const pull = await findOpenPull(ctx, 'feat/x')
    expect(pull?.number).toBe(12)
    expect(pull?.title).toBe('Nuova funzione')
  })

  it('restituisce null se il ramo non ha una PR aperta', async () => {
    body = []
    expect(await findOpenPull(ctx, 'senza-pr')).toBeNull()
  })
})
