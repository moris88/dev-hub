import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type GitRepo, type HookCommand, hooksHash, normalizeHooks } from '@shared/git'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({
  repos: new Map<string, unknown>(),
  settings: { git: { verifyConventional: true, commitLanguage: 'it' } },
}))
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

import * as git from '../src/main/services/git'
import { setOutputSink } from '../src/main/services/git-hooks'

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'pipe' }).toString()
const q = (p: string) => (process.platform === 'win32' ? `"${p}"` : `'${p}'`)

// Git vero: sul runner Windows della CI processi lenti e file in parallelo superano i limiti predefiniti.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })
describe.skipIf(!hasGit)('git: stage, commit e hook con una repo vera', () => {
  let tmp = ''
  let root = ''
  let repo: GitRepo
  const node = q(process.execPath)
  let failScript = ''
  let okScript = ''
  let editMsgScript = ''

  const setHooks = async (hooks: Parameters<typeof normalizeHooks>[0], trust = true) => {
    const normalized = normalizeHooks(hooks)
    const current = store.repos.get(repo.id) as GitRepo
    store.repos.set(repo.id, {
      ...current,
      hooks: normalized,
      hooksTrust: trust ? hooksHash(normalized) : '',
    })
  }
  const hook = (command: string, extra: Partial<HookCommand> = {}) => ({
    command,
    ...extra,
  })

  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-git2-')))
    root = path.join(tmp, 'repo')
    await fs.mkdir(root)
    sh(root, 'init', '-q', '-b', 'main')
    sh(root, 'config', 'user.name', 'Test')
    sh(root, 'config', 'user.email', 't@test.it')
    // Ignora `core.autocrlf` globale: su Windows riscriverebbe i fine riga.
    sh(root, 'config', 'core.autocrlf', 'false')
    await fs.writeFile(path.join(root, 'a.txt'), 'uno\n')
    await fs.writeFile(path.join(tmp, 'fail.js'), 'console.log("controllo fallito"); process.exit(3)')
    await fs.writeFile(path.join(tmp, 'ok.js'), 'console.log("tutto bene")')
    await fs.writeFile(
      path.join(tmp, 'edit.js'),
      'const fs=require("fs");fs.appendFileSync(process.argv[2],"\\nRefs: #12\\n")',
    )
    failScript = `${node} ${q(path.join(tmp, 'fail.js'))}`
    okScript = `${node} ${q(path.join(tmp, 'ok.js'))}`
    editMsgScript = `${node} ${q(path.join(tmp, 'edit.js'))} {msgFile}`
    repo = await git.addRepo(root)
  })

  afterAll(async () => {
    await fs.rm(tmp, { recursive: true, force: true })
  })

  beforeEach(() => {
    store.settings.git.verifyConventional = true
    setOutputSink(null)
  })

  it('mette in stage e toglie dallo stage, anche in una repo senza commit', async () => {
    await git.stage(repo.id, ['a.txt'])
    expect((await git.status(repo.id)).files[0]).toMatchObject({
      path: 'a.txt',
      index: 'added',
    })
    await git.unstage(repo.id, ['a.txt'])
    expect((await git.status(repo.id)).files[0]).toMatchObject({
      path: 'a.txt',
      index: null,
      worktree: 'untracked',
    })
    await git.stage(repo.id, null)
    expect((await git.status(repo.id)).files[0]?.index).toBe('added')
    await git.unstage(repo.id, null)
    expect((await git.status(repo.id)).files[0]?.index).toBeNull()
  })

  it('rifiuta percorsi fuori dalla repo e non espande i caratteri jolly', async () => {
    for (const p of ['../fuori.txt', '/etc/passwd', 'C:\\x', 'a/../../x', '', '.'])
      await expect(git.stage(repo.id, [p])).rejects.toThrow(/non valido/)
    await expect(git.stage(repo.id, [])).rejects.toThrow(/Nessun file/)
    // «*» è un nome di file, non un pattern: non ne esiste nessuno, quindi non si mette in stage niente
    await expect(git.stage(repo.id, ['*'])).rejects.toThrow(/Nessun file corrisponde a «\*»/)
  })

  it('mostra il diff di file in stage, modificati e non tracciati', async () => {
    const untracked = await git.fileDiff(repo.id, {
      path: 'a.txt',
      kind: 'untracked',
    })
    expect(untracked.patch).toContain('+uno')
    expect(untracked.binary).toBe(false)
    await git.stage(repo.id, ['a.txt'])
    expect((await git.fileDiff(repo.id, { path: 'a.txt', kind: 'staged' })).patch).toContain('+uno')
    await git.unstage(repo.id, ['a.txt'])
    await expect(git.fileDiff(repo.id, { path: '../x', kind: 'staged' })).rejects.toThrow(/non valido/)
  })

  it('un segreto nello stage blocca il commit, anche con «salta gli hook», finché non è un falso positivo', async () => {
    const headOf = () => {
      try {
        return sh(root, 'rev-parse', '-q', '--verify', 'HEAD').trim()
      } catch {
        return ''
      }
    }
    const before = headOf()
    await fs.writeFile(
      path.join(root, 'config.ts'),
      'export const t = "ghp_abcdefghijklmnopqrstuvwxyz0123456789"\n',
    )
    await git.stage(repo.id, ['config.ts'])
    try {
      const blocked = await git.commit(repo.id, {
        message: 'feat: config',
        runId: 'r',
        skipHooks: false,
      })
      expect(blocked).toMatchObject({ ok: false, reason: 'secrets' })
      if (blocked.ok) throw new Error('il commit doveva essere bloccato')
      expect(blocked.secrets?.[0]?.excerpt).toBe('export const t = "••••••"')
      expect(JSON.stringify(blocked)).not.toContain('ghp_abcdef')
      const skipped = await git.commit(repo.id, {
        message: 'feat: config',
        runId: 'r',
        skipHooks: true,
      })
      expect(skipped).toMatchObject({ ok: false, reason: 'secrets' })
      expect(headOf()).toBe(before)
      // Dopo la conferma del falso positivo il commit passa.
      const marks = blocked.secrets?.map((s) => s.mark) ?? []
      store.repos.set(repo.id, {
        ...(store.repos.get(repo.id) as GitRepo),
        secretAllow: marks,
      })
      const ok = await git.commit(repo.id, {
        message: 'feat: config',
        runId: 'r',
        skipHooks: false,
      })
      expect(ok.ok).toBe(true)
    } finally {
      // Il commit di prova e il file non restano per i test successivi.
      store.repos.set(repo.id, {
        ...(store.repos.get(repo.id) as GitRepo),
        secretAllow: [],
      })
      if (headOf() !== before) {
        if (before) sh(root, 'reset', '-q', '--hard', before)
        else sh(root, 'update-ref', '-d', 'HEAD')
      }
      sh(root, 'rm', '--cached', '-q', '--ignore-unmatch', 'config.ts')
      await fs.rm(path.join(root, 'config.ts'), { force: true })
    }
  })

  it('non committa senza messaggio, senza file in stage o con messaggio fuori standard', async () => {
    expect(
      await git.commit(repo.id, {
        message: '  ',
        skipHooks: false,
        runId: 'r',
      }),
    ).toMatchObject({
      ok: false,
      reason: 'empty',
    })
    expect(
      await git.commit(repo.id, {
        message: 'feat: uno',
        skipHooks: false,
        runId: 'r',
      }),
    ).toMatchObject({
      ok: false,
      reason: 'nothing-staged',
    })
    await git.stage(repo.id, ['a.txt'])
    const bad = await git.commit(repo.id, {
      message: 'fatto cose',
      skipHooks: false,
      runId: 'r',
    })
    expect(bad).toMatchObject({ ok: false, reason: 'validation' })
    if (!bad.ok) expect(bad.problems.length).toBeGreaterThan(0)
    await expect(git.log(repo.id, { limit: 5, skip: 0 })).resolves.toMatchObject({ commits: [] })
  })

  it('con la verifica disattivata accetta qualsiasi messaggio', async () => {
    store.settings.git.verifyConventional = false
    const out = await git.commit(repo.id, {
      message: 'primo commit libero',
      skipHooks: false,
      runId: 'r',
    })
    expect(out).toMatchObject({ ok: true, subject: 'primo commit libero' })
    expect((await git.log(repo.id, { limit: 5, skip: 0 })).commits).toHaveLength(1)
  })

  it('scarta le modifiche: ripristina i tracciati ed elimina i non tracciati', async () => {
    await fs.writeFile(path.join(root, 'a.txt'), 'cambiato\n')
    await fs.writeFile(path.join(root, 'temp.txt'), 'x')
    await git.discard(repo.id, ['a.txt', 'temp.txt'])
    expect(await fs.readFile(path.join(root, 'a.txt'), 'utf-8')).toBe('uno\n')
    await expect(fs.access(path.join(root, 'temp.txt'))).rejects.toThrow()
    await expect(git.discard(repo.id, ['a.txt'])).rejects.toThrow(/Nessuna modifica/)
  })

  it('un hook pre-commit bloccante che fallisce ferma il commit e riporta l’output', async () => {
    await fs.writeFile(path.join(root, 'b.txt'), 'due\n')
    await git.stage(repo.id, ['b.txt'])
    await setHooks({
      preCommit: [hook(okScript, { label: 'Ok' }), hook(failScript, { label: 'Lint' }), hook(okScript)],
    })
    const out = await git.commit(repo.id, {
      message: 'feat: due',
      skipHooks: false,
      runId: 'r',
    })
    expect(out).toMatchObject({
      ok: false,
      reason: 'hook',
      stage: 'preCommit',
    })
    if (out.ok) throw new Error('atteso fallimento')
    expect(out.hooks.map((h) => h.status)).toEqual(['ok', 'failed', 'skipped'])
    expect(out.hooks[0]?.output).toContain('tutto bene')
    expect(out.hooks[1]).toMatchObject({ code: 3 })
    expect(out.hooks[1]?.output).toContain('controllo fallito')
    expect((await git.log(repo.id, { limit: 5, skip: 0 })).commits).toHaveLength(1)
  })

  it('un hook non bloccante che fallisce è solo un avviso', async () => {
    await setHooks({
      preCommit: [hook(failScript, { label: 'Facoltativo', blocking: false })],
    })
    const out = await git.commit(repo.id, {
      message: 'feat: due',
      skipHooks: false,
      runId: 'r',
    })
    expect(out.ok).toBe(true)
    if (out.ok) expect(out.hooks[0]).toMatchObject({ status: 'failed', blocking: false })
  })

  it('i comandi disattivati non girano e «salta gli hook» li esclude', async () => {
    await fs.writeFile(path.join(root, 'c.txt'), 'tre\n')
    await git.stage(repo.id, ['c.txt'])
    await setHooks({
      preCommit: [hook(failScript, { enabled: false }), hook(failScript)],
    })
    const skipped = await git.commit(repo.id, {
      message: 'feat: tre',
      skipHooks: true,
      runId: 'r',
    })
    expect(skipped).toMatchObject({ ok: true, hooks: [] })
  })

  it('un hook commit-msg può correggere il messaggio', async () => {
    await fs.writeFile(path.join(root, 'd.txt'), 'quattro\n')
    await git.stage(repo.id, ['d.txt'])
    await setHooks({ commitMsg: [hook(editMsgScript, { label: 'Ticket' })] })
    const out = await git.commit(repo.id, {
      message: 'feat: quattro',
      skipHooks: false,
      runId: 'r',
    })
    expect(out.ok).toBe(true)
    const body = sh(root, 'log', '-1', '--format=%B').trim()
    expect(body).toBe('feat: quattro\n\nRefs: #12')
  })

  it('rifiuta comandi non approvati (per esempio dopo un import)', async () => {
    await fs.writeFile(path.join(root, 'e.txt'), 'cinque\n')
    await git.stage(repo.id, ['e.txt'])
    await setHooks({ preCommit: [hook(okScript)] }, false)
    expect(
      await git.commit(repo.id, {
        message: 'feat: cinque',
        skipHooks: false,
        runId: 'r',
      }),
    ).toMatchObject({
      ok: false,
      reason: 'untrusted',
    })
    await git.trustHooks(repo.id)
    expect(
      (
        await git.commit(repo.id, {
          message: 'feat: cinque',
          skipHooks: false,
          runId: 'r',
        })
      ).ok,
    ).toBe(true)
  })

  it('salvare i comandi dall’interfaccia li approva e l’output arriva in diretta', async () => {
    const saved = await git.saveHooks(repo.id, normalizeHooks({ prePush: [hook(okScript, { label: 'Ok' })] }))
    expect(saved.hooksTrust).toBe(hooksHash(saved.hooks))
    const events: string[] = []
    setOutputSink((e) => events.push(`${e.runId}:${e.stream}:${e.text.trim()}`))
    const run = await git.testHooks(repo.id, 'prePush', 'prova-1')
    expect(run).toMatchObject({ stage: 'prePush', ok: true })
    expect(events).toContain('prova-1:stdout:tutto bene')
  })

  it('interrompe i comandi che superano il tempo massimo', async () => {
    // Il minimo selezionabile è 30 s: il comando dorme più a lungo, così scatta il limite.
    const sleeper = `${node} -e "setTimeout(()=>{},60000)"`
    await git.saveHooks(repo.id, normalizeHooks({ prePush: [hook(sleeper, { timeoutSec: 30 })] }))
    const run = await git.testHooks(repo.id, 'prePush', 'prova-2')
    expect(run.ok).toBe(false)
    expect(run.results[0]?.status).toBe('timeout')
  }, 45_000)

  it('si ferma se Git non conosce l’identità dell’utente', async () => {
    const other = path.join(tmp, 'senza-identita')
    await fs.mkdir(other)
    sh(other, 'init', '-q', '-b', 'main')
    sh(other, 'config', 'user.useConfigOnly', 'true')
    await fs.writeFile(path.join(other, 'x.txt'), 'x')
    const r = await git.addRepo(other)
    await git.stage(r.id, ['x.txt'])
    // Isola la configurazione globale e di sistema, che potrebbe contenere nome ed email.
    const emptyConfig = path.join(tmp, 'empty.gitconfig')
    await fs.writeFile(emptyConfig, '')
    vi.stubEnv('GIT_CONFIG_GLOBAL', emptyConfig)
    vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1')
    try {
      const out = await git.commit(r.id, {
        message: 'feat: x',
        skipHooks: false,
        runId: 'r',
      })
      expect(out).toMatchObject({ ok: false, reason: 'git' })
    } finally {
      vi.unstubAllEnvs()
    }
  })
})
