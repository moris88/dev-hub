import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { GitRepo } from '@shared/git'
import { stripSignatures } from '@shared/git-commit-prompt'
import { prepareDiff } from '@shared/git-diff'
import {
  type AiVersion,
  buildNotesPrompt,
  buildVersionPrompt,
  type ChangelogPreview,
  detectPrefix,
  hasChangelogVersion,
  insertChangelog,
  latestVersionTag,
  MAX_RELEASE_COMMITS,
  parseAiVersion,
  parseConventional,
  parseReleaseNotes,
  parseStepInput,
  RELEASE_ID_LENGTH,
  RELEASE_NOTES_SYSTEM,
  type ReleaseAiPreview,
  type ReleaseCheck,
  type ReleaseCommit,
  type ReleaseContext,
  type ReleaseNotes,
  type ReleaseStepResult,
  SECTION_LABELS,
  setPackageVersion,
  suggestVersion,
  type TagCreateInput,
  type TagCreateResult,
  type TagInfo,
  tagMessage,
  VERSION_SYSTEM,
  validateTagName,
} from '@shared/git-release'
import { getStorage } from './app-config'
import { findRepo, repoPath, status } from './git'
import { gitCallTool as callTool } from './git-ai-engine'
import { runGit, runGitOk } from './git-run'
import { defaultBranch } from './git-sync'

const str = (description: string) => ({ type: 'string', description })

const NOTES_TOOL = {
  name: 'submit_release_notes',
  description: 'Consegna le note di rilascio.',
  input_schema: {
    type: 'object' as const,
    properties: {
      title: str('Titolo breve della release'),
      summary: str('2-4 frasi sul tema principale'),
      sections: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            key: { type: 'string', enum: Object.keys(SECTION_LABELS) },
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  text: str('Voce scritta per chi usa il prodotto'),
                  commits: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'Identificatori dei commit',
                  },
                  pr: { type: 'number', description: 'Numero della PR, se citato nei messaggi' },
                },
                required: ['text', 'commits'],
              },
            },
          },
          required: ['key', 'items'],
        },
      },
      breaking: { type: 'array', items: { type: 'string' }, description: 'Cosa devono cambiare gli utenti' },
    },
    required: ['title', 'summary', 'sections'],
  },
}

const HASH = /^[0-9a-f]{40}$/
const REMOTE_TIMEOUT = 60_000
const UNCLEAR_DIFFS = 10

const gitDir = async (cwd: string) =>
  (await runGitOk(cwd, ['rev-parse', '--absolute-git-dir'], { timeoutMs: 10_000 })).stdout.trim()

// ───────── Tag ─────────

const TAG_FORMAT = [
  '%(refname:short)',
  '%(objecttype)',
  '%(objectname)',
  '%(*objectname)',
  '%(creatordate:iso-strict)',
  '%(contents:subject)',
].join('%1f')

async function remoteTagNames(cwd: string): Promise<Set<string> | null> {
  const r = await runGit(cwd, ['ls-remote', '--tags', '--refs', 'origin'], { timeoutMs: REMOTE_TIMEOUT })
  if (r.code !== 0) return null
  return new Set(
    r.stdout
      .split('\n')
      .map((l) => /refs\/tags\/(.+)$/.exec(l.trim())?.[1])
      .filter((n): n is string => !!n),
  )
}

async function readTags(cwd: string, remote: boolean): Promise<TagInfo[]> {
  const out = await runGitOk(
    cwd,
    ['for-each-ref', '--sort=-creatordate', `--format=${TAG_FORMAT}`, 'refs/tags'],
    { timeoutMs: 20_000 },
  )
  const pushed = remote ? await remoteTagNames(cwd) : null
  return out.stdout
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [name = '', type = '', obj = '', deref = '', date = '', subject = ''] = line.split('\x1f')
      const commit = deref || obj
      return {
        name,
        kind: type === 'tag' ? ('annotated' as const) : ('lightweight' as const),
        commit,
        shortCommit: commit.slice(0, 7),
        date,
        subject,
        pushed: pushed ? pushed.has(name) : null,
      }
    })
}

/** Tag della repo, dal più recente; con `remote` confronta con origin (può mancare se si è offline). */
export async function tagList(id: string, remote: unknown): Promise<TagInfo[]> {
  return readTags(await repoPath(id), remote === true)
}

async function checkName(cwd: string, raw: unknown): Promise<string> {
  const name = typeof raw === 'string' ? raw.trim() : ''
  const problem = validateTagName(name)
  if (problem) throw new Error(problem)
  const r = await runGit(cwd, ['check-ref-format', `refs/tags/${name}`], { timeoutMs: 10_000 })
  if (r.code !== 0) throw new Error('Git non accetta questo nome di tag.')
  return name
}

const tagExists = async (cwd: string, name: string) =>
  (await runGit(cwd, ['rev-parse', '--verify', '--quiet', `refs/tags/${name}`], { timeoutMs: 10_000 }))
    .code === 0

/** Crea un tag annotato su HEAD o su un commit; non sovrascrive mai un tag esistente. */
export async function tagCreate(id: string, raw: unknown): Promise<TagCreateResult> {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<TagCreateInput>
  const cwd = await repoPath(id)
  const name = await checkName(cwd, input.name)
  if (await tagExists(cwd, name)) throw new Error(`Il tag «${name}» esiste già: non viene mai spostato.`)
  const message = stripSignatures(typeof input.message === 'string' ? input.message : '').trim()
  if (!message) throw new Error('Scrivi il messaggio del tag.')
  const target = input.commit === 'HEAD' || input.commit === undefined ? 'HEAD' : input.commit
  if (target !== 'HEAD' && !(typeof target === 'string' && HASH.test(target)))
    throw new Error('Commit non valido.')
  const resolved = await runGit(cwd, ['rev-parse', '--verify', '--quiet', `${target}^{commit}`], {
    timeoutMs: 10_000,
  })
  if (resolved.code !== 0) throw new Error('Il commit non esiste.')
  const commit = resolved.stdout.trim()

  const warnings: string[] = []
  const st = await status(id)
  if (st.files.some((f) => f.index !== null || (f.worktree !== null && f.worktree !== 'untracked')))
    warnings.push(
      'Ci sono modifiche non committate: il tag punta all’ultimo commit, non include il lavoro in corso.',
    )
  const onRemote = await runGit(cwd, ['branch', '-r', '--contains', commit], { timeoutMs: 20_000 })
  if (!onRemote.stdout.trim())
    warnings.push('Il commit non è ancora su nessun ramo remoto: fai il push prima di pubblicare il tag.')

  const dir = path.join(await gitDir(cwd), 'devhub-tag')
  await fs.mkdir(dir, { recursive: true })
  const file = path.join(dir, 'message.txt')
  await fs.writeFile(file, `${message}\n`, 'utf-8')
  try {
    await runGitOk(cwd, ['tag', '-a', '--cleanup=whitespace', '-F', file, name, commit], {
      exclusive: true,
      timeoutMs: 20_000,
    })
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
  const tag = (await readTags(cwd, false)).find((t) => t.name === name)
  if (!tag) throw new Error('Il tag è stato creato ma non lo trovo.')
  return { tag, warnings }
}

/** Elimina un tag in locale o, a parte, dal remoto. */
export async function tagDelete(id: string, rawName: unknown, remote: unknown): Promise<void> {
  const cwd = await repoPath(id)
  const name = await checkName(cwd, rawName)
  if (remote === true) {
    await runGitOk(cwd, ['push', 'origin', `:refs/tags/${name}`], {
      exclusive: true,
      timeoutMs: REMOTE_TIMEOUT,
    })
    return
  }
  if (!(await tagExists(cwd, name))) throw new Error(`Il tag «${name}» non esiste.`)
  await runGitOk(cwd, ['tag', '-d', name], { exclusive: true, timeoutMs: 20_000 })
}

/** Pubblica un tag (o tutti, con `null`) su origin, mai in modo forzato. */
export async function tagPush(id: string, rawName: unknown): Promise<string> {
  const cwd = await repoPath(id)
  if (rawName === null || rawName === undefined) {
    await runGitOk(cwd, ['push', 'origin', '--tags'], { exclusive: true, timeoutMs: REMOTE_TIMEOUT })
    return 'Tutti i tag sono stati pubblicati.'
  }
  const name = await checkName(cwd, rawName)
  if (!(await tagExists(cwd, name))) throw new Error(`Il tag «${name}» non esiste.`)
  await runGitOk(cwd, ['push', 'origin', `refs/tags/${name}`], { exclusive: true, timeoutMs: REMOTE_TIMEOUT })
  return `Tag «${name}» pubblicato.`
}

// ───────── Contesto di rilascio ─────────

async function commitsSince(
  cwd: string,
  last: string | null,
): Promise<{ commits: ReleaseCommit[]; truncated: boolean }> {
  const range = last ? [`${last}..HEAD`] : []
  const log = await runGitOk(
    cwd,
    [
      'log',
      '--no-merges',
      '--reverse',
      `--max-count=${MAX_RELEASE_COMMITS + 1}`,
      '--format=%H%x1f%h%x1f%s%x1f%b%x1e',
      ...range,
    ],
    { timeoutMs: 30_000 },
  )
  const all = log.stdout
    .split('\x1e')
    .map((c) => c.replace(/^\n+/, ''))
    .filter((c) => c.trim())
    .map((c) => {
      const [hash = '', shortHash = '', subject = '', body = ''] = c.split('\x1f')
      return { hash: hash.trim(), shortHash, subject, body: body.trim() }
    })
  const truncated = all.length > MAX_RELEASE_COMMITS
  return { commits: truncated ? all.slice(all.length - MAX_RELEASE_COMMITS) : all, truncated }
}

/** Tag di partenza, commit nuovi, versione suggerita e controlli prima di rilasciare. */
export async function releaseContext(id: string): Promise<ReleaseContext> {
  const cwd = await repoPath(id)
  const st = await status(id)
  const base = await defaultBranch(cwd)
  const merged = await runGit(cwd, ['tag', '--merged', 'HEAD'], { timeoutMs: 20_000 })
  const all = (await readTags(cwd, false)).map((t) => t.name)
  const last = latestVersionTag(
    merged.stdout
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean),
  )
  const prefix = detectPrefix(all)
  const { commits, truncated } = await commitsSince(cwd, last)
  const dirty = st.files.some((f) => f.index !== null || (f.worktree !== null && f.worktree !== 'untracked'))
  const onReleaseBranch = !!st.branch && (st.branch === base || /^release\//.test(st.branch))
  const checks: ReleaseCheck[] = [
    {
      id: 'clean',
      ok: !dirty,
      text: dirty ? 'Ci sono modifiche non committate.' : 'Albero di lavoro pulito.',
    },
    {
      id: 'branch',
      ok: onReleaseBranch,
      text: onReleaseBranch
        ? `Sei su «${st.branch}».`
        : `Sei su «${st.branch ?? 'HEAD staccato'}»: di solito si rilascia da «${base}» o da un ramo release/*.`,
    },
    {
      id: 'upstream',
      ok: !!st.upstream && st.behind === 0,
      text: !st.upstream
        ? 'Il ramo non ha un upstream.'
        : st.behind > 0
          ? `Mancano ${st.behind} commit dal remoto: fai prima il pull.`
          : 'Allineato con il remoto.',
    },
    {
      id: 'commits',
      ok: commits.length > 0,
      text: commits.length ? `${commits.length} commit dall’ultimo tag.` : 'Nessun commit dall’ultimo tag.',
    },
  ]
  return {
    branch: st.branch,
    defaultBranch: base,
    lastTag: last,
    prefix,
    commits,
    truncated,
    suggestion: suggestVersion(commits, last, prefix),
    checks,
  }
}

// ───────── Note con l'AI ─────────

async function digest(repo: GitRepo, cwd: string, commits: ReleaseCommit[], excludePaths: string[]) {
  if (repo.aiBlocked)
    throw new Error('Questa repo è segnata come «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.')
  const unclear = commits.filter((c) => !parseConventional(c.subject, c.body).type).slice(0, UNCLEAR_DIFFS)
  const files = new Map<string, { path: string; additions: number; deletions: number; truncated: boolean }>()
  const excluded = new Map<string, { path: string; reason: string }>()
  const secrets: ReleaseAiPreview['secrets'] = []
  const diffs = new Map<string, string>()
  let tokens = 0
  for (const c of unclear) {
    const patch = await runGitOk(
      cwd,
      [
        'show',
        '--format=',
        '-U2',
        '--no-color',
        '--no-ext-diff',
        '--no-textconv',
        '--submodule=short',
        c.hash,
      ],
      {
        timeoutMs: 30_000,
        maxOutput: 4 * 1024 * 1024,
      },
    )
    const p = prepareDiff(patch.stdout, {
      aiExclude: repo.aiExclude,
      secretAllow: repo.secretAllow,
      excludePaths,
      maxTokens: 1_500,
    })
    for (const f of p.included) {
      const prev = files.get(f.path)
      files.set(
        f.path,
        prev
          ? {
              ...prev,
              additions: prev.additions + f.additions,
              deletions: prev.deletions + f.deletions,
              truncated: prev.truncated || f.truncated,
            }
          : f,
      )
    }
    for (const e of p.excluded) excluded.set(e.path, e)
    secrets.push(...p.secrets)
    tokens += p.tokens
    diffs.set(c.hash, p.text)
  }
  const summary: ReleaseAiPreview = {
    commits: commits.length,
    withDiff: unclear.length,
    included: [...files.values()],
    excluded: [...excluded.values()],
    secrets,
    tokens,
  }
  return { diffs, summary }
}

const cleanPaths = (list: unknown): string[] =>
  Array.isArray(list) ? list.filter((p): p is string => typeof p === 'string').slice(0, 5000) : []

/** Cosa verrebbe inviato all'AI per scrivere le note, senza inviare nulla. */
export async function releaseAiPreview(id: string, excludePaths: unknown): Promise<ReleaseAiPreview> {
  const repo = await findRepo(id)
  const ctx = await releaseContext(id)
  return (await digest(repo, await repoPath(id), ctx.commits, cleanPaths(excludePaths))).summary
}

/** Note di rilascio scritte dall'AI per chi usa il prodotto; ogni voce deve riferirsi a commit veri. */
export async function releaseNotes(id: string, raw: unknown): Promise<ReleaseNotes & { message: string }> {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const version = typeof input.version === 'string' ? input.version.trim() : ''
  const problem = validateTagName(version)
  if (problem) throw new Error(problem)
  const repo = await findRepo(id)
  const cwd = await repoPath(id)
  const ctx = await releaseContext(id)
  if (!ctx.commits.length) throw new Error('Non ci sono commit nuovi da raccontare.')
  const { diffs, summary } = await digest(repo, cwd, ctx.commits, cleanPaths(input.excludePaths))
  if (summary.secrets.length)
    throw new Error(
      `Possibili segreti in: ${[...new Set(summary.secrets.map((s) => s.path))].join(', ')}. Escludili dall’invio per continuare.`,
    )
  const settings = await getStorage().readSettings()
  const { input: out } = await callTool(
    RELEASE_NOTES_SYSTEM,
    buildNotesPrompt({
      language: settings.git.commitLanguage,
      version,
      previous: ctx.lastTag,
      commits: ctx.commits.map((c) => ({
        id: c.hash.slice(0, RELEASE_ID_LENGTH),
        subject: c.subject,
        body: c.body,
        diff: diffs.get(c.hash) ?? '',
      })),
    }),
    NOTES_TOOL,
    6_000,
  )
  const notes = parseReleaseNotes(out, ctx.commits)
  return { ...notes, message: tagMessage(version, notes) }
}

const VERSION_TOOL = {
  name: 'submit_version',
  description: 'Consegna la versione proposta.',
  input_schema: {
    type: 'object' as const,
    properties: {
      version: str('Versione completa, es. v1.4.0'),
      reason: str('Perché questo incremento, una frase'),
      message: str('Messaggio del tag annotato, una riga'),
    },
    required: ['version', 'reason', 'message'],
  },
}

/**
 * Versione e messaggio del tag proposti dall'AI leggendo solo i messaggi dei commit dall'ultimo tag (niente diff,
 * niente file). Rifiuta se la repo è «Non inviare all'AI»; la risposta è controllata e, se non è una versione
 * valida e successiva all'ultima, si dice di usare il suggerimento dai commit.
 */
export async function releaseAiVersion(id: string): Promise<AiVersion> {
  const repo = await findRepo(id)
  if (repo.aiBlocked) throw new Error('Questa repo è segnata «Non inviare all’AI».')
  const ctx = await releaseContext(id)
  if (!ctx.commits.length) throw new Error('Non ci sono commit dopo l’ultimo tag.')
  const settings = await getStorage().readSettings()
  const { input } = await callTool(
    VERSION_SYSTEM,
    buildVersionPrompt({
      language: settings.git.commitLanguage,
      last: ctx.lastTag,
      prefix: ctx.prefix,
      commits: ctx.commits.slice(-80).map((c) => ({ subject: c.subject, body: c.body })),
    }),
    VERSION_TOOL,
    600,
  )
  const v = parseAiVersion(input, ctx.lastTag, ctx.prefix)
  if (!v) throw new Error('L’AI non ha proposto una versione valida: usa il suggerimento dai commit.')
  return v
}

// ───────── Esecuzione a passi ─────────

/** Il CHANGELOG esiste già? Contiene già questa versione? */
export async function releaseChangelogInfo(id: string, versionRaw: unknown): Promise<ChangelogPreview> {
  const cwd = await repoPath(id)
  const version = typeof versionRaw === 'string' ? versionRaw.trim() : ''
  const existing = await fs.readFile(path.join(cwd, 'CHANGELOG.md'), 'utf-8').catch(() => null)
  return { exists: existing !== null, duplicate: hasChangelogVersion(existing, version), entry: '' }
}

const dirtyTracked = async (id: string) =>
  (await status(id)).files.some(
    (f) => f.index !== null || (f.worktree !== null && f.worktree !== 'untracked'),
  )

/** Un passo alla volta (changelog → tag → push): l'utente può fermarsi dopo ciascuno. */
export async function releaseStep(id: string, raw: unknown): Promise<ReleaseStepResult> {
  const input = parseStepInput(raw)
  const cwd = await repoPath(id)
  const st = await status(id)
  if (st.operation) throw new Error(`C’è già un’operazione a metà (${st.operation}): concludila prima.`)
  if (!st.branch) throw new Error('Sei su un HEAD staccato: passa a un ramo prima di rilasciare.')

  if (input.step === 'changelog') {
    if (!input.changelogEntry.trim() && !input.updatePackageJson)
      throw new Error('Non c’è niente da scrivere.')
    if (await dirtyTracked(id))
      throw new Error('Ci sono modifiche non committate: committale o accantonale prima.')
    const add: string[] = []
    if (input.changelogEntry.trim()) {
      const file = path.join(cwd, 'CHANGELOG.md')
      const existing = await fs.readFile(file, 'utf-8').catch(() => null)
      if (hasChangelogVersion(existing, input.version))
        throw new Error(`Il CHANGELOG ha già una voce per ${input.version}.`)
      await fs.writeFile(file, insertChangelog(existing, input.changelogEntry), 'utf-8')
      add.push('CHANGELOG.md')
    }
    if (input.updatePackageJson) {
      const file = path.join(cwd, 'package.json')
      const json = await fs.readFile(file, 'utf-8').catch(() => null)
      const next = json === null ? null : setPackageVersion(json, input.version)
      if (next === null) throw new Error('Non trovo il campo «version» in package.json.')
      await fs.writeFile(file, next, 'utf-8')
      add.push('package.json')
    }
    await runGitOk(cwd, ['add', '--', ...add], { exclusive: true, timeoutMs: 20_000 })
    await runGitOk(cwd, ['commit', '-m', `chore(release): ${input.version}`], {
      exclusive: true,
      timeoutMs: 120_000,
    })
    const head = (await runGitOk(cwd, ['rev-parse', 'HEAD'], { timeoutMs: 10_000 })).stdout.trim()
    return {
      step: 'changelog',
      commit: head,
      message: `Commit «chore(release): ${input.version}» creato (${add.join(', ')}).`,
    }
  }

  if (input.step === 'tag') {
    const r = await tagCreate(id, { name: input.version, commit: 'HEAD', message: input.message })
    return {
      step: 'tag',
      commit: r.tag.commit,
      message: [`Tag «${input.version}» creato.`, ...r.warnings].join(' '),
    }
  }

  if (!(await tagExists(cwd, input.version)))
    throw new Error(`Il tag «${input.version}» non esiste ancora: crealo prima.`)
  await runGitOk(cwd, ['push', 'origin', 'HEAD', `refs/tags/${input.version}`], {
    exclusive: true,
    timeoutMs: 120_000,
  })
  return { step: 'push', commit: null, message: `Ramo «${st.branch}» e tag «${input.version}» pubblicati.` }
}
