import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { FolderSize, NodeModulesEntry } from '@shared/node-modules'
import { findRepo, listRepos } from './git'

/** node_modules nella radice della repo, solo se è una vera cartella (mai un link). */
async function modulesDir(repoPath: string): Promise<string | null> {
  const dir = path.join(repoPath, 'node_modules')
  const st = await fs.lstat(dir).catch(() => null)
  return st?.isDirectory() && !st.isSymbolicLink() ? dir : null
}

/** Le repo salvate in Git che hanno una cartella node_modules. */
export async function nodeModulesList(): Promise<NodeModulesEntry[]> {
  const out: NodeModulesEntry[] = []
  for (const r of await listRepos()) {
    const dir = await modulesDir(r.path)
    if (dir) out.push({ repoId: r.id, name: r.name, path: dir })
  }
  return out
}

/** Dimensione su disco: visita iterativa con lstat, i link (pnpm) contano per sé e non si seguono. */
async function folderSize(root: string): Promise<FolderSize> {
  let bytes = 0
  let files = 0
  const stack = [root]
  while (stack.length) {
    const dir = stack.pop() as string
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
    await Promise.all(
      entries.map(async (e) => {
        const full = path.join(dir, e.name)
        if (e.isDirectory()) return void stack.push(full)
        const st = await fs.lstat(full).catch(() => null)
        if (st) {
          bytes += st.size
          files++
        }
      }),
    )
  }
  return { bytes, files }
}

export async function nodeModulesSize(repoId: unknown): Promise<FolderSize> {
  const repo = await findRepo(String(repoId ?? ''))
  const dir = await modulesDir(repo.path)
  return dir ? folderSize(dir) : { bytes: 0, files: 0 }
}

/** Elimina per sempre node_modules della repo (si ricrea con l'install del gestore di pacchetti). */
export async function nodeModulesRemove(repoId: unknown): Promise<void> {
  const repo = await findRepo(String(repoId ?? ''))
  const dir = await modulesDir(repo.path)
  if (!dir) return
  try {
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
  } catch {
    throw new Error(
      `Non riesco a eliminare tutto in ${dir}: forse un programma (server di sviluppo, editor) usa ancora quei file.`,
    )
  }
}
