import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  isMarkdownName,
  REPO_DOCS_MAX,
  REPO_DOCS_MAX_DEPTH,
  type RepoDoc,
  skipRepoDir,
} from '@shared/repo-docs'
import { checkFolder } from './claude-terminal'

/**
 * Elenco dei file Markdown nella cartella di lavoro, in sola lettura. Lettura e salvataggio
 * passano poi da `ide.read`/`ide.save`, che già rifiutano uscite dalla cartella e link simbolici.
 */
export async function listRepoDocs(input: unknown): Promise<RepoDoc[]> {
  const root = await fs.realpath(await checkFolder(input))
  const out: RepoDoc[] = []

  const walk = async (dir: string, rel: string, depth: number): Promise<void> => {
    if (depth > REPO_DOCS_MAX_DEPTH) return
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (out.length >= REPO_DOCS_MAX) return
      if (entry.isSymbolicLink()) continue
      const full = path.join(dir, entry.name)
      const relPath = rel ? `${rel}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        if (!skipRepoDir(entry.name)) await walk(full, relPath, depth + 1)
      } else if (entry.isFile() && isMarkdownName(entry.name)) {
        const stat = await fs.stat(full)
        out.push({ path: relPath, name: entry.name, size: stat.size, modifiedAt: stat.mtime.toISOString() })
      }
    }
  }

  await walk(root, '', 0)
  return out.sort((a, b) => a.path.localeCompare(b.path, 'it', { sensitivity: 'base' }))
}
