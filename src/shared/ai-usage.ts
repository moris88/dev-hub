/** Consumo di token delle chiamate AI: tipi, registrazione e riepilogo. Puro, senza accesso a file né rete. */

export interface UsageCounts {
  calls: number
  input: number
  output: number
  /** Token scritti in cache (contano come input). */
  cacheWrite: number
  /** Token letti dalla cache: costano molto meno e non entrano nel tetto mensile. */
  cacheRead: number
}

/** `days[AAAA-MM-GG][«modello|funzione»]`. */
export interface UsageData {
  schemaVersion: 1
  days: Record<string, Record<string, UsageCounts>>
}

export const USAGE_KEEP_DAYS = 400

export const FEATURE_LABEL: Record<string, string> = {
  planning: 'Planning',
  docker: 'Docker (Dockerfile e compose)',
  sql: 'SQL da testo',
  code: 'Codice da testo',
  tools: 'Strumenti (AWS, regex)',
  diagram: 'Diagrammi',
  mail: 'Posta: risposte e riassunti',
  actions: 'GitHub Actions',
  estimate: 'Stima progetto',
  task: 'Note → task',
  retrospective: 'Retrospettiva settimana',
  'week-plan': 'Piano settimanale',
  chat: 'Assistente AI',
  documents: 'Documenti',
  browser: 'Browser: domande e riassunti',
  email: 'Email',
  commit: 'Git: messaggio di commit',
  review: 'Git: revisione AI',
  'pull-request': 'Git: pull request',
  issue: 'Git: issue',
  'release-notes': 'Git: note di rilascio',
  'api-docs': 'API: documentazione OpenAPI',
  prompt: 'Prompt: generatore e prova',
  'release-version': 'Git: versione di rilascio',
  rebase: 'Git: piano di rebase',
  claude: 'Git: file di Claude',
  migration: 'Git: guida alla migrazione',
  ide: 'IDE: modifica con AI',
  'task-estimate': 'Task: stima con AI',
  'task-text': 'Task: riscrittura con AI',
  meetings: 'Riunioni: riassunti e avvisi',
  'client-analysis': 'Analisi: riassunto AI',
  assist: 'Tasto destro: traduci e chiedi all’AI',
  other: 'Altro',
}

const TOOL_FEATURE: Record<string, string> = {
  submit_estimate: 'estimate',
  submit_ide_edit: 'ide',
  submit_translation: 'assist',
  submit_answer: 'assist',
  submit_docker_file: 'docker',
  submit_sql: 'sql',
  submit_code: 'code',
  submit_chat_answer: 'chat',
  submit_task: 'task',
  submit_task_estimate: 'task-estimate',
  submit_task_text: 'task-text',
  submit_analysis_summary: 'client-analysis',
  submit_retrospective: 'retrospective',
  submit_diagram: 'diagram',
  submit_week_plan: 'week-plan',
  submit_summary: 'chat',
  submit_commit_message: 'commit',
  submit_review: 'review',
  submit_pull_request: 'pull-request',
  submit_issue: 'issue',
  submit_release_notes: 'release-notes',
  submit_version: 'release-version',
  submit_rebase_plan: 'rebase',
  submit_file: 'claude',
  submit_plan_step: 'claude',
  submit_migration_guide: 'migration',
  submit_workflow: 'actions',
  submit_job_diagnosis: 'actions',
  select_planning_files: 'planning',
  submit_survey: 'planning',
  submit_task_changes: 'planning',
  submit_doc_update: 'planning',
  submit_requirements_check: 'planning',
  submit_recap: 'planning',
  submit_api_docs: 'api-docs',
  submit_prompt_questions: 'prompt',
  submit_prompt: 'prompt',
  submit_mail_reply: 'mail',
  submit_mail_summary: 'mail',
  submit_prompt_improve: 'prompt',
  submit_prompt_check: 'prompt',
  submit_aws_schedule: 'tools',
  submit_regex: 'tools',
  submit_meeting_summary: 'meetings',
  submit_meeting_warnings: 'meetings',
}

/** Funzione (per il riepilogo) a partire dal nome dello strumento forzato della chiamata. */
export const featureFromTool = (toolName: string): string => TOOL_FEATURE[toolName] ?? 'other'

export const featureLabel = (feature: string): string => FEATURE_LABEL[feature] ?? feature

const KEY_SEP = '|'
export const usageKey = (model: string, feature: string): string => `${model}${KEY_SEP}${feature}`
export function splitUsageKey(key: string): { model: string; feature: string } {
  const i = key.lastIndexOf(KEY_SEP)
  return i < 0 ? { model: '', feature: key } : { model: key.slice(0, i), feature: key.slice(i + 1) }
}

const count = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0

export const emptyCounts = (): UsageCounts => ({
  calls: 0,
  input: 0,
  output: 0,
  cacheWrite: 0,
  cacheRead: 0,
})
export const emptyUsage = (): UsageData => ({ schemaVersion: 1, days: {} })

/** Token di una risposta dell'API (`message.usage`); `null` se la risposta non li riporta. */
export function tokensFromUsage(raw: unknown): Omit<UsageCounts, 'calls'> | null {
  if (!raw || typeof raw !== 'object') return null
  const u = raw as Record<string, unknown>
  const t = {
    input: count(u.input_tokens),
    output: count(u.output_tokens),
    cacheWrite: count(u.cache_creation_input_tokens),
    cacheRead: count(u.cache_read_input_tokens),
  }
  return t.input + t.output + t.cacheWrite + t.cacheRead > 0 ? t : null
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** Rilegge il file senza fidarsi del contenuto (modificato a mano, versione diversa…). */
export function normalizeUsage(raw: unknown): UsageData {
  const out = emptyUsage()
  const days = (raw as { days?: unknown } | null)?.days
  if (!days || typeof days !== 'object') return out
  for (const [day, rows] of Object.entries(days as Record<string, unknown>)) {
    if (!DAY.test(day) || !rows || typeof rows !== 'object') continue
    const clean: Record<string, UsageCounts> = {}
    for (const [key, c] of Object.entries(rows as Record<string, unknown>)) {
      if (!c || typeof c !== 'object') continue
      const o = c as Record<string, unknown>
      clean[key.slice(0, 200)] = {
        calls: count(o.calls),
        input: count(o.input),
        output: count(o.output),
        cacheWrite: count(o.cacheWrite),
        cacheRead: count(o.cacheRead),
      }
    }
    if (Object.keys(clean).length) out.days[day] = clean
  }
  return out
}

/** Aggiunge una chiamata al giorno indicato (non modifica `data`). */
export function addUsage(
  data: UsageData,
  entry: {
    day: string
    model: string
    feature: string
    tokens: Omit<UsageCounts, 'calls'>
  },
): UsageData {
  const key = usageKey(entry.model || 'sconosciuto', entry.feature || 'other')
  const day = data.days[entry.day] ?? {}
  const prev = day[key] ?? emptyCounts()
  return {
    ...data,
    days: {
      ...data.days,
      [entry.day]: {
        ...day,
        [key]: {
          calls: prev.calls + 1,
          input: prev.input + entry.tokens.input,
          output: prev.output + entry.tokens.output,
          cacheWrite: prev.cacheWrite + entry.tokens.cacheWrite,
          cacheRead: prev.cacheRead + entry.tokens.cacheRead,
        },
      },
    },
  }
}

/** Toglie i giorni più vecchi di `keep` giorni rispetto a `today` (AAAA-MM-GG). */
export function pruneUsage(data: UsageData, today: string, keep = USAGE_KEEP_DAYS): UsageData {
  const limit = new Date(`${today}T00:00:00Z`)
  limit.setUTCDate(limit.getUTCDate() - keep)
  const min = limit.toISOString().slice(0, 10)
  return {
    ...data,
    days: Object.fromEntries(Object.entries(data.days).filter(([d]) => d >= min)),
  }
}

/** Token usati: input + scrittura in cache + output. La lettura dalla cache non conta (si mostra a parte). */
export const spent = (c: UsageCounts): number => c.input + c.cacheWrite + c.output

const plus = (a: UsageCounts, b: UsageCounts): UsageCounts => ({
  calls: a.calls + b.calls,
  input: a.input + b.input,
  output: a.output + b.output,
  cacheWrite: a.cacheWrite + b.cacheWrite,
  cacheRead: a.cacheRead + b.cacheRead,
})

export type UsagePeriod = 'today' | '7d' | 'month' | '30d' | 'all'

export const PERIOD_LABEL: Record<UsagePeriod, string> = {
  today: 'Oggi',
  '7d': 'Ultimi 7 giorni',
  month: 'Mese corrente',
  '30d': 'Ultimi 30 giorni',
  all: 'Tutto',
}

const shiftDay = (day: string, delta: number): string => {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + delta)
  return d.toISOString().slice(0, 10)
}

/** Primo giorno (incluso) del periodo che finisce oggi. */
export function periodStart(period: UsagePeriod, today: string): string {
  if (period === 'today') return today
  if (period === '7d') return shiftDay(today, -6)
  if (period === '30d') return shiftDay(today, -29)
  if (period === 'month') return `${today.slice(0, 7)}-01`
  return '0000-00-00'
}

export interface UsageRow {
  key: string
  label: string
  counts: UsageCounts
}

export interface UsageSummary {
  total: UsageCounts
  byFeature: UsageRow[]
  byModel: UsageRow[]
  /** Un elemento per ogni giorno del periodo (anche senza chiamate), dal più vecchio; vuoto per «Tutto» senza dati. */
  byDay: { day: string; total: UsageCounts }[]
}

export function summarize(data: UsageData, period: UsagePeriod, today: string): UsageSummary {
  const from = periodStart(period, today)
  const features = new Map<string, UsageCounts>()
  const models = new Map<string, UsageCounts>()
  const perDay = new Map<string, UsageCounts>()
  let total = emptyCounts()
  for (const [day, rows] of Object.entries(data.days)) {
    if (day < from || day > today) continue
    for (const [key, c] of Object.entries(rows)) {
      const { model, feature } = splitUsageKey(key)
      total = plus(total, c)
      features.set(feature, plus(features.get(feature) ?? emptyCounts(), c))
      models.set(model, plus(models.get(model) ?? emptyCounts(), c))
      perDay.set(day, plus(perDay.get(day) ?? emptyCounts(), c))
    }
  }
  const rows = (m: Map<string, UsageCounts>, label: (k: string) => string): UsageRow[] =>
    [...m.entries()]
      .map(([key, counts]) => ({ key, label: label(key), counts }))
      .sort((a, b) => spent(b.counts) - spent(a.counts) || a.label.localeCompare(b.label))
  const first = period === 'all' ? ([...perDay.keys()].sort()[0] ?? today) : from
  const byDay: { day: string; total: UsageCounts }[] = []
  for (let d = first; d <= today && byDay.length < USAGE_KEEP_DAYS + 1; d = shiftDay(d, 1))
    byDay.push({ day: d, total: perDay.get(d) ?? emptyCounts() })
  return {
    total,
    byFeature: rows(features, featureLabel),
    byModel: rows(models, (m) => m),
    byDay,
  }
}

export type BudgetLevel = 'none' | 'ok' | 'warn' | 'over'

export interface BudgetStatus {
  level: BudgetLevel
  used: number
  budget: number
  /** 0–1+ (può superare 1). */
  ratio: number
}

export const BUDGET_WARN_RATIO = 0.8
export const MAX_BUDGET = 10_000_000_000

/** Tetto mensile (0 = nessun tetto): è un avviso, non blocca le chiamate. */
export function budgetStatus(data: UsageData, budget: number, today: string): BudgetStatus {
  const used = summarize(data, 'month', today).total
  const usedTokens = spent(used)
  if (!(budget > 0)) return { level: 'none', used: usedTokens, budget: 0, ratio: 0 }
  const ratio = usedTokens / budget
  return {
    level: ratio >= 1 ? 'over' : ratio >= BUDGET_WARN_RATIO ? 'warn' : 'ok',
    used: usedTokens,
    budget,
    ratio,
  }
}

export function normalizeBudget(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) && n > 0 ? Math.min(Math.round(n), MAX_BUDGET) : 0
}

/** CSV del riepilogo per giorno, modello e funzione (separatore «;» per Excel in italiano). */
export function usageToCsv(data: UsageData): string {
  const head = 'giorno;modello;funzione;chiamate;input;output;scrittura_cache;lettura_cache'
  const lines: string[] = []
  for (const day of Object.keys(data.days).sort()) {
    for (const [key, c] of Object.entries(data.days[day] ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
      const { model, feature } = splitUsageKey(key)
      lines.push([day, model, feature, c.calls, c.input, c.output, c.cacheWrite, c.cacheRead].join(';'))
    }
  }
  return `${[head, ...lines].join('\n')}\n`
}

/** Numero compatto per l'interfaccia: 1 234 → «1,2 k», 2 500 000 → «2,5 M». */
export function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} M`
  if (n >= 10_000) return `${Math.round(n / 1_000).toLocaleString('it-IT')} k`
  if (n >= 1_000) return `${(n / 1_000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} k`
  return String(n)
}
