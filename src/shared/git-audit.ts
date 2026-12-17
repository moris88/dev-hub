// Audit delle vulnerabilità delle dipendenze: rilevamento del gestore, parser degli output di npm/pnpm/yarn e report.
import type { PackageManager } from './git-scaffold'

export type Severity = 'critical' | 'high' | 'moderate' | 'low' | 'info'
export const SEVERITIES: Severity[] = ['critical', 'high', 'moderate', 'low', 'info']
export const SEVERITY_LABEL: Record<Severity, string> = {
  critical: 'Critica',
  high: 'Alta',
  moderate: 'Media',
  low: 'Bassa',
  info: 'Info',
}

export type FixKind = 'none' | 'safe' | 'major' | 'unknown'

export interface AuditVuln {
  name: string
  severity: Severity
  title: string
  url: string
  /** Versioni vulnerabili (es. `<4.17.21`). */
  range: string
  /** Versione installata, se l'output la indica. */
  installed: string
  /** Dipendenza diretta di questo progetto (null se l'output non lo dice). */
  direct: boolean | null
  fix: FixKind
  fixVersion: string
  /** Quanti avvisi riguardano il pacchetto. */
  advisories: number
  /** `prod` se il pacchetto arriva nell'app distribuita, `dev` se serve solo a sviluppo e build; null se non si sa (npm e Yarn). */
  scope: AuditScope
}

export type AuditScope = 'prod' | 'dev' | null

export interface AuditReport {
  pm: PackageManager
  berry: boolean
  counts: Record<Severity, number>
  total: number
  vulns: AuditVuln[]
  ranAt: string
}

// ───────── Gestore usato dalla repo ─────────

export interface PmDetection {
  pm: PackageManager
  /** Yarn 2+ (usa `yarn npm audit`). */
  berry: boolean
  lockfile: string
  /** Nomi delle dipendenze di produzione dal package.json (per il badge produzione/sviluppo di pnpm). */
  prodDeps?: string[]
}

/** Nomi delle dipendenze che finiscono nell'app: `dependencies` e `optionalDependencies`. */
export function productionDeps(pkg: Record<string, unknown>): string[] {
  return ['dependencies', 'optionalDependencies'].flatMap((key) =>
    isObj(pkg[key]) ? Object.keys(pkg[key]) : [],
  )
}

const LOCKFILES: [string, PackageManager][] = [
  ['pnpm-lock.yaml', 'pnpm'],
  ['yarn.lock', 'yarn'],
  ['package-lock.json', 'npm'],
  ['npm-shrinkwrap.json', 'npm'],
]

/** Dal lockfile (e dal campo `packageManager`) risale al gestore; null se non c'è un lockfile riconoscibile. */
export function detectPackageManager(
  files: string[],
  packageManagerField = '',
  hasYarnrcYml = false,
): PmDetection | null {
  const found = LOCKFILES.filter(([f]) => files.includes(f))
  if (found.length === 0) return null
  const field = /^(pnpm|npm|yarn)@/.exec(packageManagerField)?.[1]
  const hit = found.find(([, pm]) => pm === field) ?? found[0]
  if (!hit) return null
  const [lockfile, pm] = hit
  const major = Number(/^yarn@(\d+)/.exec(packageManagerField)?.[1] ?? 0)
  return {
    pm,
    lockfile,
    berry: pm === 'yarn' && (major >= 2 || (major === 0 && hasYarnrcYml)),
  }
}

/** Argomenti dell'audit (sempre costanti). */
export function auditArgs(pm: PackageManager, berry: boolean): string[] {
  if (pm === 'yarn' && berry) return ['npm', 'audit', '--json']
  return ['audit', '--json']
}

/** Correzione automatica compatibile: npm e pnpm correggono da soli; con yarn si aggiornano i pacchetti entro i loro range. */
export function fixArgs(pm: PackageManager, berry: boolean, packages: string[]): string[] | null {
  if (pm === 'npm') return ['audit', 'fix']
  if (pm === 'pnpm') return ['audit', '--fix=update']
  if (pm === 'yarn' && !berry && packages.length > 0) return ['upgrade', ...packages]
  return null
}

/**
 * Correzione forzata: ammette salti di versione maggiore (possibili rotture).
 * npm: `audit fix --force`. pnpm e Yarn 1 non hanno un «force»: si porta all'ultima versione ogni dipendenza diretta
 * vulnerabile (`update --latest` / `upgrade --latest`); pnpm poi sistema le indirette con `audit --fix=override`.
 * Con Yarn 1 le indirette restano da sistemare a mano. Yarn 2+: nessuna automazione.
 */
export function forceFixSteps(pm: PackageManager, berry: boolean, direct: string[]): string[][] | null {
  if (pm === 'npm') return [['audit', 'fix', '--force']]
  if (pm === 'pnpm')
    return direct.length > 0
      ? [
          ['update', '--latest', ...direct],
          ['audit', '--fix=override'],
        ]
      : [['audit', '--fix=override']]
  if (pm === 'yarn' && !berry && direct.length > 0) return [['upgrade', '--latest', ...direct]]
  return null
}

const NAME = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i
export const isPackageName = (s: string): boolean => s.length <= 214 && NAME.test(s)

// ───────── Parser ─────────

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

const toSeverity = (v: unknown): Severity => {
  const s = str(v).toLowerCase()
  return (SEVERITIES as string[]).includes(s) ? (s as Severity) : 'info'
}
const rank = (s: Severity) => SEVERITIES.indexOf(s)

const emptyCounts = (): Record<Severity, number> => ({
  critical: 0,
  high: 0,
  moderate: 0,
  low: 0,
  info: 0,
})

function finish(
  pm: PackageManager,
  berry: boolean,
  vulns: AuditVuln[],
  declared: unknown,
  ranAt: string,
): AuditReport {
  vulns.sort((a, b) => rank(a.severity) - rank(b.severity) || a.name.localeCompare(b.name))
  const counts = emptyCounts()
  for (const v of vulns) counts[v.severity]++
  // i totali dichiarati dal gestore contano gli avvisi, non i pacchetti: si usano solo se coincidono con l'elenco
  if (isObj(declared) && vulns.length === 0) for (const s of SEVERITIES) counts[s] = num(declared[s])
  const total = vulns.length > 0 ? vulns.length : SEVERITIES.reduce((n, s) => n + counts[s], 0)
  return { pm, berry, counts, total, vulns, ranAt }
}

/** `npm audit --json` (formato 2: un elemento per pacchetto vulnerabile). */
export function parseNpmAudit(raw: unknown, ranAt: string): AuditReport {
  const o = isObj(raw) ? raw : {}
  const vulns: AuditVuln[] = []
  const map = isObj(o.vulnerabilities) ? o.vulnerabilities : {}
  for (const [name, entry] of Object.entries(map)) {
    if (!isObj(entry)) continue
    const via = Array.isArray(entry.via) ? entry.via : []
    const advisories = via.filter(isObj)
    const first = advisories[0]
    const transitive = via.filter((x): x is string => typeof x === 'string')
    const fa = entry.fixAvailable
    let fix: FixKind = 'unknown'
    let fixVersion = ''
    if (fa === false) fix = 'none'
    else if (fa === true) fix = 'safe'
    else if (isObj(fa)) {
      fix = fa.isSemVerMajor === true ? 'major' : 'safe'
      fixVersion = str(fa.version)
    }
    vulns.push({
      name,
      severity: toSeverity(entry.severity),
      title: first
        ? str(first.title)
        : transitive.length
          ? `Vulnerabile tramite ${transitive.join(', ')}`
          : 'Vulnerabilità',
      url: first ? str(first.url) : '',
      range: str(entry.range),
      installed: '',
      direct: entry.isDirect === true,
      fix,
      fixVersion,
      advisories: Math.max(advisories.length, 1),
      scope: null,
    })
  }
  return finish('npm', false, vulns, isObj(o.metadata) ? o.metadata.vulnerabilities : null, ranAt)
}

/** Primo x.y.z in un intervallo (es. `>=1.2.3` → `1.2.3`). */
export function minVersion(range: string): string {
  // un intervallo solo con limite superiore (`<0.0.0`) non indica una versione che corregge
  if (/^\s*<=?\s*\d/.test(range) && !/[>^~=]\s*\d/.test(range.replace(/^\s*<=?/, ''))) return ''
  return /(\d+\.\d+\.\d+)/.exec(range)?.[1] ?? ''
}
const majorOf = (v: string) => Number(/^(\d+)\./.exec(v)?.[1] ?? Number.NaN)

interface Advisory {
  name: string
  severity: Severity
  title: string
  url: string
  vulnerable: string
  patched: string
  installed: string
  paths: string[]
  scope?: AuditScope
}

/** Raggruppa gli avvisi per pacchetto: gravità massima, avviso peggiore e correzione. */
function group(advisories: Advisory[], isDirect: (a: Advisory) => boolean): AuditVuln[] {
  const byName = new Map<string, Advisory[]>()
  for (const a of advisories) byName.set(a.name, [...(byName.get(a.name) ?? []), a])
  const out: AuditVuln[] = []
  for (const [name, list] of byName) {
    const worst = [...list].sort((a, b) => rank(a.severity) - rank(b.severity))[0]
    if (!worst) continue
    const unfixable = list.some((a) => !a.patched || a.patched === '<0.0.0')
    // serve la versione più alta tra quelle che correggono tutti gli avvisi
    const fixes = list.map((a) => minVersion(a.patched)).filter(Boolean)
    const fixVersion = fixes.sort((a, b) => cmp(b, a))[0] ?? ''
    const installed = worst.installed
    out.push({
      name,
      severity: worst.severity,
      title: worst.title,
      url: worst.url,
      range: worst.vulnerable,
      installed,
      direct: list.some(isDirect),
      fix: unfixable
        ? 'none'
        : !fixVersion
          ? 'unknown'
          : majorOf(fixVersion) > majorOf(installed)
            ? 'major'
            : 'safe',
      fixVersion: unfixable ? '' : fixVersion,
      advisories: list.length,
      scope: list.some((a) => a.scope === 'prod')
        ? 'prod'
        : list.some((a) => a.scope === 'dev')
          ? 'dev'
          : null,
    })
  }
  return out
}

function cmp(a: string, b: string): number {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0)
  return 0
}

/**
 * Produzione se un percorso del avviso passa da una dipendenza di produzione (`.>radice>…`, la radice è il secondo
 * elemento); sviluppo se tutti i percorsi partono da dipendenze di sviluppo; null senza percorsi o senza elenco.
 */
function pnpmScope(paths: string[], prodDeps: Set<string> | null): AuditScope {
  if (!prodDeps || paths.length === 0) return null
  const roots = paths.map((p) => p.split('>')[1] ?? '')
  return roots.some((r) => prodDeps.has(r)) ? 'prod' : 'dev'
}

/** `pnpm audit --json`. `prodDeps` = dipendenze di produzione del package.json (senza, il badge non si mostra). */
export function parsePnpmAudit(raw: unknown, ranAt: string, prodDeps?: string[]): AuditReport {
  const o = isObj(raw) ? raw : {}
  const prod = prodDeps ? new Set(prodDeps) : null
  const list: Advisory[] = []
  for (const adv of Object.values(isObj(o.advisories) ? o.advisories : {})) {
    if (!isObj(adv)) continue
    const findings = Array.isArray(adv.findings) ? adv.findings.filter(isObj) : []
    const paths = findings.flatMap((f) =>
      Array.isArray(f.paths) ? f.paths.filter((p): p is string => typeof p === 'string') : [],
    )
    list.push({
      name: str(adv.module_name),
      severity: toSeverity(adv.severity),
      title: str(adv.title),
      url: str(adv.url),
      vulnerable: str(adv.vulnerable_versions),
      patched: str(adv.patched_versions),
      installed: str(findings[0]?.version),
      paths,
      scope: pnpmScope(paths, prod),
    })
  }
  // un percorso `.>pacchetto` è una dipendenza diretta; `.>altro>pacchetto` passa da un altro pacchetto
  const direct = (a: Advisory) => a.paths.some((p) => p.split('>').length <= 2)
  return finish(
    'pnpm',
    false,
    group(list, direct),
    isObj(o.metadata) ? o.metadata.vulnerabilities : null,
    ranAt,
  )
}

/** `yarn audit --json` di Yarn 1: una riga JSON per avviso. */
export function parseYarnClassicAudit(text: string, ranAt: string): AuditReport {
  const list: Advisory[] = []
  let declared: unknown = null
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    let row: unknown
    try {
      row = JSON.parse(line)
    } catch {
      continue
    }
    if (!isObj(row) || !isObj(row.data)) continue
    if (row.type === 'auditSummary') declared = row.data.vulnerabilities
    if (row.type !== 'auditAdvisory') continue
    const adv = isObj(row.data.advisory) ? row.data.advisory : {}
    const res = isObj(row.data.resolution) ? row.data.resolution : {}
    const findings = Array.isArray(adv.findings) ? adv.findings.filter(isObj) : []
    list.push({
      name: str(adv.module_name),
      severity: toSeverity(adv.severity),
      title: str(adv.title),
      url: str(adv.url),
      vulnerable: str(adv.vulnerable_versions),
      patched: str(adv.patched_versions),
      installed: str(findings[0]?.version),
      paths: [str(res.path)],
    })
  }
  const direct = (a: Advisory) => a.paths.some((p) => p === a.name)
  return finish('yarn', false, group(list, direct), declared, ranAt)
}

/**
 * `yarn npm audit --json` di Yarn 2+: una riga JSON per avviso con `value` (pacchetto) e `children`.
 * Formato non verificato su un'installazione reale: se non si riconosce nulla l'interfaccia mostra l'output grezzo.
 */
export function parseYarnBerryAudit(text: string, ranAt: string): AuditReport {
  const list: Advisory[] = []
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    let row: unknown
    try {
      row = JSON.parse(line)
    } catch {
      continue
    }
    if (!isObj(row) || !isObj(row.children)) continue
    const c = row.children
    const versions = Array.isArray(c['Tree Versions'])
      ? c['Tree Versions'].filter((x): x is string => typeof x === 'string')
      : []
    list.push({
      name: str(row.value),
      severity: toSeverity(c.Severity),
      title: str(c.Issue),
      url: str(c.URL),
      vulnerable: str(c['Vulnerable Versions']),
      patched: '',
      installed: versions[0] ?? '',
      paths: [],
    })
  }
  return finish(
    'yarn',
    true,
    group(list, () => false).map((v) => ({
      ...v,
      direct: null,
      fix: 'unknown',
    })),
    null,
    ranAt,
  )
}

/** Sceglie il parser giusto; lancia se l'output non è riconoscibile. */
export function parseAudit(
  pm: PackageManager,
  berry: boolean,
  stdout: string,
  ranAt: string,
  prodDeps?: string[],
): AuditReport {
  if (pm === 'yarn') {
    const r = berry ? parseYarnBerryAudit(stdout, ranAt) : parseYarnClassicAudit(stdout, ranAt)
    if (r.total === 0 && stdout.trim() && !/auditSummary/.test(stdout) && !stdout.includes('"children"'))
      throw new Error('Output dell’audit non riconosciuto.')
    return r
  }
  let json: unknown
  try {
    json = JSON.parse(stdout)
  } catch {
    throw new Error('Output dell’audit non riconosciuto.')
  }
  if (isObj(json) && isObj(json.error))
    throw new Error(str(json.error.summary) || str(json.error.code) || 'L’audit ha restituito un errore.')
  if (pm === 'npm') return parseNpmAudit(json, ranAt)
  return parsePnpmAudit(json, ranAt, prodDeps)
}

// ───────── Report Markdown ─────────

const FIX_LABEL: Record<FixKind, string> = {
  none: 'nessuna correzione disponibile',
  safe: 'correzione compatibile',
  major: 'correzione con salto di versione maggiore',
  unknown: 'correzione non indicata',
}

export function auditToMarkdown(r: AuditReport, meta: { repo: string; date: string }): string {
  const out = [
    `# Vulnerabilità delle dipendenze: ${meta.repo}`,
    '',
    `Data: ${meta.date} · gestore: ${r.pm}${r.berry ? ' (Yarn 2+)' : ''}`,
    '',
  ]
  if (r.total === 0) return `${out.join('\n')}Nessuna vulnerabilità nota.\n`
  out.push(
    `**${r.total}** pacchetti vulnerabili: ${SEVERITIES.filter((s) => r.counts[s] > 0)
      .map((s) => `${r.counts[s]} ${SEVERITY_LABEL[s].toLowerCase()}`)
      .join(', ')}.`,
    '',
    '| Gravità | Pacchetto | Problema | Tipo | Correzione |',
    '| --- | --- | --- | --- | --- |',
  )
  const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ')
  for (const v of r.vulns)
    out.push(
      `| ${SEVERITY_LABEL[v.severity]} | ${cell(v.name)}${v.installed ? ` ${v.installed}` : ''} | ${cell(v.url ? `[${v.title}](${v.url})` : v.title)}${v.advisories > 1 ? ` (+${v.advisories - 1})` : ''} | ${v.direct === null ? '?' : v.direct ? 'diretta' : 'indiretta'} | ${FIX_LABEL[v.fix]}${v.fixVersion ? ` (${v.fixVersion})` : ''} |`,
    )
  const major = r.vulns.filter((v) => v.fix === 'major')
  if (major.length > 0)
    out.push(
      '',
      '## Da migrare a mano',
      '',
      ...major.map(
        (v) => `- ${v.name}${v.installed ? ` ${v.installed}` : ''} → ${v.fixVersion || 'versione maggiore'}`,
      ),
    )
  const none = r.vulns.filter((v) => v.fix === 'none')
  if (none.length > 0)
    out.push(
      '',
      '## Senza correzione',
      '',
      ...none.map((v) => `- ${v.name}: valuta una alternativa o un’attenuazione`),
    )
  return `${out.join('\n')}\n`
}

// ───────── Migrazione con l'AI ─────────

export const MIGRATION_SYSTEM =
  'Sei un senior engineer che guida l’aggiornamento di una dipendenza con un salto di versione maggiore per correggere una vulnerabilità. ' +
  'Usa solo ciò che sai con sicurezza sui cambiamenti incompatibili di quella libreria tra le due versioni e dichiara chiaramente quando non sei sicuro: ' +
  'non inventare API o opzioni. Riferisciti solo ai punti d’uso che ti vengono mostrati, con file e riga, e proponi la modifica concreta per ciascuno. ' +
  'Non puoi eseguire comandi né leggere le note di rilascio: indica all’utente di verificarle. Usa lo strumento fornito.'

export interface UsageSite {
  path: string
  line: number
  text: string
}

export function buildMigrationPrompt(i: {
  name: string
  from: string
  to: string
  title: string
  direct: boolean | null
  pm: PackageManager
  usages: UsageSite[]
  language: 'it' | 'en'
}): string {
  const lang = i.language === 'it' ? 'italiano' : 'inglese'
  return [
    `Guida in ${lang} per aggiornare «${i.name}» da ${i.from || 'la versione attuale'} a ${i.to || 'la versione che corregge il problema'} (gestore: ${i.pm}).`,
    `Vulnerabilità: ${i.title}.${i.direct === false ? ' Il pacchetto è una dipendenza indiretta: spiega anche quale dipendenza diretta lo porta e se conviene aggiornare quella o usare gli override.' : ''}`,
    'Struttura: 1) cosa cambia tra le versioni che incide su questo progetto, 2) comandi da eseguire, 3) modifiche al codice per ogni punto d’uso, 4) come verificare (test, build), 5) rischi e punti incerti.',
    i.usages.length
      ? `\nPunti d’uso nel progetto (${i.usages.length}):\n${i.usages.map((u) => `${u.path}:${u.line}: ${u.text}`).join('\n')}`
      : '\nNon ho trovato punti d’uso diretti nel codice (potrebbe essere usato solo da altre dipendenze o da configurazioni).',
  ].join('\n')
}

export function parseMigration(raw: unknown): string {
  const o = isObj(raw) ? raw : {}
  return str(o.guide).trim().slice(0, 40_000)
}
