import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type GitRepo, normalizeGitRepo } from '@shared/git'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({
  repos: new Map<string, unknown>(),
  settings: { git: { verifyConventional: true, commitLanguage: 'it', cloneDir: '' } },
  prompts: [] as string[],
  answers: [] as Record<string, unknown>[],
  output: [] as string[],
}))
vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir() }, shell: { openPath: async () => '' } }))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({
    listGitRepos: async () => [...store.repos.values()],
    saveGitRepo: async (r: GitRepo) => {
      store.repos.set(r.id, r)
      return r
    },
    removeGitRepo: async (id: string) => void store.repos.delete(id),
    readSettings: async () => store.settings,
  }),
}))
vi.mock('../src/main/services/ai', () => ({
  callTool: async (_s: string, prompt: string) => {
    store.prompts.push(prompt)
    const a = store.answers.shift()
    if (!a) throw new Error('nessuna risposta preparata')
    return { input: a, model: 'm' }
  },
}))
vi.mock('../src/main/services/git-hooks', async (orig) => ({
  ...(await orig<typeof import('../src/main/services/git-hooks')>()),
  emitOutput: (e: { text: string }) => void store.output.push(e.text),
}))

import * as au from '../src/main/services/git-audit'

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'pipe' }).toString()
const FIXTURE = path.join(__dirname, 'fixtures/audit/npm.json')

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })
describe.skipIf(!hasGit || process.platform === 'win32')('audit con un npm finto', () => {
  let tmp = ''
  let bin = ''
  let log = ''
  let n = 0
  const oldPath = process.env.PATH
  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-audit-')))
    bin = path.join(tmp, 'bin')
    await fs.mkdir(bin)
    log = path.join(bin, 'calls.log')
    // npm finto: `audit --json` risponde con la fixture finché non esiste il file «fixed»; `audit fix` lo crea e tocca il lockfile
    await fs.writeFile(
      path.join(bin, 'npm'),
      `#!/bin/sh
echo "$@" >> "${log}"
if [ "$1" = "audit" ] && [ "$2" = "fix" ]; then echo fixed > fixed.flag; echo '{}' >> package-lock.json; echo "aggiornato"; exit 0; fi
if [ "$1" = "audit" ]; then
  if [ -f fixed.flag ]; then echo '{"auditReportVersion":2,"vulnerabilities":{},"metadata":{"vulnerabilities":{"total":0}}}'; exit 0; fi
  cat "${FIXTURE}"; exit 1
fi
exit 0
`,
      { mode: 0o755 },
    )
    process.env.PATH = `${bin}${path.delimiter}${oldPath}`
  })
  afterAll(async () => {
    process.env.PATH = oldPath
    await fs.rm(tmp, { recursive: true, force: true })
  })
  beforeEach(() => {
    store.prompts.length = 0
    store.answers.length = 0
    store.output.length = 0
  })

  async function makeRepo(extra: Partial<GitRepo> = {}, files: Record<string, string> = {}, lock = true) {
    const root = path.join(tmp, `r${++n}`)
    await fs.mkdir(root)
    sh(root, 'init', '-q', '-b', 'main')
    sh(root, 'config', 'user.email', 't@t.it')
    sh(root, 'config', 'user.name', 'T')
    const all: Record<string, string> = {
      'package.json': '{"name":"x","dependencies":{"lodash":"4.17.15"}}\n',
      ...(lock ? { 'package-lock.json': '{}\n' } : {}),
      'src/a.ts': "import _ from 'lodash'\nimport { x } from 'lodash/fp'\n",
      '.env': "X='lodash'\n",
      ...files,
    }
    for (const [rel, content] of Object.entries(all)) {
      await fs.mkdir(path.dirname(path.join(root, rel)), { recursive: true })
      await fs.writeFile(path.join(root, rel), content)
    }
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'base')
    const id = `r${n}`
    store.repos.set(id, normalizeGitRepo({ id, name: id, path: root, ...extra }))
    return { id, root }
  }

  it('rileva npm dal lockfile e legge il report anche se il gestore esce con errore', async () => {
    const { id } = await makeRepo()
    const r = await au.auditRun(id)
    expect(r.lockfile).toBe('package-lock.json')
    expect(r.fixAvailable).toBe(true)
    expect(r.report.pm).toBe('npm')
    expect(r.report.vulns.map((v) => v.name)).toEqual(['minimist', 'lodash'])
  })

  it('senza lockfile o senza package.json spiega cosa manca', async () => {
    const { id } = await makeRepo({}, {}, false)
    await expect(au.auditRun(id)).rejects.toThrow(/lockfile/)
    const { id: id2, root } = await makeRepo()
    await fs.rm(path.join(root, 'package.json'))
    await expect(au.auditRun(id2)).rejects.toThrow(/package\.json/)
  })

  it('la correzione rifiuta un lockfile con modifiche non committate', async () => {
    const { id, root } = await makeRepo()
    await fs.appendFile(path.join(root, 'package-lock.json'), '\n')
    await expect(au.auditFix(id, 'run1')).rejects.toThrow(/non committate/)
  })

  it('la correzione esegue «npm audit fix», mostra l’output e rifà l’audit', async () => {
    const { id, root } = await makeRepo()
    const r = await au.auditFix(id, 'run1')
    expect(r.ok).toBe(true)
    expect(r.before.total).toBe(2)
    expect(r.after?.total).toBe(0)
    expect(store.output.join('')).toContain('$ npm audit fix')
    expect(store.output.join('')).toContain('aggiornato')
    expect(sh(root, 'status', '--porcelain')).toContain('package-lock.json')
    expect(await fs.readFile(log, 'utf-8')).toContain('audit fix')
  })

  it('la correzione forzata esegue «npm audit fix --force»', async () => {
    const { id } = await makeRepo()
    const r = await au.auditFix(id, 'run1', true)
    expect(r.ok).toBe(true)
    expect(store.output.join('')).toContain('$ npm audit fix --force')
    expect(r.note).toMatch(/forzata/)
  })

  it('migrazione: manda solo le righe di import, non i file riservati né i segreti', async () => {
    const { id } = await makeRepo(
      {},
      {
        'src/b.ts': "const k = require('lodash') // sk-abcdefghijklmnopqrstuvwxyz0123\n",
        'notes.md': "usa 'lodash' qui\n",
      },
    )
    store.answers.push({ guide: '# Guida\n\nPassi.' })
    const out = await au.auditMigration(id, {
      name: 'lodash',
      from: '4.17.15',
      to: '5.0.0',
      title: 'Problema',
      direct: true,
    })
    expect(out).toEqual({ guide: '# Guida\n\nPassi.', usages: 3 })
    const prompt = store.prompts[0] ?? ''
    expect(prompt).toContain("src/a.ts:1: import _ from 'lodash'")
    expect(prompt).toContain('lodash/fp')
    expect(prompt).not.toContain('.env')
    expect(prompt).not.toContain('abcdefghijklmnopqrstuvwxyz0123')
    expect(prompt).not.toContain('package.json:')
  })

  it('migrazione: nome non valido, repo bloccata e risposta vuota', async () => {
    const { id } = await makeRepo()
    await expect(au.auditMigration(id, { name: '--force' })).rejects.toThrow(/non valido/)
    await expect(au.auditMigration(id, { name: 'a b' })).rejects.toThrow(/non valido/)
    const { id: blocked } = await makeRepo({ aiBlocked: true })
    await expect(au.auditMigration(blocked, { name: 'lodash' })).rejects.toThrow(/Non inviare/)
    store.answers.push({ guide: ' ' })
    await expect(au.auditMigration(id, { name: 'lodash' })).rejects.toThrow(/non ha restituito/)
    expect(store.prompts).toHaveLength(1)
  })
})
