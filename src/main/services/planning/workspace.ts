/** Lettura dei file della cartella di lavoro, confinata e filtrata prima di andare all'AI. */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { type GitRepo, pathKey } from '@shared/git'
import { excludeReason, scanSecrets, withoutAllowed } from '@shared/git-diff'
import type { PromptFile } from '@shared/planning/prompts'
import type { PlanningSession } from '@shared/planning/types'
import { getStorage } from '../app-config'
import { runGit } from '../git-run'
import { isGitFolder } from './session'

export const TREE_MAX = 1500
const FILE_MAX_BYTES = 400_000
const FILE_MAX_CHARS = 60_000
const TOTAL_MAX_CHARS = 150_000
const SKIP_DIRS = new Set(['.git', '.devhub', 'node_modules', 'dist', 'out', 'build', '.next', 'coverage'])
/** Il lockfile alla radice serve solo di nome: dice quale gestore di pacchetti usare. */
const ROOT_LOCK = /^(pnpm-lock\.yaml|package-lock\.json|yarn\.lock)$/

export interface AiRules {
  aiExclude: string[]
  secretAllow: string[]
}

/** Esclusioni e falsi positivi della repo salvata in Git che corrisponde alla cartella, se c'è. */
export async function rulesFor(folder: string): Promise<AiRules> {
  const repos: GitRepo[] = await getStorage().listGitRepos()
  for (const repo of repos) {
    const real = await fs.realpath(repo.path).catch(() => repo.path)
    if (pathKey(real) === pathKey(folder)) return { aiExclude: repo.aiExclude, secretAllow: repo.secretAllow }
  }
  return { aiExclude: [], secretAllow: [] }
}

async function walk(folder: string, dir: string, out: string[]): Promise<void> {
  const entries = await fs.readdir(path.join(folder, dir), { withFileTypes: true }).catch(() => [])
  for (const e of entries) {
    if (out.length >= TREE_MAX * 2) return
    const rel = dir ? `${dir}/${e.name}` : e.name
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) await walk(folder, rel, out)
    } else if (e.isFile()) out.push(rel)
  }
}

/** Percorsi che l'AI può conoscere: con git si rispetta `.gitignore`; i file riservati non compaiono. */
export async function listTree(folder: string, rules: AiRules): Promise<string[]> {
  let all: string[] = []
  if (await isGitFolder(folder)) {
    const r = await runGit(folder, ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
      timeoutMs: 20_000,
    })
    if (r.code === 0) all = r.stdout.split('\0').filter(Boolean)
  } else await walk(folder, '', all)
  return all
    .filter((p) => !p.startsWith('.devhub/') && (!excludeReason(p, rules.aiExclude) || ROOT_LOCK.test(p)))
    .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b))
    .slice(0, TREE_MAX)
}

/** Percorso reale dentro la cartella, senza link lungo la strada; null se non è un file normale. */
async function plainFile(folder: string, rel: string): Promise<string | null> {
  const parts = rel.split('/')
  if (parts.some((p) => !p || p === '.' || p === '..' || p.includes('\\'))) return null
  let current = folder
  for (const [i, part] of parts.entries()) {
    current = path.join(current, part)
    const stat = await fs.lstat(current).catch(() => null)
    if (!stat || stat.isSymbolicLink()) return null
    if (i < parts.length - 1 ? !stat.isDirectory() : !stat.isFile() || stat.size > FILE_MAX_BYTES) return null
  }
  return current
}

/** Vero se nel testo c'è qualcosa che sembra un segreto (e non è stato segnato come falso positivo). */
export function hasSecret(name: string, content: string, rules: AiRules): boolean {
  const patch = `@@ -0,0 +1 @@\n${content
    .split('\n')
    .map((l) => `+ ${l}`)
    .join('\n')}`
  const found = scanSecrets({ path: name, patch, additions: 0, deletions: 0, binary: false })
  return withoutAllowed(found, rules.secretAllow).length > 0
}

/** Legge i file richiesti, solo se presenti nell'elenco consentito, entro i limiti di dimensione. */
export async function readFiles(
  folder: string,
  paths: string[],
  allowed: Set<string>,
  rules: AiRules,
): Promise<{ files: PromptFile[]; omitted: PlanningSession['context']['omitted'] }> {
  const files: PromptFile[] = []
  const omitted: PlanningSession['context']['omitted'] = []
  let left = TOTAL_MAX_CHARS
  for (const rel of new Set(paths)) {
    const skip = (reason: string) => omitted.push({ path: rel, reason })
    if (!allowed.has(rel)) continue
    const why = excludeReason(rel, rules.aiExclude)
    if (why) {
      skip(why)
      continue
    }
    const full = await plainFile(folder, rel)
    if (!full) {
      skip('non è un file leggibile o è troppo grande')
      continue
    }
    const text = (await fs.readFile(full, 'utf-8')).replace(/^﻿/, '')
    if (text.includes('\0')) skip('file binario')
    else if (hasSecret(rel, text, rules)) skip('possibile segreto')
    else if (left <= 0) skip('limite di lettura raggiunto')
    else {
      const max = Math.min(FILE_MAX_CHARS, left)
      const content = text.length > max ? `${text.slice(0, max)}\n[… file troncato]` : text
      left -= content.length
      files.push({ path: rel, content })
    }
  }
  return { files, omitted }
}
