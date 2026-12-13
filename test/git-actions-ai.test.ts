import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { featureFromTool } from '@shared/ai-usage'
import { type GitRepo, normalizeGitRepo } from '@shared/git'
import { parseLog } from '@shared/git-actions'
import { logExcerpt, maskSecrets } from '@shared/git-actions-ai'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({
  repos: new Map<string, unknown>(),
  prompts: [] as string[],
  answers: [] as Record<string, unknown>[],
  log: '',
  saved: new Map<number, unknown>(),
}))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({
    listGitRepos: async () => [...store.repos.values()] as GitRepo[],
    readSettings: async () => ({ git: { commitLanguage: 'it' } }),
    saveJobDiagnosis: async (d: { jobId: number }) => store.saved.set(d.jobId, d),
    getJobDiagnosis: async (jobId: number) => store.saved.get(jobId) ?? null,
  }),
}))
vi.mock('../src/main/services/ai', () => ({
  callTool: async (_system: string, prompt: string) => {
    store.prompts.push(prompt)
    return { input: store.answers.shift(), model: 'm' }
  },
}))
vi.mock('../src/main/services/git-github', () => ({
  githubContext: async (id: string) => ({ repo: store.repos.get(id), gh: {} }),
}))
vi.mock('../src/main/services/github', () => ({
  listJobs: async () => [
    { id: 9, name: 'verify', conclusion: 'failure', steps: [{ name: 'Test', conclusion: 'failure' }] },
  ],
  jobLog: async () => ({ text: store.log, cut: false }),
}))

import {
  explainJob,
  explainPreview,
  savedDiagnosis,
  workflowGenerate,
} from '../src/main/services/git-actions-ai'

const token = `ghp_${'a1'.repeat(18)}`

describe('Actions: cosa parte per l’AI', () => {
  it('omette segreti e blocchi di chiavi, anche su righe che iniziano con ++', () => {
    const out = maskSecrets([
      '++ set -x',
      `TOKEN ${token}`,
      // spezzata: scritta intera farebbe scattare il controllo dei segreti su questo file
      ['-----BEGIN RSA', 'PRIVATE KEY-----'].join(' '),
      'MIIE',
      '-----END RSA PRIVATE KEY-----',
      'fine',
    ])
    expect(out.omitted).toBe(4)
    expect(out.lines.join('\n')).not.toMatch(/ghp_|MIIE/)
    expect(out.lines[0]).toBe('++ set -x')
    expect(out.lines.at(-1)).toBe('fine')
  })

  it('l’estratto tiene il contorno dell’errore e la coda', () => {
    const raw = Array.from({ length: 1000 }, (_, i) => (i === 200 ? '##[error]rotto' : `riga ${i}`)).join(
      '\n',
    )
    const lines = logExcerpt(parseLog(raw).lines)
    expect(lines).toContain('ERRORE: rotto')
    expect(lines).toContain('riga 160')
    expect(lines).toContain('[…]')
    expect(lines.at(-1)).toBe('riga 999')
    expect(lines).not.toContain('riga 500')
    expect(featureFromTool('submit_workflow')).toBe('actions')
  })
})

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })
describe.skipIf(!hasGit)('Actions: servizio AI', () => {
  let dir = ''
  beforeAll(async () => {
    dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-actai-')))
    execFileSync('git', ['init', '-q'], { cwd: dir })
    await fs.writeFile(path.join(dir, 'package.json'), '{"name":"x","scripts":{"test":"vitest"}}')
    await fs.writeFile(path.join(dir, '.env'), 'A=segreto')
  })
  afterAll(async () => fs.rm(dir, { recursive: true, force: true }))
  beforeEach(() => {
    store.repos.set('A', normalizeGitRepo({ id: 'A', name: 'a', path: dir }))
    store.prompts.length = 0
    store.answers.length = 0
  })

  it('scrive un workflow e riprova una volta se non è valido; non salva niente', async () => {
    store.answers.push(
      { content: 'name: x', notes: '' },
      { content: '```yaml\non: push\njobs:\n  a:\n    uses: o/r/w.yml@v1\n```', notes: 'ok' },
    )
    const out = await workflowGenerate('A', { request: 'esegui i test', file: 'ci.yml', existing: '' })
    expect(out).toMatchObject({ content: expect.stringMatching(/^on: push/), notes: 'ok', issues: [] })
    expect(store.prompts).toHaveLength(2)
    expect(store.prompts[0]).toContain('"test": "vitest"')
    expect(store.prompts[0]).not.toContain('.env')
    expect(await fs.readdir(dir)).not.toContain('.github')
  })

  it('rifiuta con la repo bloccata o con un segreto nel testo', async () => {
    await expect(
      workflowGenerate('A', { request: 'x', file: 'ci.yml', existing: `a: ${token}` }),
    ).rejects.toThrow(/segreto/)
    store.repos.set('A', normalizeGitRepo({ id: 'A', name: 'a', path: dir, aiBlocked: true }))
    await expect(workflowGenerate('A', { request: 'x', file: 'ci.yml', existing: '' })).rejects.toThrow(
      /Non inviare/,
    )
    await expect(explainJob('A', { runId: 1, jobId: 9 })).rejects.toThrow(/Non inviare/)
    expect(store.prompts).toEqual([])
  })

  it('spiega un job: log ripulito, dati personali oscurati e ripristinati', async () => {
    store.log = `2026-12-04T10:00:00.0Z autore mario@example.com\n2026-12-04T10:00:01.0Z key ${token}\n2026-12-04T10:00:02.0Z ##[error]exit 1\n`
    const preview = await explainPreview('A', { runId: 1, jobId: 9 })
    expect(preview.payload).not.toMatch(/mario@|ghp_/)
    expect(preview).toMatchObject({ omitted: 1, workflowIncluded: false })
    expect(store.prompts).toEqual([])
    store.answers.push({ summary: 'Errore per [EMAIL_1]', cause: 'c', fix: 'f' })
    expect((await explainJob('A', { runId: 1, jobId: 9 })).summary).toBe('Errore per mario@example.com')
    // la diagnosi resta salvata, con il testo ripristinato e senza richiamare l'AI
    expect(await savedDiagnosis('A', 9)).toMatchObject({
      id: 'job-9',
      repoId: 'A',
      runId: 1,
      jobName: 'verify',
      summary: 'Errore per mario@example.com',
    })
    expect(await savedDiagnosis('B', 9)).toBeNull()
    expect(await savedDiagnosis('A', 99)).toBeNull()
    await expect(explainJob('A', { runId: 1, jobId: 99 })).rejects.toThrow(/non trovato/)
  })
})
