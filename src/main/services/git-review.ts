import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { GitRepo } from '@shared/git'
import { CHARS_PER_TOKEN, type DiffFile, scanSecrets, withoutAllowed } from '@shared/git-diff'
import {
  buildReviewPrompt,
  buildSummaryPrompt,
  type PreparedReview,
  parseReview,
  prepareReview,
  REVIEW_CATEGORIES,
  REVIEW_CONTEXT_LINES,
  REVIEW_SEVERITIES,
  REVIEW_SYSTEM,
  type ReviewFinding,
  type ReviewOptions,
  type ReviewPreview,
  type ReviewResult,
  type ReviewScope,
  type ReviewVerdict,
  SUMMARY_SYSTEM,
  scopeLabel,
  sortFindings,
} from '@shared/git-review'
import { getStorage } from './app-config'
import { gitCallTool as callTool } from './git-ai-engine'
import { runGit, runGitOk } from './git-run'

const str = (description: string) => ({ type: 'string', description })

const REVIEW_TOOL = {
  name: 'submit_review',
  description: 'Consegna la revisione del codice: riepilogo, giudizio e segnalazioni.',
  input_schema: {
    type: 'object' as const,
    properties: {
      summary: str('Riepilogo di 2-4 frasi su cosa cambia e sulla qualità generale'),
      verdict: str('Giudizio sintetico in una frase (es. «Pronto, con due rilievi minori»)'),
      findings: {
        type: 'array',
        description: 'Segnalazioni; vuoto se non c’è nulla di rilevante',
        items: {
          type: 'object',
          properties: {
            category: { type: 'string', enum: REVIEW_CATEGORIES.map((c) => c.id) },
            severity: { type: 'string', enum: REVIEW_SEVERITIES.map((s) => s.id) },
            file: str('Percorso del file, come nell’elenco'),
            line: { type: ['integer', 'null'], description: 'Riga nel file nuovo, null se non applicabile' },
            title: str('Titolo breve'),
            explanation: str('Cosa non va e perché conta'),
            suggestion: str('Come correggere, con un breve esempio di codice se utile'),
          },
          required: ['category', 'severity', 'file', 'line', 'title', 'explanation', 'suggestion'],
        },
      },
    },
    required: ['summary', 'verdict', 'findings'],
  },
}

const SUMMARY_TOOL = {
  name: 'submit_summary',
  description: 'Consegna il riepilogo unico della revisione.',
  input_schema: {
    type: 'object' as const,
    properties: { summary: str('Riepilogo di 2-4 frasi'), verdict: str('Giudizio in una frase') },
    required: ['summary', 'verdict'],
  },
}

const MAX_PATCH_BYTES = 16 * 1024 * 1024
const MAX_FILE_CHARS = 20_000
const FILES_TOKENS_PER_GROUP = 8_000
const HASH = /^[0-9a-f]{7,64}$/i
const DIFF_FLAGS = ['--no-color', '--no-ext-diff', '--no-textconv', '--submodule=short']

/** Controlla l'ambito arrivato dal renderer. */
export function parseScope(raw: unknown): ReviewScope {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  switch (o.kind) {
    case 'staged':
    case 'all':
      return { kind: o.kind }
    case 'commit':
      if (typeof o.hash === 'string' && HASH.test(o.hash)) return { kind: 'commit', hash: o.hash }
      throw new Error('Commit non valido.')
    case 'branch':
      if (typeof o.base === 'string' && o.base.trim() && !o.base.startsWith('-') && o.base.length < 250)
        return { kind: 'branch', base: o.base.trim() }
      throw new Error('Scegli il ramo di base.')
    default:
      throw new Error('Cosa vuoi rivedere?')
  }
}

export function parseOptions(raw: unknown): ReviewOptions {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    excludePaths: Array.isArray(o.excludePaths)
      ? o.excludePaths.filter((p): p is string => typeof p === 'string').slice(0, 5000)
      : [],
    includeFiles: o.includeFiles === true,
  }
}

async function rawDiff(cwd: string, scope: ReviewScope): Promise<string> {
  const ctx = `-U${REVIEW_CONTEXT_LINES}`
  const opts = { timeoutMs: 40_000, maxOutput: MAX_PATCH_BYTES }
  let args: string[]
  switch (scope.kind) {
    case 'staged':
      args = ['diff', '--cached', ctx, ...DIFF_FLAGS]
      break
    case 'all': {
      const head = await runGit(cwd, ['rev-parse', '--verify', '--quiet', 'HEAD'])
      args = head.code === 0 ? ['diff', 'HEAD', ctx, ...DIFF_FLAGS] : ['diff', '--cached', ctx, ...DIFF_FLAGS]
      break
    }
    case 'commit': {
      const parents = await runGitOk(cwd, ['rev-list', '--parents', '-n', '1', scope.hash])
      const ids = parents.stdout.trim().split(/\s+/).slice(1)
      args =
        ids.length > 0
          ? ['diff', `${ids[0]}`, scope.hash, ctx, ...DIFF_FLAGS]
          : ['show', '--format=', ctx, ...DIFF_FLAGS, scope.hash]
      break
    }
    case 'branch': {
      const base = await runGit(cwd, ['rev-parse', '--verify', '--quiet', `${scope.base}^{commit}`])
      if (base.code !== 0) throw new Error(`Il ramo «${scope.base}» non esiste.`)
      args = ['diff', `${base.stdout.trim()}...HEAD`, ctx, ...DIFF_FLAGS]
      break
    }
  }
  return (await runGitOk(cwd, args, opts)).stdout
}

async function prepare(repo: GitRepo, scope: ReviewScope, options: ReviewOptions): Promise<PreparedReview> {
  if (repo.aiBlocked)
    throw new Error('Questa repo è segnata come «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.')
  const patch = await rawDiff(repo.path, scope)
  if (!patch.trim())
    throw new Error(
      scope.kind === 'staged'
        ? 'Nessun file in stage da rivedere.'
        : scope.kind === 'all'
          ? 'Nessuna modifica da rivedere.'
          : 'Non ci sono differenze da rivedere.',
    )
  const prepared = prepareReview(patch, {
    aiExclude: repo.aiExclude,
    secretAllow: repo.secretAllow,
    excludePaths: options.excludePaths,
  })
  if (prepared.included.length === 0)
    throw new Error(
      'Tutti i file sono esclusi dall’invio all’AI (lockfile, file generati, segreti o esclusioni).',
    )
  return prepared
}

/** Riepilogo di cosa verrebbe inviato, senza inviare nulla. */
export async function previewReview(
  repo: GitRepo,
  scope: ReviewScope,
  options: ReviewOptions,
): Promise<ReviewPreview> {
  const p = await prepare(repo, scope, options)
  return {
    included: p.included,
    excluded: p.excluded,
    secrets: p.secrets,
    tokens: p.tokens,
    scopeLabel: scopeLabel(scope),
    groups: p.chunks.length,
    notReviewed: p.notReviewed,
    withFiles: options.includeFiles,
  }
}

/** Contenuto di un file nel punto da rivedere, con numeri di riga; null se non utile o riservato. */
async function readContent(repo: GitRepo, scope: ReviewScope, rel: string): Promise<string | null> {
  let content: string
  try {
    if (scope.kind === 'staged' || scope.kind === 'all') {
      const full = path.resolve(repo.path, rel)
      if (!full.startsWith(path.resolve(repo.path) + path.sep)) return null
      const stat = await fs.stat(full)
      if (!stat.isFile() || stat.size > 400_000) return null
      content = await fs.readFile(full, 'utf-8')
    } else {
      const rev = scope.kind === 'commit' ? scope.hash : 'HEAD'
      const r = await runGit(repo.path, ['show', `${rev}:${rel}`], { timeoutMs: 15_000, maxOutput: 400_000 })
      if (r.code !== 0 || r.truncated) return null
      content = r.stdout
    }
  } catch {
    return null
  }
  if (content.includes('\0')) return null
  const fake: DiffFile = {
    path: rel,
    patch: `@@ -0,0 +1 @@\n${content
      .split('\n')
      .map((l) => `+${l}`)
      .join('\n')}`,
    additions: 0,
    deletions: 0,
    binary: false,
  }
  if (withoutAllowed(scanSecrets(fake), repo.secretAllow).length) return null
  return content
    .slice(0, MAX_FILE_CHARS)
    .split('\n')
    .map((l, i) => `${i + 1}| ${l}`)
    .join('\n')
}

async function contentsFor(
  repo: GitRepo,
  scope: ReviewScope,
  prepared: PreparedReview,
  paths: string[],
): Promise<{ path: string; content: string }[]> {
  let left = Math.floor(FILES_TOKENS_PER_GROUP * CHARS_PER_TOKEN)
  const out: { path: string; content: string }[] = []
  for (const p of paths) {
    const info = prepared.files.get(p)
    if (!info || info.binary || (info.additions === 0 && info.deletions > 0)) continue
    const content = await readContent(repo, scope, p)
    if (!content || content.length > left) continue
    out.push({ path: p, content })
    left -= content.length
  }
  return out
}

/** Esegue la revisione: una chiamata per gruppo di file, poi una sintesi se i gruppi sono più d'uno. */
export async function runReview(
  repo: GitRepo,
  scope: ReviewScope,
  options: ReviewOptions,
): Promise<ReviewResult> {
  const prepared = await prepare(repo, scope, options)
  if (prepared.secrets.length)
    throw new Error(
      `Possibili segreti in: ${[...new Set(prepared.secrets.map((s) => s.path))].join(', ')}. Escludili dall’invio per continuare.`,
    )
  const settings = await getStorage().readSettings()
  const language = settings.git.commitLanguage
  const label = scopeLabel(scope)
  const known = prepared.included.map((f) => f.path)
  const findings: ReviewFinding[] = []
  const parts: ReviewVerdict[] = []
  for (const [i, chunk] of prepared.chunks.entries()) {
    const { input } = await callTool(
      REVIEW_SYSTEM,
      buildReviewPrompt({
        scopeLabel: label,
        language,
        paths: chunk.paths,
        diff: chunk.text,
        fileContents: options.includeFiles
          ? await contentsFor(repo, scope, prepared, chunk.paths)
          : undefined,
        part: { index: i + 1, total: prepared.chunks.length },
      }),
      REVIEW_TOOL,
      8_000,
    )
    const r = parseReview(input, known)
    findings.push(...r.findings)
    parts.push({ summary: r.summary, verdict: r.verdict })
  }
  let verdict = parts[0] ?? { summary: '', verdict: '' }
  if (parts.length > 1) {
    const { input } = await callTool(
      SUMMARY_SYSTEM,
      buildSummaryPrompt(parts, findings.length, language),
      SUMMARY_TOOL,
      1_500,
    )
    const o = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
    verdict = {
      summary:
        typeof o.summary === 'string' && o.summary.trim()
          ? o.summary.trim()
          : parts.map((p) => p.summary).join(' '),
      verdict: typeof o.verdict === 'string' ? o.verdict.trim() : '',
    }
  }
  return {
    ...verdict,
    findings: sortFindings(findings),
    groups: prepared.chunks.length,
    notReviewed: prepared.notReviewed,
    patches: prepared.patches,
  }
}
