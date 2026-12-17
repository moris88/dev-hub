import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  type AuditReport,
  auditArgs,
  buildMigrationPrompt,
  detectPackageManager,
  fixArgs,
  forceFixSteps,
  isPackageName,
  MIGRATION_SYSTEM,
  type PmDetection,
  parseAudit,
  parseMigration,
  productionDeps,
  type UsageSite,
} from '@shared/git-audit'
import { excludeReason, scanSecrets } from '@shared/git-diff'
import { callToolWith } from './ai-engine-call'
import { getStorage } from './app-config'
import { findRepo, repoPath } from './git'
import { emitOutput } from './git-hooks'
import { runGit } from './git-run'
import { spawnPackageManager } from './spawn-package-manager'

const AUDIT_TIMEOUT = 90_000
const FIX_TIMEOUT = 10 * 60_000
const MAX_USAGES = 40

interface PmResult {
  code: number | null
  stdout: string
  stderr: string
  missing: boolean
  timedOut: boolean
}

/** Esegue npm, pnpm o yarn con argomenti costanti; su Windows serve la shell (sono script .cmd). */
function runPm(
  pm: string,
  cwd: string,
  args: string[],
  timeoutMs: number,
  onData?: (text: string, stream: 'stdout' | 'stderr') => void,
): Promise<PmResult> {
  return new Promise((resolve) => {
    let stdout = ''
    let stderr = ''
    let timedOut = false
    const child = spawnPackageManager(pm, args, {
      cwd,
      windowsHide: true,
      env: { ...process.env, CI: '1', NO_COLOR: '1' },
    })
    const timer = setTimeout(() => {
      timedOut = true
      child.kill()
    }, timeoutMs)
    child.stdout?.on('data', (d: Buffer) => {
      const t = d.toString()
      if (stdout.length < 20_000_000) stdout += t
      onData?.(t, 'stdout')
    })
    child.stderr?.on('data', (d: Buffer) => {
      const t = d.toString()
      if (stderr.length < 2_000_000) stderr += t
      onData?.(t, 'stderr')
    })
    child.once('error', () => {
      clearTimeout(timer)
      resolve({ code: null, stdout, stderr, missing: true, timedOut })
    })
    child.once('close', (code) => {
      clearTimeout(timer)
      resolve({ code, stdout, stderr, missing: false, timedOut })
    })
  })
}

async function detect(root: string): Promise<PmDetection> {
  const files = await fs.readdir(root)
  let pkg: Record<string, unknown> = {}
  try {
    pkg = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf-8')) as Record<string, unknown>
  } catch {
    throw new Error('In questa repo non c’è un package.json leggibile: l’audit serve per progetti Node.')
  }
  const found = detectPackageManager(
    files,
    typeof pkg.packageManager === 'string' ? pkg.packageManager : '',
    files.includes('.yarnrc.yml'),
  )
  if (!found)
    throw new Error(
      'Non trovo un lockfile (package-lock.json, pnpm-lock.yaml o yarn.lock): senza, l’audit non può sapere quali versioni sono installate.',
    )
  return { ...found, prodDeps: productionDeps(pkg) }
}

function explainFailure(r: PmResult, pm: string): string {
  if (r.missing) return `${pm} non è installato o non è nel PATH (prova «corepack enable»).`
  if (r.timedOut) return 'L’audit non ha risposto in tempo: controlla la connessione e riprova.'
  const text = `${r.stderr}\n${r.stdout}`
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|network|fetch failed/i.test(text))
    return 'Non riesco a raggiungere il registro dei pacchetti: l’audit ha bisogno della rete.'
  if (/ENOLOCK|lockfile/i.test(text))
    return 'Manca il lockfile o non è aggiornato: esegui prima un’installazione.'
  return `L’audit non è riuscito (codice ${r.code ?? '?'}). ${r.stderr.trim().split('\n').slice(-3).join(' ').slice(0, 300)}`.trim()
}

export interface AuditRunResult {
  report: AuditReport
  lockfile: string
  /** L'azione automatica disponibile per questo gestore, in parole. */
  fixAvailable: boolean
}

async function runAudit(root: string, d: PmDetection): Promise<AuditReport> {
  // il gestore esce con codice diverso da zero quando trova vulnerabilità: conta l'output, non il codice
  const r = await runPm(d.pm, root, auditArgs(d.pm, d.berry), AUDIT_TIMEOUT)
  if (r.missing || r.timedOut || !r.stdout.trim()) throw new Error(explainFailure(r, d.pm))
  try {
    return parseAudit(d.pm, d.berry, r.stdout, new Date().toISOString(), d.prodDeps)
  } catch (e) {
    throw new Error(`${e instanceof Error ? e.message : String(e)} ${explainFailure(r, d.pm)}`.trim())
  }
}

export async function auditRun(id: string): Promise<AuditRunResult> {
  const root = await fs.realpath(await repoPath(id))
  const d = await detect(root)
  const report = await runAudit(root, d)
  return {
    report,
    lockfile: d.lockfile,
    fixAvailable: fixArgs(d.pm, d.berry, ['x']) !== null,
  }
}

export interface AuditFixResult {
  before: AuditReport
  after: AuditReport | null
  /** Esito del comando di correzione. */
  ok: boolean
  /** Cosa fare a mano se la correzione non è riuscita del tutto. */
  note: string
}

/**
 * Correzione automatica: `npm audit fix`, `pnpm audit --fix=update` o, con Yarn 1, l'aggiornamento dei pacchetti vulnerabili
 * entro i loro range. Non forza mai salti di versione maggiore. Rifiuta se package.json o il lockfile hanno modifiche
 * non committate, così il risultato si vede (e si annulla) con un diff pulito.
 */
export async function auditFix(id: string, rawRunId: unknown, force = false): Promise<AuditFixResult> {
  const runId = typeof rawRunId === 'string' ? rawRunId.slice(0, 80) : ''
  const root = await fs.realpath(await repoPath(id))
  const d = await detect(root)
  const dirty = await runGit(root, ['status', '--porcelain', '--', 'package.json', d.lockfile], {
    timeoutMs: 15_000,
  })
  if (dirty.stdout.trim())
    throw new Error(
      'package.json o il lockfile hanno modifiche non committate: committale o accantonale prima, così la correzione si distingue.',
    )
  const before = await runAudit(root, d)
  const safe = before.vulns.filter((v) => v.fix === 'safe' && isPackageName(v.name)).map((v) => v.name)
  const direct = before.vulns
    .filter((v) => v.direct === true && v.fix !== 'none' && isPackageName(v.name))
    .map((v) => v.name)
  const steps = force
    ? forceFixSteps(d.pm, d.berry, direct)
    : ((a) => (a ? [a] : null))(fixArgs(d.pm, d.berry, safe))
  if (!steps)
    throw new Error(
      d.pm === 'yarn' && d.berry
        ? 'Con Yarn 2+ la correzione automatica non c’è: aggiorna i pacchetti con «yarn up <pacchetto>».'
        : 'Nessuna correzione automatica da applicare.',
    )
  if (!force && safe.length === 0 && d.pm === 'yarn')
    return {
      before,
      after: before,
      ok: true,
      note: 'Nessun pacchetto ha una correzione compatibile.',
    }
  const emit = (text: string, stream: 'stdout' | 'stderr') =>
    emitOutput({ repoId: id, runId, hookId: 'audit', stream, text })
  let r: PmResult | null = null
  for (const args of steps) {
    emit(`$ ${d.pm} ${args.join(' ')}\n`, 'stdout')
    r = await runPm(d.pm, root, args, FIX_TIMEOUT, emit)
    // pnpm più vecchi non conoscono «--fix=<metodo>»: si riprova con il semplice «--fix»
    const method = args.find((a) => a.startsWith('--fix='))
    if (
      d.pm === 'pnpm' &&
      method &&
      r.code !== 0 &&
      /unknown option|invalid.*--fix|INVALID_FIX/i.test(`${r.stderr}${r.stdout}`)
    ) {
      const plain = args.map((a) => (a === method ? '--fix' : a))
      emit(`$ ${d.pm} ${plain.join(' ')}\n`, 'stdout')
      r = await runPm(d.pm, root, plain, FIX_TIMEOUT, emit)
    }
    if (r.missing || r.timedOut || r.code !== 0) break
  }
  if (!r) throw new Error('Nessuna correzione automatica da applicare.')
  const ok = !r.missing && !r.timedOut && r.code === 0
  let after: AuditReport | null = null
  try {
    after = await runAudit(root, d)
  } catch {
    after = null
  }
  const left = after ? after.vulns.filter((v) => v.fix === 'major').length : 0
  const remaining = after ? after.total : 0
  return {
    before,
    after,
    ok,
    note: !ok
      ? explainFailure(r, d.pm)
      : force
        ? remaining > 0
          ? `Restano ${remaining} pacchetti vulnerabili (di solito indiretti o senza correzione). Controlla che l’app funzioni e rivedi le modifiche: la correzione forzata può rompere la compatibilità.`
          : 'Correzione forzata applicata: controlla che l’app funzioni e rivedi le modifiche prima di committare.'
        : left > 0
          ? `${left} ${left === 1 ? 'pacchetto richiede' : 'pacchetti richiedono'} un salto di versione maggiore: non lo applico da solo (usa «Guida alla migrazione»).`
          : '',
  }
}

// ───────── Migrazione con l'AI ─────────

const MIGRATION_TOOL = {
  name: 'submit_migration_guide',
  description: 'Consegna la guida alla migrazione in Markdown.',
  input_schema: {
    type: 'object' as const,
    properties: {
      guide: { type: 'string', description: 'Guida completa in Markdown' },
    },
    required: ['guide'],
  },
}

const NOISE = /(^|\/)(package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|CHANGELOG[^/]*)$/i
const cut = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '')

/** Dove il pacchetto è importato nel codice (solo righe che lo citano come modulo); esclusi segreti e file riservati. */
export async function findUsages(root: string, name: string, aiExclude: string[]): Promise<UsageSite[]> {
  const r = await runGit(
    root,
    [
      'grep',
      '-n',
      '-I',
      '-F',
      '--no-color',
      '-e',
      `'${name}'`,
      '-e',
      `"${name}"`,
      '-e',
      `'${name}/`,
      '-e',
      `"${name}/`,
    ],
    { timeoutMs: 20_000 },
  )
  const out: UsageSite[] = []
  for (const line of r.stdout.split('\n')) {
    const m = /^(.+?):(\d+):(.*)$/.exec(line)
    if (!m?.[1] || !m[2]) continue
    const file = m[1]
    if (NOISE.test(file) || excludeReason(file, aiExclude)) continue
    const text = (m[3] ?? '').trim().slice(0, 200)
    const synthetic = `@@ -0,0 +1,1 @@\n+${text}`
    if (
      scanSecrets({
        path: file,
        patch: synthetic,
        additions: 0,
        deletions: 0,
        binary: false,
      }).length > 0
    )
      continue
    out.push({ path: file, line: Number(m[2]), text })
    if (out.length >= MAX_USAGES) break
  }
  return out
}

export interface MigrationResult {
  guide: string
  usages: number
}

export async function auditMigration(id: string, raw: unknown): Promise<MigrationResult> {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const name = typeof o.name === 'string' ? o.name.trim() : ''
  if (!isPackageName(name)) throw new Error('Nome di pacchetto non valido.')
  const repo = await findRepo(id)
  if (repo.aiBlocked)
    throw new Error('Questa repo è segnata come «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.')
  const root = await fs.realpath(await repoPath(id))
  const d = await detect(root)
  const usages = await findUsages(root, name, repo.aiExclude ?? [])
  const settings = await getStorage().readSettings()
  const { input } = await callToolWith(
    MIGRATION_SYSTEM,
    buildMigrationPrompt({
      name,
      from: cut(o.from, 40),
      to: cut(o.to, 40),
      title: cut(o.title, 300),
      direct: typeof o.direct === 'boolean' ? o.direct : null,
      pm: d.pm,
      usages,
      language: settings.git.commitLanguage,
    }),
    MIGRATION_TOOL,
    8_000,
  )
  const guide = parseMigration(input)
  if (!guide) throw new Error('L’AI non ha restituito la guida: riprova.')
  return { guide, usages: usages.length }
}
