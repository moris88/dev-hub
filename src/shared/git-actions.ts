/** GitHub Actions: file dei workflow (modelli e controlli) ed esecuzioni lette dall'API. */
import { parse } from 'yaml'
import { stripAnsi } from './ansi'
import { validateBranchName } from './git-branch'
import { type Issue, validateYaml } from './validators'

export const WORKFLOW_DIR = '.github/workflows'
export const MAX_WORKFLOW_BYTES = 256 * 1024
export const MAX_LOG_LINES = 5000
export const MAX_DISPATCH_INPUTS = 25

export const isWorkflowName = (name: unknown): name is string =>
  typeof name === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}\.ya?ml$/.test(name)

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

function load(source: string): unknown {
  try {
    return parse(source)
  } catch {
    return undefined
  }
}

/** Sintassi YAML (con riga e colonna) e, se è valida, la struttura minima di un workflow. */
export function checkWorkflow(source: string): Issue[] {
  const syntax = validateYaml(source).issues
  if (syntax.some((i) => i.severity === 'error')) return syntax
  const issues = [...syntax]
  const error = (message: string) => issues.push({ severity: 'error', message })
  const warn = (message: string) => issues.push({ severity: 'warning', message })
  const doc = load(source)
  if (!isObj(doc)) {
    error('Un workflow è un elenco di chiavi: servono almeno «on» e «jobs».')
    return issues
  }
  if (doc.on === undefined || doc.on === null) error('Manca «on»: quando deve partire il workflow.')
  const jobs = doc.jobs
  if (!isObj(jobs) || !Object.keys(jobs).length) {
    error('Manca «jobs», oppure è vuoto.')
    return issues
  }
  for (const [id, job] of Object.entries(jobs)) {
    if (!/^[A-Za-z_][\w-]*$/.test(id)) error(`Job «${id}»: l’id può avere lettere, numeri, «_» e «-».`)
    if (!isObj(job)) {
      error(`Job «${id}»: non è definito.`)
      continue
    }
    const needs = Array.isArray(job.needs) ? job.needs : job.needs ? [job.needs] : []
    for (const n of needs)
      if (!Object.hasOwn(jobs, String(n))) error(`Job «${id}»: «needs» cita «${n}», che non esiste.`)
    if (job.uses !== undefined) continue
    if (!job['runs-on']) error(`Job «${id}»: manca «runs-on».`)
    if (!Array.isArray(job.steps) || !job.steps.length) {
      error(`Job «${id}»: mancano gli «steps».`)
      continue
    }
    job.steps.forEach((step, i) => {
      const where = `Job «${id}», step ${i + 1}`
      if (!isObj(step)) error(`${where}: non è definito.`)
      else if ((step.run === undefined) === (step.uses === undefined))
        error(`${where}: serve «run» oppure «uses», uno solo dei due.`)
      else {
        const uses = text(step.uses)
        if (uses && !uses.startsWith('./') && !uses.startsWith('docker://') && !uses.includes('@'))
          warn(`${where}: «${uses}» non indica una versione (per esempio @v1).`)
      }
    })
  }
  return issues
}

// ───────── Avvio manuale ─────────

export interface DispatchInput {
  name: string
  description: string
  required: boolean
  type: 'string' | 'boolean' | 'choice' | 'number' | 'environment'
  default: string
  options: string[]
}

/** Se il workflow si può avviare a mano, e con quali campi. */
export function dispatchInfo(source: string): { manual: boolean; inputs: DispatchInput[] } {
  const doc = load(source)
  const on = isObj(doc) ? doc.on : undefined
  if (on === 'workflow_dispatch' || (Array.isArray(on) && on.includes('workflow_dispatch')))
    return { manual: true, inputs: [] }
  if (!isObj(on) || !Object.hasOwn(on, 'workflow_dispatch')) return { manual: false, inputs: [] }
  const block = on.workflow_dispatch
  const raw = isObj(block) && isObj(block.inputs) ? block.inputs : {}
  const inputs = Object.entries(raw).map(([name, v]): DispatchInput => {
    const o = isObj(v) ? v : {}
    const type = (['boolean', 'choice', 'number', 'environment'] as const).find((t) => t === o.type)
    return {
      name,
      description: text(o.description),
      required: o.required === true,
      type: type ?? 'string',
      default: o.default === undefined || o.default === null ? '' : String(o.default),
      options: Array.isArray(o.options) ? o.options.map(String) : [],
    }
  })
  return { manual: true, inputs }
}

export interface DispatchRequest {
  workflowId: number
  ref: string
  inputs: Record<string, string>
}

export function parseRunId(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw <= 0)
    throw new Error('Identificativo non valido.')
  return raw
}

export function parseDispatch(raw: unknown): DispatchRequest {
  const o = isObj(raw) ? raw : {}
  const ref = text(o.ref).trim()
  const problem = validateBranchName(ref)
  if (problem) throw new Error(`Ramo o tag non valido: ${problem}`)
  const entries = Object.entries(isObj(o.inputs) ? o.inputs : {})
  if (entries.length > MAX_DISPATCH_INPUTS) throw new Error('Troppi campi.')
  if (entries.some(([k, v]) => !/^[\w-]{1,100}$/.test(k) || typeof v !== 'string'))
    throw new Error('Campi non validi.')
  const inputs = Object.fromEntries(entries) as Record<string, string>
  if (JSON.stringify(inputs).length > 60_000) throw new Error('I campi sono troppo lunghi.')
  return { workflowId: parseRunId(o.workflowId), ref, inputs }
}

export type RunControl = 'rerun' | 'rerun-failed' | 'cancel'

export function parseRunControl(raw: unknown): RunControl {
  if (raw === 'rerun' || raw === 'rerun-failed' || raw === 'cancel') return raw
  throw new Error('Azione non valida.')
}

// ───────── Esecuzioni ─────────

export interface ActionsWorkflow {
  id: number
  name: string
  path: string
  /** `active`, oppure disattivato in qualche modo. */
  state: string
}

export interface ActionsRun {
  id: number
  workflowId: number
  name: string
  title: string
  branch: string
  sha: string
  event: string
  status: string
  conclusion: string
  number: number
  attempt: number
  actor: string
  startedAt: string
  updatedAt: string
  url: string
}

export interface ActionsStep {
  number: number
  name: string
  status: string
  conclusion: string
  startedAt: string
  completedAt: string
}

export interface ActionsJob {
  id: number
  name: string
  status: string
  conclusion: string
  startedAt: string
  completedAt: string
  url: string
  steps: ActionsStep[]
}

export interface RunsQuery {
  workflowId?: number
  branch?: string
  page?: number
}

export function parseRunsQuery(raw: unknown): { workflowId: number; branch: string; page: number } {
  const o = isObj(raw) ? raw : {}
  const branch = text(o.branch).trim()
  if (branch && validateBranchName(branch)) throw new Error('Ramo non valido.')
  const page = num(o.page)
  return {
    workflowId: o.workflowId ? parseRunId(o.workflowId) : 0,
    branch,
    page: Number.isInteger(page) && page >= 1 && page <= 100 ? page : 1,
  }
}

export function mapWorkflow(raw: unknown): ActionsWorkflow {
  const o = isObj(raw) ? raw : {}
  return { id: num(o.id), name: text(o.name), path: text(o.path), state: text(o.state) }
}

export function mapRun(raw: unknown): ActionsRun {
  const o = isObj(raw) ? raw : {}
  const actor = isObj(o.actor) ? o.actor : {}
  return {
    id: num(o.id),
    workflowId: num(o.workflow_id),
    name: text(o.name),
    title: text(o.display_title) || text(o.name),
    branch: text(o.head_branch),
    sha: text(o.head_sha),
    event: text(o.event),
    status: text(o.status),
    conclusion: text(o.conclusion),
    number: num(o.run_number),
    attempt: num(o.run_attempt) || 1,
    actor: text(actor.login),
    startedAt: text(o.run_started_at) || text(o.created_at),
    updatedAt: text(o.updated_at),
    url: text(o.html_url),
  }
}

export function mapJob(raw: unknown): ActionsJob {
  const o = isObj(raw) ? raw : {}
  const step = (s: unknown): ActionsStep => {
    const x = isObj(s) ? s : {}
    return {
      number: num(x.number),
      name: text(x.name),
      status: text(x.status),
      conclusion: text(x.conclusion),
      startedAt: text(x.started_at),
      completedAt: text(x.completed_at),
    }
  }
  return {
    id: num(o.id),
    name: text(o.name),
    status: text(o.status),
    conclusion: text(o.conclusion),
    startedAt: text(o.started_at),
    completedAt: text(o.completed_at),
    url: text(o.html_url),
    steps: Array.isArray(o.steps) ? o.steps.map(step) : [],
  }
}

export type RunTone = 'ok' | 'fail' | 'run' | 'skip'

export const isActive = (status: string) => status !== '' && status !== 'completed'

export function runState(status: string, conclusion: string): { label: string; tone: RunTone } {
  if (status === 'in_progress') return { label: 'In corso', tone: 'run' }
  if (status !== 'completed') return { label: 'In attesa', tone: 'run' }
  if (conclusion === 'success') return { label: 'Riuscito', tone: 'ok' }
  if (conclusion === 'failure') return { label: 'Fallito', tone: 'fail' }
  if (conclusion === 'timed_out') return { label: 'Tempo scaduto', tone: 'fail' }
  if (conclusion === 'startup_failure') return { label: 'Non avviato', tone: 'fail' }
  if (conclusion === 'cancelled') return { label: 'Annullato', tone: 'skip' }
  if (conclusion === 'skipped') return { label: 'Saltato', tone: 'skip' }
  if (conclusion === 'action_required') return { label: 'Richiede intervento', tone: 'skip' }
  return { label: 'Concluso', tone: 'skip' }
}

/** Durata leggibile; senza fine si conta fino a `now`. */
export function duration(start: string, end: string, now = Date.now()): string {
  const from = Date.parse(start)
  const to = end ? Date.parse(end) : now
  if (Number.isNaN(from) || Number.isNaN(to) || to < from) return ''
  const s = Math.round((to - from) / 1000)
  if (s < 60) return `${s} s`
  if (s < 3600) return `${Math.floor(s / 60)} min ${s % 60} s`
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`
}

// ───────── Log ─────────

export interface LogLine {
  text: string
  kind: 'error' | 'warning' | 'group' | 'command' | 'plain'
}

export interface JobLog {
  lines: LogLine[]
  /** Vero se si mostrano solo le ultime righe. */
  truncated: boolean
}

const MARKERS: [RegExp, LogLine['kind']][] = [
  [/^##\[error\]/, 'error'],
  [/^##\[warning\]/, 'warning'],
  [/^##\[group\]/, 'group'],
  [/^##\[command\]|^\[command\]/, 'command'],
]

/** Toglie orari, colori e marcatori del runner, tenendo traccia di errori e avvisi. */
export function parseLog(raw: string, cut = false): JobLog {
  const all = stripAnsi(raw.replace(/^﻿/, ''))
    .split(/\r?\n/)
    .map((line) => line.replace(/^﻿?\d{4}-\d\d-\d\dT[\d:.]+Z ?/, ''))
    .filter((line) => !line.startsWith('##[endgroup]'))
  while (all.length && !all[all.length - 1]) all.pop()
  const lines = all.slice(-MAX_LOG_LINES).map((line): LogLine => {
    const found = MARKERS.find(([re]) => re.test(line))
    return found ? { text: line.replace(found[0], ''), kind: found[1] } : { text: line, kind: 'plain' }
  })
  return { lines, truncated: cut || all.length > MAX_LOG_LINES }
}

// ───────── Modelli ─────────

export type TemplatePm = 'pnpm' | 'npm' | 'yarn'

export interface WorkflowTemplate {
  id: string
  label: string
  file: string
  content: (pm: TemplatePm, branch: string) => string
}

function setup(pm: TemplatePm): string {
  const pnpm =
    pm === 'pnpm'
      ? '      # la versione di pnpm si legge da «packageManager» nel package.json\n      - uses: pnpm/action-setup@v6\n\n'
      : ''
  const install =
    pm === 'pnpm'
      ? 'pnpm install --frozen-lockfile'
      : pm === 'yarn'
        ? 'yarn install --frozen-lockfile'
        : 'npm ci'
  return `      - uses: actions/checkout@v7

${pnpm}      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: ${pm}

      - run: ${install}
`
}

const job = (name: string, steps: string) => `jobs:
  ${name}:
    runs-on: ubuntu-latest
    steps:
${steps}`

export const WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    id: 'pr',
    label: 'Verifica delle pull request',
    file: 'pullrequest.yml',
    content: (pm, branch) => `name: Pull request

on:
  pull_request:
    branches: [${JSON.stringify(branch)}]

permissions:
  contents: read

concurrency:
  group: pr-\${{ github.event.pull_request.number }}
  cancel-in-progress: true

${job(
  'verify',
  `${setup(pm)}      - run: ${pm} run lint
      - run: ${pm} run test
      - run: ${pm} run build
`,
)}`,
  },
  {
    id: 'release',
    label: 'Release a ogni tag v*',
    file: 'release.yml',
    content: (pm) => `name: Release

on:
  push:
    tags: ["v*"]

permissions:
  contents: write

${job(
  'release',
  `${setup(pm)}      - run: ${pm} run build

      - name: Crea la release su GitHub
        env:
          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}
        run: gh release create "$GITHUB_REF_NAME" --generate-notes
`,
)}`,
  },
  {
    id: 'manual',
    label: 'Avvio manuale con un campo',
    file: 'manual.yml',
    content: () => `name: Avvio manuale

on:
  workflow_dispatch:
    inputs:
      message:
        description: "Messaggio da stampare"
        required: true
        default: "Ciao"

permissions:
  contents: read

${job(
  'run',
  `      - uses: actions/checkout@v7

      - name: Stampa il messaggio
        env:
          MESSAGE: \${{ inputs.message }}
        run: echo "$MESSAGE"
`,
)}`,
  },
  {
    id: 'schedule',
    label: 'Esecuzione programmata',
    file: 'scheduled.yml',
    content: (pm) => `name: Programmato

on:
  schedule:
    # ogni lunedì alle 6:17 (UTC)
    - cron: "17 6 * * 1"
  workflow_dispatch:

permissions:
  contents: read

${job(
  'run',
  `${setup(pm)}      - run: ${pm} run test
`,
)}`,
  },
]
