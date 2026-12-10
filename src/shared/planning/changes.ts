/** Le modifiche proposte dall'AI per un task: lettura, controlli, applicazione al testo, TODO e BUGS. */
import { excludeReason } from '../git-diff'
import { type PackageRequest, parsePackageRequests } from './commands'
import { parseTodo } from './docs'
import type { PlanningTask, TaskStatus } from './types'

export const MAX_CHANGES = 30
export const MAX_FILE_CHARS = 400_000
const SEVERITIES = ['bloccante', 'alta', 'media', 'bassa'] as const

export type FileChange =
  | { path: string; action: 'create' | 'write'; content: string }
  | { path: string; action: 'edit'; edits: { find: string; replace: string }[] }
  | { path: string; action: 'delete' }

export interface Bug {
  description: string
  file: string
  severity: (typeof SEVERITIES)[number]
}

export interface TaskResult {
  files: FileChange[]
  summary: string
  /** Vuoto se il task si chiude con le sole modifiche ai file. */
  manual: string
  needsFiles: string[]
  packages: PackageRequest[]
  bugs: Bug[]
}

const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown, max = 4000): string => (typeof v === 'string' ? v.slice(0, max) : '')

/** Il percorso come lo scrive l'AI, ripulito; la validità si controlla con `writeRefusal`. */
export const cleanPath = (v: unknown): string => str(v, 500).trim().replace(/\\/g, '/').replace(/^\.\//, '')

function parseChange(raw: unknown): FileChange {
  const o = record(raw)
  const path = cleanPath(o.path)
  const bad = (why: string) => new Error(`Modifica non valida per «${path || '?'}»: ${why}.`)
  if (!path) throw bad('manca il percorso')
  if (o.action === 'delete') return { path, action: 'delete' }
  if (o.action === 'create' || o.action === 'write') {
    if (typeof o.content !== 'string') throw bad('manca il contenuto')
    if (o.content.length > MAX_FILE_CHARS) throw bad('contenuto troppo lungo')
    return { path, action: o.action, content: o.content }
  }
  if (o.action === 'edit') {
    const edits = list(o.edits).map((e) => {
      const { find, replace } = record(e)
      if (typeof find !== 'string' || !find || typeof replace !== 'string')
        throw bad('ogni sostituzione vuole «find» e «replace»')
      return { find, replace }
    })
    if (!edits.length) throw bad('nessuna sostituzione')
    return { path, action: 'edit', edits }
  }
  throw bad('azione sconosciuta')
}

export function parseTaskResult(raw: unknown): TaskResult {
  const o = record(raw)
  if (!Array.isArray(o.files)) throw new Error('Manca l’elenco «files».')
  const files = o.files.map(parseChange)
  if (files.length > MAX_CHANGES) throw new Error(`Troppi file in un solo task (massimo ${MAX_CHANGES}).`)
  const seen = new Set<string>()
  for (const f of files) {
    const key = f.path.toLowerCase()
    if (seen.has(key)) throw new Error(`«${f.path}» compare due volte: serve una sola modifica per file.`)
    seen.add(key)
  }
  const empty = !files.length && ![o.summary, o.manual].some((v) => str(v).trim())
  const packages = parsePackageRequests(o.packages)
  if (empty && !packages.length && !list(o.needsFiles).length) throw new Error('Il risultato è vuoto.')
  return {
    files,
    summary: str(o.summary).trim(),
    manual: str(o.manual).trim(),
    needsFiles: list(o.needsFiles).map(cleanPath).filter(Boolean).slice(0, 15),
    packages,
    bugs: list(o.bugs)
      .slice(0, 10)
      .map((b) => {
        const bug = record(b)
        return {
          description: str(bug.description, 600).trim(),
          file: cleanPath(bug.file),
          severity: SEVERITIES.find((s) => s === bug.severity) ?? 'media',
        }
      })
      .filter((b) => b.description),
  }
}

/** I documenti che solo l'app scrive. */
const OWNED = /^(plan|todo|bugs|ending|testing)\.md$/i
const FORBIDDEN_DIRS = ['.git', '.devhub', 'node_modules', '.yarn']
/** Configurazioni che cambiano cosa esegue o scarica il gestore di pacchetti. */
const PM_CONFIG = /^(\.npmrc|\.yarnrc(\.yml)?|\.?pnpmfile\.[cm]?js|pnpm-workspace\.yaml)$/i
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i

// biome-ignore lint/suspicious/noControlCharactersInRegex: i caratteri di controllo sono proprio ciò che si vieta
const BAD_CHARS = /[<>:"|?*\x00-\x1f]/

/** Perché l'AI non può scrivere questo percorso; null se può. */
export function writeRefusal(path: string, aiExclude: string[]): string | null {
  if (path.startsWith('/') || /^[a-z]:/i.test(path)) return 'percorso assoluto'
  const parts = path.split('/')
  if (
    parts.some((p) => !p || p === '.' || p === '..' || BAD_CHARS.test(p) || /[ .]$/.test(p)) ||
    parts.some((p) => RESERVED.test(p))
  )
    return 'percorso non valido'
  // anche i nomi brevi di Windows (es. GIT~1) porterebbero in cartelle vietate
  if (parts.some((p) => FORBIDDEN_DIRS.includes(p.toLowerCase()) || /~\d/.test(p)))
    return 'cartella riservata'
  if (parts.length === 1 && OWNED.test(path)) return 'documento gestito dal Planning'
  if (parts.length > 1 && parts[0]?.toLowerCase() === 'planning') return 'cartella dei documenti del Planning'
  if (PM_CONFIG.test(parts.at(-1) as string)) return 'configurazione del gestore di pacchetti'
  return excludeReason(path, aiExclude)
}

/** Applica le sostituzioni in ordine; ogni «find» deve comparire esattamente una volta. */
export function applyEdits(
  path: string,
  content: string,
  edits: { find: string; replace: string }[],
): string {
  let out = content
  for (const { find, replace } of edits) {
    const needle = find.replace(/\r\n?/g, '\n')
    const first = out.indexOf(needle)
    const shown = JSON.stringify(needle.slice(0, 80))
    if (first < 0) throw new Error(`In «${path}» non trovo ${shown}.`)
    if (out.indexOf(needle, first + 1) >= 0)
      throw new Error(`In «${path}» ${shown} compare più volte: serve un testo più lungo.`)
    out = out.slice(0, first) + replace.replace(/\r\n?/g, '\n') + out.slice(first + needle.length)
  }
  return out
}

function decode(raw: string, from: number): string {
  let out = ''
  for (let i = from; i < raw.length; i++) {
    const c = raw[i] as string
    if (c === '"') break
    if (c !== '\\') {
      out += c
      continue
    }
    const next = raw[++i]
    if (next === undefined) break
    if (next === 'u') {
      const hex = raw.slice(i + 1, i + 5)
      if (hex.length < 4) break
      out += String.fromCharCode(Number.parseInt(hex, 16))
      i += 4
    } else out += next === 'n' ? '\n' : next === 't' ? '\t' : next === 'r' ? '' : next
  }
  return out
}

/** Dal JSON ancora incompleto: quale file l'AI sta scrivendo e la coda del testo. */
export function streamPreview(raw: string, max = 4000): { file: string; code: string } {
  const last = (pattern: RegExp) => [...raw.matchAll(pattern)].at(-1)
  const path = last(/"path"\s*:\s*"/g)
  const body = last(/"(?:content|replace)"\s*:\s*"/g)
  return {
    file: path ? decode(raw, path.index + path[0].length) : '',
    code: body && path && body.index > path.index ? decode(raw, body.index + body[0].length).slice(-max) : '',
  }
}

const MARK: Record<TaskStatus, string> = { todo: ' ', running: '~', done: 'X', manual: '#' }
const TASK_BOX = /^(\s{0,1}(?:[-*]|\d+\.)\s+)\[[ xX~#]\](\s+.+)$/

/** Cambia solo la casella del task numero `index`, lasciando intatto il resto di TODO.md. */
export function setTaskMark(markdown: string, index: number, status: TaskStatus): string {
  let n = -1
  return markdown
    .split('\n')
    .map((line) => {
      const m = TASK_BOX.exec(line.replace(/\r$/, ''))
      if (!m || ++n !== index) return line
      return `${m[1]}[${MARK[status]}]${m[2]}${line.endsWith('\r') ? '\r' : ''}`
    })
    .join('\n')
}

/** Vero se TODO.md elenca gli stessi task, nello stesso ordine, della sessione. */
export function sameTasks(markdown: string, tasks: PlanningTask[]): boolean {
  const found = parseTodo(markdown)
  return found.length === tasks.length && found.every((t, i) => t.title === tasks[i]?.title)
}

const BUG_HEADER = '| ID | Descrizione | File | Gravità | Stato |\n| --- | --- | --- | --- | --- |'

const cell = (v: string) => v.replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim() || '—'

/** Aggiunge i bug in coda alla tabella di BUGS.md (creandola se serve), senza toccare il resto. */
export function appendBugs(markdown: string, bugs: Bug[]): string {
  if (!bugs.length) return markdown
  let id = Math.max(0, ...[...markdown.matchAll(/\bBUG-(\d+)/g)].map((m) => Number(m[1])))
  const rows = bugs.map(
    (b) =>
      `| BUG-${String(++id).padStart(3, '0')} | ${cell(b.description)} | ${cell(b.file)} | ${b.severity} | Aperto |`,
  )
  const lines = (markdown.trim() ? markdown.replace(/\r\n?/g, '\n').trimEnd() : '# BUGS').split('\n')
  const header = lines.findIndex((l) => /^\|\s*ID\s*\|\s*Descrizione\s*\|\s*File\s*\|/i.test(l))
  if (header < 0) lines.push('', '## Bug rilevati dal Planning', '', ...BUG_HEADER.split('\n'), ...rows)
  else {
    let end = header
    while (lines[end + 1]?.startsWith('|')) end++
    lines.splice(end + 1, 0, ...rows)
  }
  return `${lines.join('\n')}\n`
}
