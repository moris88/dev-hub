import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseAiEngine } from '@shared/ai-engine'
import { buildMcpPrompt, MCP_SYSTEM, MCP_TOOL, type McpAiResult, parseMcpAi } from '@shared/claude-mcp'
import {
  buildPermissionsPrompt,
  MAX_PERMISSIONS_REQUEST,
  PERMISSIONS_SYSTEM,
  PERMISSIONS_TOOL,
  type PermissionsAiResult,
  parsePermissionsAi,
} from '@shared/claude-permissions-ai'
import type { GitRepo } from '@shared/git'
import { detectPackageManager } from '@shared/git-audit'
import {
  buildClaudeFilePrompt,
  buildPlanPrompt,
  CLAUDE_FILE_SYSTEM,
  CLAUDE_KIND_LIST,
  CLAUDE_KINDS,
  type ClaudeContextPreview,
  type ClaudeFileData,
  type ClaudeFileInfo,
  type ClaudeGenerated,
  type ClaudeKind,
  type ClaudeLayout,
  type ClaudeSaveResult,
  CONTEXT_CANDIDATES,
  CONTEXT_FILE_CHARS,
  CONTEXT_TOTAL_CHARS,
  CONTEXT_TREE_MAX,
  classifyPath,
  claudePath,
  claudeTemplate,
  type HookScript,
  kindsFor,
  MAX_CLAUDE_FILE_BYTES,
  MAX_PLAN_ROUNDS,
  PLAN_SYSTEM,
  type PlanQA,
  type PlanStep,
  parseClaudeFile,
  parsePlanQA,
  parsePlanStep,
  renderContext,
  summarizePackageJson,
  USER_SCOPE,
  validateClaudeContent,
} from '@shared/git-claude'
import { estimateTokens, excludeReason, scanSecrets } from '@shared/git-diff'
import { callToolWith } from './ai-engine-call'
import { getStorage } from './app-config'
import { findRepo, repoPath } from './git'
import { gitAiEngine } from './git-ai-engine'
import { runGit } from './git-run'

const str = (description: string) => ({ type: 'string', description })

const FILE_TOOL = {
  name: 'submit_file',
  description: 'Consegna il file scritto, intero.',
  input_schema: {
    type: 'object' as const,
    properties: {
      content: str('Contenuto completo del file, senza recinti di codice'),
      notes: str('Osservazioni brevi per l’utente (assunzioni, cose da verificare); vuoto se non servono'),
    },
    required: ['content', 'notes'],
  },
}

const PLAN_TOOL = {
  name: 'submit_plan_step',
  description: 'Consegna domande di chiarimento oppure il documento finito.',
  input_schema: {
    type: 'object' as const,
    properties: {
      questions: {
        type: 'array',
        items: { type: 'string' },
        description: 'Domande per l’utente (da 1 a 5); vuoto se consegni il documento',
      },
      document: str('Documento completo in Markdown; vuoto se fai domande'),
      notes: str('Assunzioni o punti da verificare; vuoto se non servono'),
    },
    required: ['questions', 'document', 'notes'],
  },
}

// ───────── File system sicuro ─────────

async function rootOf(id: string): Promise<string> {
  return fs.realpath(await repoPath(id))
}

export { USER_SCOPE } from '@shared/git-claude'

/** Radice e ambito: la repo (sua cartella) oppure la configurazione generale (`~/.claude`, radice = home). */
async function scopeOf(id: string): Promise<{ root: string; layout: ClaudeLayout }> {
  if (id === USER_SCOPE) return { root: await fs.realpath(os.homedir()), layout: 'user' }
  return { root: await rootOf(id), layout: 'repo' }
}

/** Le funzioni AI e di pianificazione leggono la repo: nella configurazione generale non partono. */
function assertRepo(id: string): void {
  if (id === USER_SCOPE) throw new Error('Disponibile solo per le repo.')
}

const inside = (root: string, p: string) => p === root || p.startsWith(root + path.sep)

/** Percorso assoluto di un file relativo gestito; rifiuta link simbolici e uscite dalla repo. */
async function resolveSafe(root: string, rel: string, forWrite: boolean): Promise<string> {
  const target = path.join(root, ...rel.split('/'))
  if (!inside(root, target)) throw new Error('Percorso fuori dalla repo.')
  // ogni cartella già esistente lungo il percorso deve restare dentro la repo e non essere un link
  let cur = root
  for (const part of rel.split('/').slice(0, -1)) {
    cur = path.join(cur, part)
    const st = await fs.lstat(cur).catch(() => null)
    if (!st) break
    if (st.isSymbolicLink() || !st.isDirectory())
      throw new Error(`«${part}» non è una cartella normale: non scrivo lì.`)
  }
  const st = await fs.lstat(target).catch(() => null)
  if (st?.isSymbolicLink()) throw new Error('Il file è un link simbolico: non lo leggo né lo scrivo.')
  if (st && !st.isFile()) throw new Error('Il percorso non è un file.')
  if (!forWrite && !st) throw new Error('File non trovato.')
  return target
}

async function readIfExists(root: string, rel: string): Promise<string | null> {
  try {
    const file = await resolveSafe(root, rel, false)
    const st = await fs.stat(file)
    if (st.size > MAX_CLAUDE_FILE_BYTES * 2) throw new Error('Il file è troppo grande.')
    return (await fs.readFile(file, 'utf-8')).replace(/^﻿/, '')
  } catch (e) {
    if (e instanceof Error && e.message === 'File non trovato.') return null
    throw e
  }
}

const parseKind = (raw: unknown): ClaudeKind => {
  if (typeof raw !== 'string' || !(CLAUDE_KIND_LIST as string[]).includes(raw))
    throw new Error('Tipo di file non valido.')
  return raw as ClaudeKind
}
const parseName = (raw: unknown) => (typeof raw === 'string' ? raw.trim() : '')

// ───────── Elenco e lettura ─────────

async function names(dir: string, test: (name: string) => string | null): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
  return entries.map((e) => test(e.isDirectory() ? `${e.name}/` : e.name)).filter((x): x is string => !!x)
}

/** File di Claude e di pianificazione presenti nella repo (o nella configurazione generale). */
export async function claudeList(id: string): Promise<ClaudeFileInfo[]> {
  const { root, layout } = await scopeOf(id)
  const found: ClaudeFileInfo[] = []
  const add = async (rel: string) => {
    const c = classifyPath(rel, layout)
    if (!c) return
    const st = await fs.lstat(path.join(root, ...rel.split('/'))).catch(() => null)
    found.push({
      kind: c.kind,
      name: c.name,
      path: rel,
      exists: !!st?.isFile() && !st.isSymbolicLink(),
      size: st?.isFile() ? st.size : 0,
    })
  }
  for (const kind of kindsFor(layout)) if (!CLAUDE_KINDS[kind].named) await add(claudePath(kind, '', layout))
  const named = [
    ['skill', '.claude/skills', (n: string) => (n.endsWith('/') ? `${n.slice(0, -1)}/SKILL.md` : null)],
    ['rule', '.claude/rules', (n: string) => (n.endsWith('.md') ? n : null)],
    ['agent', '.claude/agents', (n: string) => (n.endsWith('.md') ? n : null)],
    ['command', '.claude/commands', (n: string) => (n.endsWith('.md') ? n : null)],
  ] as const
  for (const [, dir, test] of named)
    for (const n of (await names(path.join(root, ...dir.split('/')), test)).sort()) await add(`${dir}/${n}`)
  return found
}

export async function claudeRead(id: string, rawKind: unknown, rawName: unknown): Promise<ClaudeFileData> {
  const kind = parseKind(rawKind)
  const name = parseName(rawName)
  const { root, layout } = await scopeOf(id)
  const rel = claudePath(kind, name, layout)
  const content = await readIfExists(root, rel)
  return {
    kind,
    name,
    path: rel,
    exists: content !== null,
    content: content ?? claudeTemplate(kind, name),
    template: content === null,
  }
}

export async function claudeSave(id: string, raw: unknown): Promise<ClaudeSaveResult> {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const kind = parseKind(o.kind)
  const name = parseName(o.name)
  const content = typeof o.content === 'string' ? o.content : ''
  const { root, layout } = await scopeOf(id)
  const rel = claudePath(kind, name, layout)
  const problem = validateClaudeContent(kind, name, content)
  if (problem) throw new Error(problem)
  const target = await resolveSafe(root, rel, true)
  await fs.mkdir(path.dirname(target), { recursive: true })
  // la cartella creata ora deve comunque restare dentro l'ambito
  if (!inside(root, await fs.realpath(path.dirname(target)))) throw new Error('Percorso fuori dalla repo.')
  const tmp = `${target}.devhub-tmp`
  await fs.writeFile(tmp, content.endsWith('\n') ? content : `${content}\n`, 'utf-8')
  await fs.rename(tmp, target)
  let warning = ''
  if (kind === 'settings-local' && layout === 'repo') {
    const r = await runGit(root, ['check-ignore', '-q', '--', rel], { literalPathspecs: false })
    if (r.code !== 0)
      warning = 'settings.local.json non è ignorato da git: aggiungilo a .gitignore per non committarlo.'
  }
  return { path: rel, warning }
}

/** Elimina un file di Claude (non quelli di pianificazione). Per una skill si toglie anche la cartella se resta vuota. */
export async function claudeDelete(id: string, raw: unknown): Promise<{ path: string }> {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const kind = parseKind(o.kind)
  const name = parseName(o.name)
  if (CLAUDE_KINDS[kind].group !== 'claude')
    throw new Error('I file di pianificazione non si eliminano da qui.')
  const { root, layout } = await scopeOf(id)
  const rel = claudePath(kind, name, layout)
  const target = await resolveSafe(root, rel, false)
  await fs.unlink(target)
  if (kind === 'skill') await fs.rmdir(path.dirname(target)).catch(() => undefined)
  return { path: rel }
}

// ───────── Contesto per l'AI ─────────

interface BuiltContext {
  text: string
  preview: ClaudeContextPreview
}

export async function buildContext(repo: GitRepo, root: string, skipPath: string): Promise<BuiltContext> {
  const ls = await runGit(root, ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    timeoutMs: 20_000,
  })
  const all = ls.code === 0 ? ls.stdout.split('\0').filter(Boolean) : []
  const excluded: ClaudeContextPreview['excluded'] = []
  const visible: string[] = []
  for (const p of all) {
    const why = excludeReason(p, repo.aiExclude ?? [])
    if (why) excluded.push({ path: p, reason: why })
    else visible.push(p)
  }
  const treeAll = visible.sort()
  const tree = treeAll.slice(0, CONTEXT_TREE_MAX)
  const files: { path: string; content: string }[] = []
  let total = 0
  for (const rel of CONTEXT_CANDIDATES) {
    if (rel === skipPath || !treeAll.includes(rel) || total >= CONTEXT_TOTAL_CHARS) continue
    let text: string | null = null
    try {
      text = await readIfExists(root, rel)
    } catch {
      text = null
    }
    if (text === null) continue
    // un segreto nel testo: il file non parte
    const synthetic = `@@ -0,0 +1,1 @@\n${text
      .split('\n')
      .map((l) => `+${l}`)
      .join('\n')}`
    const found = scanSecrets({ path: rel, patch: synthetic, additions: 0, deletions: 0, binary: false })
    if (found.length > 0) {
      excluded.push({ path: rel, reason: 'possibile segreto' })
      continue
    }
    const body = (rel === 'package.json' ? summarizePackageJson(text) : text).slice(0, CONTEXT_FILE_CHARS)
    files.push({ path: rel, content: body })
    total += body.length
  }
  const rendered = renderContext(tree, files, treeAll.length > tree.length)
  return {
    text: rendered,
    preview: {
      files: files.map((f) => ({ path: f.path, chars: f.content.length })),
      excluded: excluded.slice(0, 50),
      tree: tree.length,
      tokens: estimateTokens(rendered),
    },
  }
}

export function assertAi(repo: GitRepo): void {
  if (repo.aiBlocked)
    throw new Error('Questa repo è segnata come «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.')
}

/** Motore scelto nella richiesta; senza, quello della sezione Git. */
const engineOf = (o: Record<string, unknown>) => parseAiEngine(o.engine ?? gitAiEngine())

/** Cosa partirebbe verso l'AI, senza chiamarla. */
export async function claudeContextPreview(id: string): Promise<ClaudeContextPreview> {
  assertRepo(id)
  const repo = await findRepo(id)
  assertAi(repo)
  return (await buildContext(repo, await rootOf(id), '')).preview
}

export async function claudeGenerate(id: string, raw: unknown): Promise<ClaudeGenerated> {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const kind = parseKind(o.kind)
  const name = parseName(o.name)
  const request = typeof o.request === 'string' ? o.request.slice(0, 8_000) : ''
  const { root, layout } = await scopeOf(id)
  if (!kindsFor(layout).includes(kind)) throw new Error('Tipo di file non disponibile qui.')
  const rel = claudePath(kind, name, layout)
  let context = ''
  if (layout === 'repo') {
    const repo = await findRepo(id)
    assertAi(repo)
    context = (await buildContext(repo, root, rel)).text
  }
  const existing = (await readIfExists(root, rel)) ?? ''
  const settings = await getStorage().readSettings()
  const { input } = await callToolWith(
    engineOf(o),
    CLAUDE_FILE_SYSTEM,
    buildClaudeFilePrompt({
      kind,
      name,
      request,
      existing: existing.slice(0, 30_000),
      context:
        context ||
        'Configurazione generale dell’utente (~/.claude): vale per tutte le repo, nessun progetto.',
      language: settings.git.commitLanguage,
    }),
    FILE_TOOL,
    8_000,
  )
  const out = parseClaudeFile(input)
  if (!out.content) throw new Error('L’AI non ha restituito il file: riprova.')
  return { ...out, problem: validateClaudeContent(kind, name, out.content) }
}

/** Apre in Esplora file la cartella personale `~/.claude` (configurazione generale). */
export async function claudeRevealUser(): Promise<string> {
  const dir = path.join(await fs.realpath(os.homedir()), '.claude')
  const st = await fs.lstat(dir).catch(() => null)
  if (!st?.isDirectory()) throw new Error('La cartella ~/.claude non esiste ancora.')
  const { shell } = await import('electron')
  const problem = await shell.openPath(dir)
  if (problem) throw new Error(problem)
  return dir
}

const SCRIPT_EXT = /\.(m|c)?js$/i

async function scriptsIn(dir: string): Promise<string[]> {
  const st = await fs.lstat(dir).catch(() => null)
  if (!st?.isDirectory()) return []
  const names = await fs.readdir(dir).catch(() => [] as string[])
  const out: string[] = []
  for (const n of names.sort()) {
    if (!SCRIPT_EXT.test(n)) continue
    const f = await fs.lstat(path.join(dir, n)).catch(() => null)
    if (f?.isFile()) out.push(n)
  }
  return out.slice(0, 100)
}

/** Script .js/.mjs/.cjs in `~/.claude/hooks` e, per una repo, in `.claude/hooks`: comando pronto per l'hook. */
export async function claudeHookScripts(id: string): Promise<HookScript[]> {
  const home = await fs.realpath(os.homedir())
  const userDir = path.join(home, '.claude', 'hooks')
  const out: HookScript[] = (await scriptsIn(userDir)).map((name) => ({
    name,
    place: 'user',
    command: `node "${path.join(userDir, name).replaceAll('\\', '/')}"`,
  }))
  if (id !== USER_SCOPE) {
    const root = await rootOf(id)
    for (const name of await scriptsIn(path.join(root, '.claude', 'hooks')))
      out.push({ name, place: 'repo', command: `node "$CLAUDE_PROJECT_DIR/.claude/hooks/${name}"` })
  }
  return out
}

/** Server MCP proposti dall'AI per la repo (solo richiesta, nomi dei server presenti e riassunto di package.json). */
export async function claudeMcpAi(id: string, raw: unknown): Promise<McpAiResult> {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const request = typeof o.request === 'string' ? o.request.slice(0, 4_000) : ''
  if (!request.trim())
    throw new Error('Scrivi cosa ti serve (es. leggere le issue di GitHub, provare le pagine).')
  const current = typeof o.current === 'string' ? o.current.slice(0, 100_000) : ''
  const root = await rootOf(id)
  assertAi(await findRepo(id))
  const pkg = await readIfExists(root, 'package.json').catch(() => null)
  const { input } = await callToolWith(
    engineOf(o),
    MCP_SYSTEM,
    buildMcpPrompt(request, current, pkg ? summarizePackageJson(pkg) : ''),
    MCP_TOOL,
    4_000,
  )
  return parseMcpAi(input)
}

/** Regole di permesso proposte dall'AI; nella repo usa solo il riassunto di package.json e il lockfile. */
export async function claudePermissionsAi(id: string, raw: unknown): Promise<PermissionsAiResult> {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const request = typeof o.request === 'string' ? o.request.slice(0, MAX_PERMISSIONS_REQUEST) : ''
  const current = typeof o.current === 'string' ? o.current.slice(0, 100_000) : ''
  const { root, layout } = await scopeOf(id)
  let packageSummary = ''
  let packageManager = ''
  if (layout === 'repo') {
    assertAi(await findRepo(id))
    const pkg = await readIfExists(root, 'package.json').catch(() => null)
    if (pkg) packageSummary = summarizePackageJson(pkg)
    const entries = await fs.readdir(root).catch(() => [] as string[])
    const field = pkg ? (/"packageManager"\s*:\s*"([^"]+)"/.exec(pkg)?.[1] ?? '') : ''
    packageManager = detectPackageManager(entries, field)?.pm ?? ''
  } else if (!request.trim()) throw new Error('Scrivi cosa vuoi consentire, chiedere o vietare.')
  const { input } = await callToolWith(
    engineOf(o),
    PERMISSIONS_SYSTEM,
    buildPermissionsPrompt({ request, current, packageSummary, packageManager }),
    PERMISSIONS_TOOL,
    4_000,
  )
  return parsePermissionsAi(input)
}

export async function claudePlanStep(id: string, raw: unknown): Promise<PlanStep> {
  assertRepo(id)
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const kind = parseKind(o.kind)
  if (CLAUDE_KINDS[kind].group !== 'planning') throw new Error('Questo tipo non usa la pianificazione.')
  const requirements = typeof o.requirements === 'string' ? o.requirements.trim().slice(0, 12_000) : ''
  if (!requirements) throw new Error('Scrivi cosa vuoi ottenere.')
  const qa: PlanQA[] = parsePlanQA(o.qa)
  const round = Math.min(Math.max(Math.trunc(Number(o.round)) || 1, 1), MAX_PLAN_ROUNDS)
  const rel = claudePath(kind)
  const repo = await findRepo(id)
  assertAi(repo)
  const root = await rootOf(id)
  const existing = (await readIfExists(root, rel)) ?? ''
  const { text } = await buildContext(repo, root, rel)
  const settings = await getStorage().readSettings()
  const { input } = await callToolWith(
    engineOf(o),
    PLAN_SYSTEM,
    buildPlanPrompt({
      kind,
      requirements,
      qa,
      round,
      existing: existing.slice(0, 30_000),
      context: text,
      language: settings.git.commitLanguage,
    }),
    PLAN_TOOL,
    10_000,
  )
  return parsePlanStep(input, round >= MAX_PLAN_ROUNDS)
}
