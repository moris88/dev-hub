import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({
  dir: '',
  available: true,
  reEncrypt: false,
  encrypts: 0,
}))
vi.mock('electron', () => ({
  app: { getPath: () => env.dir },
  safeStorage: {
    isAsyncEncryptionAvailable: async () => env.available,
    encryptStringAsync: async (s: string) => {
      env.encrypts++
      return Buffer.from(`ENC:${s.split('').reverse().join('')}`)
    },
    decryptStringAsync: async (b: Buffer) => ({
      result: b.toString().replace(/^ENC:/, '').split('').reverse().join(''),
      shouldReEncrypt: env.reEncrypt,
    }),
  },
}))

import * as gh from '../src/main/services/github'
import { clearToken, readToken, tokenStatus, writeToken } from '../src/main/services/github-token'

const ctx = {
  token: 'ghp_abcdefghijklmnopqrstuvwxyz0123456789',
  owner: 'o',
  repo: 'r',
}
interface Call {
  url: string
  method: string
  body: unknown
  auth: string | null
}
const calls: Call[] = []
let queue: {
  status?: number
  body?: unknown
  headers?: Record<string, string>
}[] = []

beforeAll(() => {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({
      url,
      method: String(init.method ?? 'GET'),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
      auth: new Headers(init.headers).get('authorization'),
    })
    const next = queue.shift() ?? { status: 200, body: {} }
    return new Response(
      next.status === 204 ? null : next.body === undefined ? '' : JSON.stringify(next.body),
      {
        status: next.status ?? 200,
        headers: next.headers,
      },
    )
  })
})
afterEach(() => {
  calls.length = 0
  queue = []
})
afterAll(() => vi.unstubAllGlobals())

describe('client GitHub', () => {
  it('invia il token solo nell’intestazione e legge l’utente', async () => {
    queue.push({ body: { login: 'maurizio' } })
    expect(await gh.whoami(ctx.token)).toBe('maurizio')
    expect(calls[0]).toMatchObject({
      url: 'https://api.github.com/user',
      method: 'GET',
      auth: `Bearer ${ctx.token}`,
    })
  })

  it('crea la PR e applica etichette e revisori; se questi falliscono avvisa ma la PR resta', async () => {
    queue.push(
      {
        status: 201,
        body: {
          number: 9,
          title: 'T',
          html_url: 'https://github.com/o/r/pull/9',
          head: { ref: 'f' },
          base: { ref: 'main' },
          user: { login: 'm' },
        },
      },
      { status: 200, body: [] },
      {
        status: 422,
        body: {
          message: 'Validation Failed',
          errors: [{ message: 'reviewer non valido' }],
        },
      },
    )
    const out = await gh.createPull(ctx, 'feature/x', {
      base: 'main',
      title: 'T',
      body: 'B',
      draft: true,
      labels: ['bug'],
      reviewers: ['zz'],
      assignees: [],
    })
    expect(out.pull.number).toBe(9)
    expect(calls[0]).toMatchObject({
      url: 'https://api.github.com/repos/o/r/pulls',
      method: 'POST',
      body: { head: 'feature/x', base: 'main', draft: true },
    })
    expect(calls[1]?.url).toContain('/issues/9/labels')
    expect(out.warnings).toHaveLength(1)
    expect(out.warnings[0]).toMatch(/Revisori non aggiunti.*reviewer non valido/)
  })

  it('le issue non includono le pull request e la paginazione segue la pagina piena', async () => {
    const issue = (n: number) => ({
      number: n,
      title: `I${n}`,
      state: 'open',
      user: { login: 'a' },
    })
    queue.push({
      body: [issue(1), { ...issue(2), pull_request: {} }, issue(3)],
    })
    const page = await gh.listIssues(ctx, {
      state: 'open',
      label: 'bug',
      assignee: '',
      text: '',
      page: 1,
    })
    expect(page.items.map((i) => i.number)).toEqual([1, 3])
    expect(page.hasMore).toBe(false)
    expect(calls[0]?.url).toContain('labels=bug')
    queue.push({ body: { items: [issue(5)] } })
    const found = await gh.listIssues(ctx, {
      state: 'closed',
      label: '',
      assignee: '',
      text: 'crash',
      page: 1,
    })
    expect(found.items).toHaveLength(1)
    expect(decodeURIComponent(calls[1]?.url ?? '')).toContain('repo:o/r is:issue is:closed crash')
  })

  it('chiude come completata o non pianificata e riapre; commenta', async () => {
    queue.push(
      { body: { number: 4, state: 'closed', state_reason: 'not_planned' } },
      { body: { number: 4, state: 'open' } },
      { status: 201, body: { id: 1, body: 'ok', user: { login: 'm' } } },
    )
    expect((await gh.setIssueState(ctx, 4, 'not_planned')).stateReason).toBe('not_planned')
    expect(calls[0]?.body).toEqual({
      state: 'closed',
      state_reason: 'not_planned',
    })
    await gh.setIssueState(ctx, 4, 'open')
    expect(calls[1]?.body).toEqual({ state: 'open', state_reason: 'reopened' })
    expect((await gh.addComment(ctx, 4, 'ok')).body).toBe('ok')
  })

  it.each([
    [401, {}, {}, /non valido o scaduto/],
    [403, { message: 'Resource not accessible' }, {}, /permessi/],
    [404, {}, {}, /Non trovato.*privata/],
    [
      422,
      {
        message: 'Validation Failed',
        errors: [{ message: 'No commits between main and x' }],
      },
      {},
      /No commits between/,
    ],
    [403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1900000000' }, /Limite di richieste/],
    [500, { message: 'boom' }, {}, /errore 500: boom/],
  ])('errore %i in italiano e senza token', async (status, body, headers, re) => {
    queue.push({ status, body, headers })
    const err = await gh.getRepoInfo(ctx).then(
      () => new Error('nessun errore'),
      (e: Error) => e,
    )
    expect(err.message).toMatch(re)
    expect(err.message).not.toContain(ctx.token)
  })
})

describe('token cifrato', () => {
  it('si salva cifrato in userData, si rilegge e si cancella', async () => {
    env.dir = await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-tok-'))
    expect(await tokenStatus()).toEqual({
      available: true,
      configured: false,
      login: null,
    })
    await writeToken(ctx.token, 'maurizio')
    const onDisk = await fs.readFile(path.join(env.dir, 'github-token.bin'), 'utf-8')
    expect(onDisk).not.toContain(ctx.token)
    expect(await readToken()).toBe(ctx.token)
    expect(await tokenStatus()).toEqual({
      available: true,
      configured: true,
      login: 'maurizio',
    })
    await clearToken()
    expect(await readToken()).toBeNull()
    expect((await tokenStatus()).configured).toBe(false)
    await fs.rm(env.dir, { recursive: true, force: true })
  })

  it('se la chiave è ruotata (shouldReEncrypt) cifra di nuovo il token e lo restituisce', async () => {
    env.dir = await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-tok-'))
    await writeToken(ctx.token, 'maurizio')
    const before = env.encrypts
    env.reEncrypt = true
    expect(await readToken()).toBe(ctx.token)
    expect(env.encrypts).toBe(before + 1)
    env.reEncrypt = false
    expect(await readToken()).toBe(ctx.token)
    await fs.rm(env.dir, { recursive: true, force: true })
  })

  it('senza cifratura di sistema rifiuta di salvare, e un token malformato non passa', async () => {
    env.dir = await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-tok-'))
    env.available = false
    await expect(writeToken(ctx.token, 'm')).rejects.toThrow(/non viene salvato/)
    expect((await tokenStatus()).configured).toBe(false)
    env.available = true
    await expect(writeToken('corto', 'm')).rejects.toThrow(/Non sembra/)
    await fs.rm(env.dir, { recursive: true, force: true })
  })

  it('release: crea, aggiorna, elimina (204) e genera le note tra due tag', async () => {
    const rel = {
      id: 7,
      tag_name: 'v1.0.0',
      name: 'v1',
      body: 'x',
      draft: true,
      html_url: 'u',
    }
    queue.push({ status: 201, body: rel }, { body: { ...rel, draft: false } }, { status: 204 })
    const created = await gh.createRelease(ctx, {
      tag: 'v1.0.0',
      name: 'v1',
      body: 'x',
      target: '',
      draft: true,
      prerelease: false,
    })
    expect(created).toMatchObject({ id: 7, tag: 'v1.0.0', draft: true })
    expect(calls[0]).toMatchObject({
      url: 'https://api.github.com/repos/o/r/releases',
      method: 'POST',
    })
    expect(calls[0]?.body).not.toHaveProperty('target_commitish')
    const upd = await gh.updateRelease(ctx, {
      id: 7,
      name: 'v1',
      body: 'x',
      draft: false,
      prerelease: false,
    })
    expect(upd.draft).toBe(false)
    expect(calls[1]).toMatchObject({
      url: 'https://api.github.com/repos/o/r/releases/7',
      method: 'PATCH',
    })
    await gh.deleteRelease(ctx, 7)
    expect(calls[2]).toMatchObject({ method: 'DELETE' })
    queue.push({ body: { name: 'v1.1.0', body: '## Novità' } })
    const notes = await gh.generateReleaseNotes(ctx, {
      tag: 'v1.1.0',
      previousTag: 'v1.0.0',
      target: '',
    })
    expect(notes).toEqual({ name: 'v1.1.0', body: '## Novità' })
    expect(calls[3]?.body).toEqual({
      tag_name: 'v1.1.0',
      previous_tag_name: 'v1.0.0',
    })
  })
})

describe('review di una pull request', () => {
  it('legge dettaglio, file e commenti; invia la review e risponde a una conversazione', async () => {
    calls.length = 0
    queue = [
      {
        body: {
          number: 9,
          title: 'T',
          state: 'open',
          head: { ref: 'f', sha: 'a'.repeat(40) },
          base: { ref: 'main' },
          user: { login: 'm' },
        },
      },
      {
        body: [
          {
            filename: 'a.ts',
            status: 'modified',
            additions: 1,
            deletions: 0,
            patch: '@@ -1 +1 @@\n-a\n+b',
          },
        ],
      },
      {
        body: [
          {
            id: 5,
            user: { login: 'x' },
            body: 'dubbio',
            path: 'a.ts',
            line: 1,
            side: 'RIGHT',
            created_at: '2026-12-01',
          },
        ],
      },
    ]
    const d = await gh.getPullReview(ctx, 9)
    expect(d).toMatchObject({ number: 9, headSha: 'a'.repeat(40), head: 'f' })
    expect(d.files[0]).toMatchObject({ path: 'a.ts', status: 'modified' })
    expect(d.comments[0]).toMatchObject({ id: 5, line: 1, author: 'x' })
    expect(calls.map((c) => c.url).sort()).toEqual([
      'https://api.github.com/repos/o/r/pulls/9',
      'https://api.github.com/repos/o/r/pulls/9/comments?per_page=100&page=1',
      'https://api.github.com/repos/o/r/pulls/9/files?per_page=100&page=1',
    ])
    calls.length = 0
    queue = [{ body: {} }]
    await gh.submitPullReview(
      ctx,
      {
        number: 9,
        event: 'REQUEST_CHANGES',
        body: 'Rivedi',
        comments: [{ path: 'a.ts', line: 1, side: 'RIGHT', body: 'nome?' }],
      },
      'a'.repeat(40),
    )
    expect(calls[0]).toMatchObject({
      url: 'https://api.github.com/repos/o/r/pulls/9/reviews',
      method: 'POST',
    })
    expect(calls[0]?.body).toEqual({
      commit_id: 'a'.repeat(40),
      event: 'REQUEST_CHANGES',
      body: 'Rivedi',
      comments: [{ path: 'a.ts', line: 1, side: 'RIGHT', body: 'nome?' }],
    })
    queue = [
      {
        body: {
          id: 6,
          user: { login: 'm' },
          body: 'fatto',
          in_reply_to_id: 5,
          path: 'a.ts',
          line: 1,
        },
      },
    ]
    const r = await gh.replyToReviewComment(ctx, 9, 5, 'fatto')
    expect(r).toMatchObject({ id: 6, inReplyTo: 5 })
    expect(calls[1]).toMatchObject({
      url: 'https://api.github.com/repos/o/r/pulls/9/comments/5/replies',
      method: 'POST',
    })
  })
})

describe('client GitHub: Actions', () => {
  it('elenca le esecuzioni con i filtri e avvia, rilancia, annulla', async () => {
    queue.push({
      body: {
        total_count: 31,
        workflow_runs: [{ id: 5, name: 'CI', status: 'queued' }],
      },
    })
    const runs = await gh.listRuns(ctx, {
      workflowId: 7,
      branch: 'fix/x',
      page: 1,
    })
    expect(runs).toMatchObject({
      hasMore: true,
      items: [{ id: 5, status: 'queued' }],
    })
    expect(calls[0]?.url).toBe(
      'https://api.github.com/repos/o/r/actions/workflows/7/runs?per_page=30&page=1&branch=fix%2Fx',
    )
    queue.push({ status: 201 }, { status: 202 }, { status: 204 })
    await gh.controlRun(ctx, 5, 'rerun-failed')
    await gh.controlRun(ctx, 5, 'cancel')
    await gh.dispatchWorkflow(ctx, {
      workflowId: 7,
      ref: 'main',
      inputs: { a: 'b' },
    })
    expect(calls.slice(1).map((c) => c.url.split('/actions/')[1])).toEqual([
      'runs/5/rerun-failed-jobs',
      'runs/5/cancel',
      'workflows/7/dispatches',
    ])
    expect(calls[3]?.body).toEqual({ ref: 'main', inputs: { a: 'b' } })
  })

  it('scarica il log dall’indirizzo temporaneo senza mandare il token', async () => {
    queue.push({ status: 302, headers: { location: 'https://logs.example.com/x' } }, { body: 'riga' })
    expect(await gh.jobLog(ctx, 9)).toEqual({ text: '"riga"', cut: false })
    expect(calls[1]).toMatchObject({
      url: 'https://logs.example.com/x',
      auth: null,
    })
    queue.push({ status: 404 })
    await expect(gh.jobLog(ctx, 9)).rejects.toThrow(/non è disponibile/)
    queue.push({
      status: 302,
      headers: { location: 'http://logs.example.com/x' },
    })
    await expect(gh.jobLog(ctx, 9)).rejects.toThrow(/non valido/)
  })
})
