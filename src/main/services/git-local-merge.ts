import type { GitRepo } from '@shared/git'
import { isProtectedBranch } from '@shared/git-branch'
import {
  finalBranch,
  isMergeRef,
  type LocalMergeInput,
  type LocalMergeOutcome,
  type LocalMergePreview,
  localMergeProblem,
  localNameOf,
} from '@shared/git-local-merge'
import { explainGitError } from '@shared/git-parse'
import { emitOutput } from './git-hooks'
import { runGit, runGitOk } from './git-run'
import { currentBranch, defaultBranch, push } from './git-sync'

const out = (r: { stdout: string; stderr: string }) => `${r.stderr}\n${r.stdout}`
const quick = { timeoutMs: 15_000 }

async function ok(cwd: string, args: string[]): Promise<boolean> {
  return (await runGit(cwd, args, quick)).code === 0
}
async function count(cwd: string, range: string): Promise<number> {
  return Number((await runGitOk(cwd, ['rev-list', '--count', range], quick)).stdout.trim()) || 0
}
const hasRef = (cwd: string, ref: string) => ok(cwd, ['show-ref', '--verify', '--quiet', ref])

async function remoteNames(cwd: string): Promise<string[]> {
  return (await runGitOk(cwd, ['remote'], quick)).stdout
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}

async function upstreamOf(cwd: string, branch: string): Promise<string> {
  const r = await runGit(cwd, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', `${branch}@{u}`], quick)
  return r.code === 0 ? r.stdout.trim() : ''
}

/** Cosa succederebbe unendo `source` (ramo locale) in `target` (locale o remoto), senza toccare nulla. */
export async function localMergePreview(
  cwd: string,
  source: string,
  target: string,
): Promise<LocalMergePreview> {
  if (!isMergeRef(source) || !isMergeRef(target)) throw new Error('Nome di ramo non valido.')
  if (!(await hasRef(cwd, `refs/heads/${source}`)))
    throw new Error(`«${source}» non è un ramo locale: qui si uniscono solo rami locali.`)
  const remotes = await remoteNames(cwd)
  const isLocal = await hasRef(cwd, `refs/heads/${target}`)
  const isRemote = !isLocal && (await hasRef(cwd, `refs/remotes/${target}`))
  if (!isLocal && !isRemote) throw new Error(`Il ramo «${target}» non esiste.`)

  const name = isLocal ? target : localNameOf(target, remotes)
  const localExists = isLocal || (await hasRef(cwd, `refs/heads/${name}`))
  const createTarget = !localExists
  const upstream = localExists ? await upstreamOf(cwd, name) : target
  const pushRemote = upstream
    ? (upstream.split('/')[0] ?? '')
    : remotes.includes('origin')
      ? 'origin'
      : (remotes[0] ?? '')

  const behindUpstream = localExists && upstream ? await count(cwd, `${name}..${upstream}`) : 0
  const aheadUpstream = localExists && upstream ? await count(cwd, `${upstream}..${name}`) : 0
  // la destinazione dopo l'aggiornamento dal remoto (se si può solo avanzare)
  const tip = createTarget || (behindUpstream > 0 && aheadUpstream === 0) ? upstream : name

  const commitCount = await count(cwd, `${tip}..${source}`)
  const log = await runGitOk(cwd, ['log', '-n', '10', '--format=%h%x1f%s', `${tip}..${source}`], quick)
  const commits = log.stdout
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [hash = '', subject = ''] = l.split('\x1f')
      return { hash, subject }
    })
  const fastForward = await ok(cwd, ['merge-base', '--is-ancestor', tip, source])
  const refs = await runGitOk(cwd, ['for-each-ref', '--format=%(refname:short)', 'refs/remotes'], quick)
  const sourcePublished = refs.stdout
    .split('\n')
    .some((r) => remotes.some((rem) => r.trim() === `${rem}/${source}`))

  let blocked: string | null = null
  if (await ok(cwd, ['rev-parse', '-q', '--verify', 'MERGE_HEAD']))
    blocked = 'C’è già un merge in corso: portalo a termine o annullalo.'
  else if ((await runGitOk(cwd, ['status', '--porcelain=v1', '--untracked-files=no'], quick)).stdout.trim())
    blocked = 'Ci sono modifiche non committate: fai un commit o accantonale prima di unire.'

  return {
    source,
    target: name,
    createTarget,
    upstream,
    pushRemote,
    behindUpstream,
    aheadUpstream,
    count: commitCount,
    commits,
    fastForward,
    protectedTarget: isProtectedBranch(name, await defaultBranch(cwd)),
    sourcePublished,
    current: await currentBranch(cwd),
    blocked,
  }
}

/**
 * Passa alla destinazione (creandola dal remoto se serve), la aggiorna solo avanzando, unisce,
 * poi a scelta pubblica la destinazione, elimina il ramo di partenza e torna dove si era.
 * Su conflitto il merge resta in corso sulla destinazione.
 */
export async function localMerge(repo: GitRepo, input: LocalMergeInput): Promise<LocalMergeOutcome> {
  const cwd = repo.path
  const p = await localMergePreview(cwd, input.source, input.target)
  const steps: string[] = []
  const say = (text: string) =>
    emitOutput({ repoId: repo.id, runId: input.runId, hookId: 'sync', stream: 'stderr', text: `${text}\n` })
  const fail = (reason: 'blocked' | 'conflicts' | 'push' | 'error', message: string): LocalMergeOutcome => ({
    ok: false,
    reason,
    message,
    steps,
  })
  const problem = localMergeProblem(p, input)
  if (problem) return fail('blocked', problem)

  const git = async (args: string[], label: string) => {
    say(label)
    const r = await runGit(cwd, args, { exclusive: true, timeoutMs: 120_000 })
    if (r.code !== 0) throw new Error(explainGitError(out(r)))
    steps.push(label)
  }

  try {
    if (p.createTarget)
      await git(['switch', '--track', p.upstream], `Creato «${p.target}» da «${p.upstream}»`)
    else if (p.current !== p.target) await git(['switch', p.target], `Passato a «${p.target}»`)
    if (p.behindUpstream > 0)
      await git(['merge', '--ff-only', p.upstream], `«${p.target}» aggiornato da «${p.upstream}»`)
  } catch (e) {
    return fail('error', e instanceof Error ? e.message : String(e))
  }

  say(`Unisco «${p.source}» in «${p.target}»…`)
  const merge = await runGit(
    cwd,
    ['merge', input.mode === 'ff-only' ? '--ff-only' : '--no-ff', '--no-edit', p.source],
    { exclusive: true, timeoutMs: 120_000 },
  )
  if (merge.code !== 0) {
    const conflict = await ok(cwd, ['rev-parse', '-q', '--verify', 'MERGE_HEAD'])
    return conflict
      ? fail(
          'conflicts',
          `Conflitti unendo «${p.source}» in «${p.target}»: risolvili in «Modifiche» e fai il commit, oppure annulla il merge. Sei su «${p.target}».`,
        )
      : fail('error', explainGitError(out(merge)))
  }
  steps.push(`«${p.source}» unito in «${p.target}»`)

  if (input.push) {
    const pushed = await push(repo, { forceWithLease: false, skipHooks: false, runId: input.runId })
    if (!pushed.ok)
      return fail('push', `Il merge è fatto in locale, ma la pubblicazione non è riuscita: ${pushed.message}`)
    steps.push(`«${p.target}» pubblicato su «${p.pushRemote}»`)
  }

  try {
    const end = finalBranch(p, input)
    // si è sulla destinazione: il ramo di partenza, già unito, si elimina con -d (mai forzato)
    if (input.deleteSource) await git(['branch', '-d', p.source], `Ramo locale «${p.source}» eliminato`)
    if (end !== p.target) await git(['switch', end], `Tornato a «${end}»`)
  } catch (e) {
    return fail('error', `Il merge è fatto, ma: ${e instanceof Error ? e.message : String(e)}`)
  }

  return {
    ok: true,
    message: `«${p.source}» unito in «${p.target}»${input.push ? ` e pubblicato su «${p.pushRemote}»` : ''}.`,
    steps,
  }
}
