import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { GitRepo, HookResult } from '@shared/git'
import { hooksNeedTrust } from '@shared/git'
import {
  BRANCH_FORMAT,
  type BranchCreateInput,
  type BranchInfo,
  isProtectedBranch,
  type MergeInput,
  type MergeOutcome,
  type MergePreview,
  type PullInput,
  type PushInput,
  parseBranches,
  parseStashList,
  STASH_FORMAT,
  type StashEntry,
  type StashOutcome,
  type StashPushInput,
  type SwitchInput,
  type SwitchOutcome,
  type SyncOutcome,
  validateBranchName,
} from '@shared/git-branch'
import { explainGitError } from '@shared/git-parse'
import { NATIVE_PRE_PUSH_ID } from '@shared/git-push'
import { emitOutput, runHooks } from './git-hooks'
import { isRunCancelled, runGit, runGitOk } from './git-run'

const NETWORK_TIMEOUT = 10 * 60_000
const REF_PATTERN = /^[\w][\w./@{}+-]*$/

const out = (r: { stdout: string; stderr: string }) => `${r.stderr}\n${r.stdout}`

function streamer(repoId: string, runId: string) {
  return (text: string) => emitOutput({ repoId, runId, hookId: 'sync', stream: 'stderr', text })
}

async function ok(cwd: string, args: string[]): Promise<boolean> {
  return (await runGit(cwd, args, { timeoutMs: 15_000 })).code === 0
}

/** Ramo predefinito: quello a cui punta `origin/HEAD`, altrimenti `main` o `master` se esistono. */
export async function defaultBranch(cwd: string): Promise<string> {
  const sym = await runGit(cwd, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], {
    timeoutMs: 15_000,
  })
  if (sym.code === 0) {
    const name = sym.stdout.trim().replace(/^origin\//, '')
    if (name) return name
  }
  for (const name of ['main', 'master'])
    if (await ok(cwd, ['show-ref', '--verify', '--quiet', `refs/heads/${name}`])) return name
  return ''
}

export async function currentBranch(cwd: string): Promise<string> {
  const r = await runGit(cwd, ['symbolic-ref', '--short', '-q', 'HEAD'], { timeoutMs: 15_000 })
  return r.code === 0 ? r.stdout.trim() : ''
}

async function upstreamOf(cwd: string): Promise<string> {
  const r = await runGit(cwd, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], {
    timeoutMs: 15_000,
  })
  return r.code === 0 ? r.stdout.trim() : ''
}

async function remotes(cwd: string): Promise<string[]> {
  const r = await runGit(cwd, ['remote'], { timeoutMs: 15_000 })
  return r.code === 0
    ? r.stdout
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
    : []
}

/** Vero se `git push` eseguirà un hook `pre-push` della repo (anche con `core.hooksPath`, es. husky). */
export const hasNativePrePush = (cwd: string): Promise<boolean> => hasNativeHook(cwd, 'pre-push')

/** Vero se Git eseguirà l'hook `name` della repo (anche con `core.hooksPath`, es. husky). */
export async function hasNativeHook(cwd: string, name: string): Promise<boolean> {
  const r = await runGit(cwd, ['rev-parse', '--git-path', `hooks/${name}`], { timeoutMs: 15_000 })
  if (r.code !== 0) return false
  const file = path.resolve(cwd, r.stdout.trim())
  try {
    const stat = await fs.stat(file)
    if (!stat.isFile() || (process.platform !== 'win32' && !(stat.mode & 0o111))) return false
    // husky 9 crea in `.husky/_` un avvio per ogni hook: conta solo se esiste quello scritto dall'utente.
    const dir = path.dirname(file)
    if (path.basename(dir) === '_' && path.basename(path.dirname(dir)) === '.husky')
      await fs.access(path.join(path.dirname(dir), name))
    return true
  } catch {
    return false
  }
}

// ───────── Rami ─────────

export async function listBranches(cwd: string): Promise<BranchInfo[]> {
  const result = await runGit(cwd, [
    'for-each-ref',
    `--format=${BRANCH_FORMAT}%1e`,
    'refs/heads',
    'refs/remotes',
  ])
  if (result.code !== 0) return []
  const base = await defaultBranch(cwd)
  const merged = new Set<string>()
  if (base) {
    const m = await runGit(cwd, ['branch', '-a', '--merged', base, '--format=%(refname:short)'])
    if (m.code === 0) for (const l of m.stdout.split('\n')) if (l.trim()) merged.add(l.trim())
  }
  return parseBranches(result.stdout, merged)
}

async function assertValidName(cwd: string, name: string): Promise<void> {
  const local = validateBranchName(name)
  if (local) throw new Error(local)
  if (!(await ok(cwd, ['check-ref-format', '--branch', name])))
    throw new Error('Nome del ramo non valido per git.')
}

const assertRef = (ref: string): string => {
  if (!REF_PATTERN.test(ref)) throw new Error('Riferimento non valido.')
  return ref
}

export async function createBranch(cwd: string, input: BranchCreateInput): Promise<string> {
  await assertValidName(cwd, input.name)
  if (await ok(cwd, ['show-ref', '--verify', '--quiet', `refs/heads/${input.name}`]))
    throw new Error(`Esiste già un ramo «${input.name}».`)
  const from = input.from.trim() ? [assertRef(input.from.trim())] : []
  const args = input.switchTo ? ['switch', '-c', input.name, ...from] : ['branch', input.name, ...from]
  await runGitOk(cwd, args, { exclusive: true, timeoutMs: 60_000 })
  return input.name
}

export async function renameBranch(cwd: string, from: string, to: string): Promise<void> {
  assertRef(from)
  await assertValidName(cwd, to)
  await runGitOk(cwd, ['branch', '-m', from, to], { exclusive: true, timeoutMs: 30_000 })
}

export async function deleteBranch(cwd: string, name: string, force: boolean): Promise<void> {
  assertRef(name)
  if (name === (await currentBranch(cwd)))
    throw new Error('Non puoi eliminare il ramo su cui ti trovi: cambia ramo prima.')
  if (isProtectedBranch(name, await defaultBranch(cwd)))
    throw new Error('I rami main, master e quello predefinito non si eliminano da qui.')
  await runGitOk(cwd, ['branch', force ? '-D' : '-d', '--', name], { exclusive: true, timeoutMs: 30_000 })
}

export async function deleteRemoteBranch(
  cwd: string,
  remote: string,
  name: string,
  runId: string,
  repoId: string,
) {
  assertRef(remote)
  assertRef(name)
  if (isProtectedBranch(name, await defaultBranch(cwd)))
    throw new Error('I rami main, master e quello predefinito non si eliminano da qui.')
  const r = await runGit(cwd, ['push', remote, '--delete', '--', name], {
    exclusive: true,
    timeoutMs: NETWORK_TIMEOUT,
    onStderr: streamer(repoId, runId),
  })
  if (r.timedOut) throw new Error('Il remoto non ha risposto in tempo.')
  if (r.code !== 0) throw new Error(explainGitError(out(r)))
}

/** Cambia ramo; con `stash` accantona prima le modifiche (e le riapplica dopo, se richiesto). */
export async function switchBranch(cwd: string, input: SwitchInput): Promise<SwitchOutcome> {
  const name = assertRef(input.name)
  const from = (await currentBranch(cwd)) || 'HEAD staccato'
  const hasLocal = await ok(cwd, ['show-ref', '--verify', '--quiet', `refs/heads/${name}`])
  const isRemote = !hasLocal && (await ok(cwd, ['show-ref', '--verify', '--quiet', `refs/remotes/${name}`]))
  const switchArgs = isRemote ? ['switch', '--track', name] : ['switch', name]

  let stashed = false
  if (input.stash) {
    const r = await runGitOk(
      cwd,
      ['stash', 'push', '-u', '-m', `Dev Hub: cambio ramo da ${from} a ${name}`],
      { exclusive: true, timeoutMs: 120_000, literalPathspecs: false },
    )
    stashed = !/No local changes to save/i.test(out(r))
  }
  const result = await runGit(cwd, switchArgs, { exclusive: true, timeoutMs: 120_000 })
  if (result.code !== 0) {
    if (stashed) await runGit(cwd, ['stash', 'pop'], { exclusive: true, timeoutMs: 120_000 })
    throw new Error(explainGitError(out(result)))
  }
  const branch = (await currentBranch(cwd)) || name
  if (!stashed) return { branch, stashKept: false, message: `Ora sei su «${branch}».` }
  if (!input.reapply)
    return { branch, stashKept: true, message: `Ora sei su «${branch}». Le modifiche sono nello stash.` }
  const pop = await runGit(cwd, ['stash', 'pop'], { exclusive: true, timeoutMs: 120_000 })
  if (pop.code !== 0)
    return {
      branch,
      stashKept: true,
      message: `Ora sei su «${branch}», ma riapplicare le modifiche ha dato conflitti: lo stash è rimasto salvo (scheda Stash).`,
    }
  return { branch, stashKept: false, message: `Ora sei su «${branch}», modifiche riapplicate.` }
}

// ───────── Merge locale ─────────

async function mergeInProgress(cwd: string): Promise<boolean> {
  return ok(cwd, ['rev-parse', '-q', '--verify', 'MERGE_HEAD'])
}

/** Cosa succederebbe unendo `source` nel ramo corrente, senza toccare niente. */
export async function mergePreview(cwd: string, source: string): Promise<MergePreview> {
  assertRef(source)
  const target = await currentBranch(cwd)
  if (!target) throw new Error('HEAD è staccato: passa a un ramo prima di unire.')
  if (source === target) throw new Error('Non puoi unire un ramo con se stesso.')
  if (isProtectedBranch(target, await defaultBranch(cwd)))
    throw new Error(
      `Non si unisce dentro «${target}» da qui: main, master e il ramo predefinito si aggiornano con una pull request.`,
    )
  if (!(await ok(cwd, ['rev-parse', '--verify', '--quiet', `${source}^{commit}`])))
    throw new Error(`Il ramo «${source}» non esiste.`)
  const count =
    Number((await runGitOk(cwd, ['rev-list', '--count', `${target}..${source}`])).stdout.trim()) || 0
  const log = await runGitOk(cwd, ['log', '-n', '10', '--format=%h%x1f%s', `${target}..${source}`])
  const commits = log.stdout
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [hash = '', subject = ''] = l.split('\x1f')
      return { hash, subject }
    })
  const fastForward = await ok(cwd, ['merge-base', '--is-ancestor', target, source])
  let blocked: string | null = null
  if (await mergeInProgress(cwd)) blocked = 'C’è già un merge in corso: portalo a termine o annullalo.'
  else {
    const dirty = await runGitOk(cwd, ['status', '--porcelain=v1', '--untracked-files=no'])
    if (dirty.stdout.trim())
      blocked = 'Ci sono modifiche non committate: fai un commit o accantonale prima di unire.'
  }
  return { target, source, count, commits, fastForward, upToDate: count === 0, blocked }
}

/** Unisce `source` nel ramo corrente (`--ff-only` oppure `--no-ff`); su conflitto il merge resta in corso. */
export async function mergeBranch(cwd: string, input: MergeInput): Promise<MergeOutcome> {
  const p = await mergePreview(cwd, input.source)
  const fail = (reason: Extract<MergeOutcome, { ok: false }>['reason'], message: string): MergeOutcome => ({
    ok: false,
    reason,
    message,
  })
  if (p.blocked) return fail('dirty', p.blocked)
  if (p.upToDate) return fail('up-to-date', `«${p.target}» contiene già tutto ciò che c’è in «${p.source}».`)
  if (input.mode === 'ff-only' && !p.fastForward)
    return fail(
      'diverged',
      `«${p.target}» e «${p.source}» sono divergenti: non si può solo avanzare. Scegli «con commit di merge».`,
    )
  const r = await runGit(
    cwd,
    ['merge', input.mode === 'ff-only' ? '--ff-only' : '--no-ff', '--no-edit', p.source],
    {
      exclusive: true,
      timeoutMs: 120_000,
    },
  )
  if (r.code === 0) {
    const ff = input.mode === 'ff-only'
    return {
      ok: true,
      fastForward: ff,
      message: `«${p.source}» integrato in «${p.target}»${ff ? ' (solo avanzamento)' : ' con un commit di merge'}.`,
    }
  }
  if (await mergeInProgress(cwd))
    return fail(
      'conflicts',
      'Il merge ha dei conflitti: risolvili e fai il commit dalla scheda Modifiche, oppure annulla il merge.',
    )
  return fail('error', explainGitError(out(r)))
}

/** Annulla un merge rimasto in corso (per esempio dopo dei conflitti). */
export async function mergeAbort(cwd: string): Promise<void> {
  if (!(await mergeInProgress(cwd))) throw new Error('Non c’è nessun merge in corso.')
  await runGitOk(cwd, ['merge', '--abort'], { exclusive: true, timeoutMs: 60_000 })
}

// ───────── Fetch, pull, push ─────────

const failed = (
  reason: Extract<SyncOutcome, { ok: false }>['reason'],
  message: string,
  extra: Partial<Extract<SyncOutcome, { ok: false }>> = {},
): SyncOutcome => ({ ok: false, reason, message, hooks: [], ...extra })

export async function fetchAll(repo: GitRepo, runId: string): Promise<SyncOutcome> {
  if ((await remotes(repo.path)).length === 0)
    return failed('git', 'Questa repo non ha remoti: aggiungine uno dal terminale.')
  const r = await runGit(repo.path, ['fetch', '--all', '--prune', '--progress'], {
    exclusive: true,
    timeoutMs: NETWORK_TIMEOUT,
    onStderr: streamer(repo.id, runId),
  })
  if (r.timedOut) return failed('git', 'Il remoto non ha risposto in tempo.')
  if (r.code !== 0) return failed('git', explainGitError(out(r)))
  return { ok: true, message: 'Fetch completato.', hooks: [] }
}

export async function pull(repo: GitRepo, input: PullInput): Promise<SyncOutcome> {
  const cwd = repo.path
  if (!(await currentBranch(cwd)))
    return failed('git', 'Sei su un HEAD staccato: passa a un ramo per fare il pull.')
  if (!(await upstreamOf(cwd)))
    return failed('no-upstream', 'Il ramo non ha un upstream: fai prima un push per pubblicarlo.')
  if (!input.autostash) {
    const dirty = await runGit(cwd, ['status', '--porcelain', '--untracked-files=no'])
    if (dirty.stdout.trim())
      return failed(
        'dirty',
        'Ci sono modifiche non committate: committale, oppure usa «Pull accantonando le modifiche».',
      )
  }
  const flag =
    repo.pullStrategy === 'rebase' ? '--rebase' : repo.pullStrategy === 'merge' ? '--no-rebase' : '--ff-only'
  const args = [
    'pull',
    '--progress',
    flag,
    ...(repo.pullStrategy === 'merge' ? ['--no-edit'] : []),
    ...(input.autostash ? ['--autostash'] : []),
  ]
  const r = await runGit(cwd, args, {
    exclusive: true,
    timeoutMs: NETWORK_TIMEOUT,
    onStderr: streamer(repo.id, input.runId),
  })
  if (r.timedOut) return failed('git', 'Il remoto non ha risposto in tempo.')
  if (r.code !== 0) return failed('git', explainGitError(out(r)))
  return {
    ok: true,
    message: /Already up to date/i.test(out(r)) ? 'Già aggiornato.' : 'Pull completato.',
    hooks: [],
  }
}

export async function push(repo: GitRepo, input: PushInput): Promise<SyncOutcome> {
  const cwd = repo.path
  const branch = await currentBranch(cwd)
  if (!branch) return failed('git', 'Sei su un HEAD staccato: passa a un ramo per fare il push.')
  if (repo.pushBlockedBranches.includes(branch))
    return failed(
      'protected',
      `Il push diretto su «${branch}» è bloccato per questa repo: passa da una pull request.`,
    )
  if (input.forceWithLease && isProtectedBranch(branch, await defaultBranch(cwd)))
    return failed('protected', `Il push forzato su «${branch}» non è consentito.`)

  const hooks: HookResult[] = []
  if (!input.skipHooks) {
    if (hooksNeedTrust(repo))
      return failed(
        'untrusted',
        'I comandi degli hook sono cambiati: riapri «Hook» e salvali per approvarli.',
      )
    if (repo.hooks.prePush.some((h) => h.enabled)) {
      const run = await runHooks(
        cwd,
        'prePush',
        repo.hooks.prePush,
        {},
        { repoId: repo.id, runId: input.runId },
      )
      hooks.push(...run.results)
      if (isRunCancelled(input.runId))
        return failed('cancelled', 'Push interrotto: non è stato inviato nulla.', { hooks })
      if (!run.ok)
        return failed('hook', 'Un controllo pre-push è fallito: non è stato inviato nulla.', {
          hooks,
          stage: 'prePush',
        })
    }
  }

  const args = ['push', '--progress']
  if (!(await upstreamOf(cwd))) {
    const list = await remotes(cwd)
    const remote = list.includes('origin') ? 'origin' : list.length === 1 ? (list[0] as string) : ''
    if (!remote)
      return failed(
        'git',
        list.length
          ? 'Ci sono più remoti e nessuno si chiama «origin»: imposta l’upstream dal terminale.'
          : 'Questa repo non ha remoti: aggiungine uno dal terminale.',
        { hooks },
      )
    args.push('--set-upstream', remote, branch)
  }
  if (input.forceWithLease) args.push('--force-with-lease')
  if (input.skipHooks) args.push('--no-verify')
  const native = !input.skipHooks && (await hasNativePrePush(cwd))
  const stream = streamer(repo.id, input.runId)
  if (native)
    emitOutput({
      repoId: repo.id,
      runId: input.runId,
      hookId: NATIVE_PRE_PUSH_ID,
      stream: 'stderr',
      text: '',
    })
  stream('')
  const startedAt = Date.now()
  const r = await runGit(cwd, args, {
    exclusive: true,
    timeoutMs: NETWORK_TIMEOUT,
    onStderr: stream,
    runId: input.runId,
    ...(native ? { onStdout: stream } : {}),
  })
  if (isRunCancelled(input.runId)) return failed('cancelled', 'Push interrotto.', { hooks })
  if (r.timedOut) return failed('git', 'Il remoto non ha risposto in tempo.', { hooks })
  if (r.code !== 0) {
    // Con un hook di Git il motivo sta spesso nel suo output: si mostra insieme all'errore.
    if (native && !/\[(remote )?rejected\]/.test(out(r)))
      hooks.push({
        id: NATIVE_PRE_PUSH_ID,
        label: 'Output di git push (con hook pre-push)',
        command: 'git push',
        status: 'failed',
        blocking: true,
        code: r.code,
        output: `${r.stdout}\n${r.stderr}`.slice(-20_000),
        durationMs: Date.now() - startedAt,
      })
    return failed('git', explainGitError(out(r)), { hooks })
  }
  return {
    ok: true,
    message: /Everything up-to-date/i.test(out(r))
      ? 'Niente da inviare: è già tutto sul remoto.'
      : 'Push completato.',
    hooks,
  }
}

// ───────── Stash ─────────

const stashRef = (index: unknown): string => {
  const n = Number(index)
  if (!Number.isInteger(n) || n < 0 || n > 999) throw new Error('Stash non valido.')
  return `stash@{${n}}`
}

export async function stashList(cwd: string): Promise<StashEntry[]> {
  const r = await runGit(cwd, ['stash', 'list', `--format=${STASH_FORMAT}`])
  return r.code === 0 ? parseStashList(r.stdout) : []
}

/** `paths` deve già essere validato (percorsi relativi dentro la repo). */
export async function stashPush(cwd: string, input: StashPushInput): Promise<string> {
  const message = input.message.trim().slice(0, 200) || 'Accantonato da Dev Hub'
  const args = ['stash', 'push', ...(input.includeUntracked ? ['-u'] : []), '-m', message]
  // Senza GIT_LITERAL_PATHSPECS (vedi `literalPathspecs`): i percorsi restano letterali con `:(literal)`.
  if (input.paths.length) args.push('--', ...input.paths.map((p) => `:(literal)${p}`))
  const r = await runGitOk(cwd, args, { exclusive: true, timeoutMs: 120_000, literalPathspecs: false })
  if (/No local changes to save/i.test(out(r))) throw new Error('Nessuna modifica da accantonare.')
  return message
}

async function stashApplyLike(cwd: string, verb: 'apply' | 'pop', index: number): Promise<StashOutcome> {
  const r = await runGit(cwd, ['stash', verb, stashRef(index)], { exclusive: true, timeoutMs: 120_000 })
  const text = out(r)
  const conflicts = /CONFLICT|conflict/.test(text)
  if (r.code !== 0 && !conflicts) throw new Error(explainGitError(text))
  if (conflicts)
    return { conflicts: true, message: 'Ci sono conflitti: risolvili nell’editor. Lo stash è rimasto salvo.' }
  return {
    conflicts: false,
    message:
      verb === 'pop' ? 'Modifiche riapplicate e stash rimosso.' : 'Modifiche applicate (lo stash resta).',
  }
}

export const stashApply = (cwd: string, index: number) => stashApplyLike(cwd, 'apply', index)
export const stashPop = (cwd: string, index: number) => stashApplyLike(cwd, 'pop', index)

export async function stashDrop(cwd: string, index: number): Promise<void> {
  await runGitOk(cwd, ['stash', 'drop', stashRef(index)], { exclusive: true, timeoutMs: 30_000 })
}

export async function stashShow(cwd: string, index: number): Promise<{ patch: string; truncated: boolean }> {
  const ref = stashRef(index)
  const options = { timeoutMs: 60_000, maxOutput: 1024 * 1024 }
  let r = await runGit(cwd, ['stash', 'show', '-p', '--no-color', '--include-untracked', ref], options)
  if (r.code !== 0) r = await runGit(cwd, ['stash', 'show', '-p', '--no-color', ref], options)
  if (r.code !== 0 && !r.truncated) throw new Error(explainGitError(out(r)))
  return { patch: r.stdout, truncated: r.truncated }
}

export async function stashBranch(cwd: string, index: number, name: string): Promise<void> {
  await assertValidName(cwd, name)
  await runGitOk(cwd, ['stash', 'branch', name, stashRef(index)], { exclusive: true, timeoutMs: 120_000 })
}
