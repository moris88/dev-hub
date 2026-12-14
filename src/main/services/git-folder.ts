import type { GitRepo } from '@shared/git'
import { validateCloneUrl } from '@shared/git'
import { checkFolder } from './claude-terminal'
import { addRepo, repoPath } from './git'
import { runGit, runGitOk } from './git-run'

/** Ramo iniziale per le repo create dalla cartella di lavoro: stesso valore predefinito della creazione da zero. */
const INITIAL_BRANCH = 'main'

/** La cartella è dentro una repo git (anche se è una sottocartella)? Senza git installato, la risposta è no. */
async function insideWorkTree(folder: string): Promise<boolean> {
  try {
    const r = await runGit(folder, ['rev-parse', '--is-inside-work-tree'], {
      timeoutMs: 15_000,
    })
    return r.code === 0 && r.stdout.trim() === 'true'
  } catch {
    return false
  }
}

/** Stato della cartella di lavoro per la vista Git: esiste? è una repo? */
export async function probeFolder(input: unknown): Promise<{ folder: string; isRepo: boolean }> {
  const folder = await checkFolder(input)
  return { folder, isRepo: await insideWorkTree(folder) }
}

/** `git init` nella cartella di lavoro (anche se contiene già file) e la salva nell'elenco. */
export async function initFolder(input: unknown): Promise<GitRepo> {
  const folder = await checkFolder(input)
  if (await insideWorkTree(folder)) throw new Error('Questa cartella è già dentro una repo git.')
  await runGitOk(folder, ['init', '-b', INITIAL_BRANCH], { timeoutMs: 30_000 })
  return addRepo(folder)
}

/** La repo ha un remoto «origin»? Serve alla vista per mostrare «Collega remoto» solo quando manca. */
export async function hasOrigin(id: string): Promise<boolean> {
  const cwd = await repoPath(id)
  const remotes = await runGitOk(cwd, ['remote'], { timeoutMs: 15_000 })
  return remotes.stdout.split(/\r?\n/).includes('origin')
}

/** Collega un remoto «origin» a una repo salvata. Non invia niente: il primo push è una scelta separata. */
export async function addOrigin(id: string, url: unknown): Promise<void> {
  const value = typeof url === 'string' ? url.trim() : ''
  const problem = validateCloneUrl(value)
  if (problem) throw new Error(problem)
  const cwd = await repoPath(id)
  const remotes = await runGitOk(cwd, ['remote'], { timeoutMs: 15_000 })
  if (remotes.stdout.split(/\r?\n/).includes('origin')) throw new Error('La repo ha già un remoto «origin».')
  await runGitOk(cwd, ['remote', 'add', 'origin', '--', value], {
    timeoutMs: 10_000,
  })
}
