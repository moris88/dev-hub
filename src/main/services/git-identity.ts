import os from 'node:os'
import {
  type GitIdentity,
  parseIdentityInput,
  type RepoIdentity,
  validateIdentity,
} from '@shared/git-identity'
import { repoPath } from './git'
import { runGit, runGitOk } from './git-run'

const TIMEOUT = 10_000

async function read(cwd: string, scope: '--global' | '--local'): Promise<GitIdentity> {
  const get = async (key: string) =>
    (await runGit(cwd, ['config', scope, '--get', key], { timeoutMs: TIMEOUT })).stdout.trim()
  return { name: await get('user.name'), email: await get('user.email') }
}

/** Nome ed email di git per una repo: globali e solo della repo (vuoti se non impostati). */
export async function repoIdentity(id: string): Promise<RepoIdentity> {
  const cwd = await repoPath(id)
  return { global: await read(os.homedir(), '--global'), local: await read(cwd, '--local') }
}

/**
 * Imposta nome ed email con `git config` (mai da shell): `global` per tutte le repo del computer,
 * `local` solo per questa. Il renderer manda solo l'id della repo e i due valori, validati qui.
 */
export async function setRepoIdentity(id: string, raw: unknown): Promise<RepoIdentity> {
  const input = parseIdentityInput(raw)
  const problem = validateIdentity(input)
  if (problem) throw new Error(problem)
  const cwd = await repoPath(id)
  const scope = input.scope === 'local' ? '--local' : '--global'
  const where = input.scope === 'local' ? cwd : os.homedir()
  await runGitOk(where, ['config', scope, 'user.name', input.name], { timeoutMs: TIMEOUT, exclusive: true })
  await runGitOk(where, ['config', scope, 'user.email', input.email], { timeoutMs: TIMEOUT, exclusive: true })
  return repoIdentity(id)
}
