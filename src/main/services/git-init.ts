import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type GitRepo, parseInitRequest, validateInitRequest } from '@shared/git'
import { addRepo } from './git'
import { runGit, runGitOk } from './git-run'

/** Nome ed email globali di git, per proporli come valori iniziali (vuoti se non impostati). */
export async function globalIdentity(): Promise<{ name: string; email: string }> {
  const get = async (key: string) =>
    (await runGit(os.homedir(), ['config', '--global', '--get', key], { timeoutMs: 10_000 })).stdout.trim()
  return { name: await get('user.name'), email: await get('user.email') }
}

/** Crea `parentDir/name` con `git init`, imposta autore e `origin` solo per questa repo e la aggiunge all'elenco. */
export async function initRepo(raw: unknown): Promise<GitRepo> {
  const req = parseInitRequest(raw)
  const problem = validateInitRequest(req)
  if (problem) throw new Error(problem)
  const stat = await fs.stat(req.parentDir).catch(() => null)
  if (!stat?.isDirectory()) throw new Error(`La cartella «${req.parentDir}» non esiste.`)
  const dest = path.join(req.parentDir, req.name)
  const existing = await fs.readdir(dest).catch(() => null)
  if (existing && existing.length > 0) throw new Error(`La cartella «${req.name}» esiste già e non è vuota.`)
  if (existing && existing.includes('.git')) throw new Error('La cartella contiene già una repo git.')
  await fs.mkdir(dest, { recursive: true })
  try {
    await runGitOk(dest, ['init', '-b', req.branch.trim()], { timeoutMs: 30_000 })
    if (req.userEmail) {
      await runGitOk(dest, ['config', '--local', 'user.name', req.userName], { timeoutMs: 10_000 })
      await runGitOk(dest, ['config', '--local', 'user.email', req.userEmail], { timeoutMs: 10_000 })
    }
    if (req.remoteUrl)
      await runGitOk(dest, ['remote', 'add', 'origin', '--', req.remoteUrl], { timeoutMs: 10_000 })
    return await addRepo(dest)
  } catch (error) {
    if (!existing) await fs.rm(dest, { recursive: true, force: true }).catch(() => undefined)
    throw error
  }
}
