import { stripSignatures } from './git-commit-prompt'
import type { SecretFinding } from './git-diff'

// ───────── Tipi condivisi con l'interfaccia ─────────

export interface TagInfo {
  name: string
  /** `tag` = annotato, `commit` = leggero. */
  kind: 'annotated' | 'lightweight'
  /** Commit puntato. */
  commit: string
  shortCommit: string
  date: string
  subject: string
  /** Pubblicato su origin; null se non è stato controllato. */
  pushed: boolean | null
}

export interface ReleaseCommit {
  hash: string
  shortHash: string
  subject: string
  body: string
}

export interface ReleaseContext {
  branch: string | null
  defaultBranch: string
  /** Ultimo tag di versione raggiungibile da HEAD, se esiste. */
  lastTag: string | null
  prefix: string
  commits: ReleaseCommit[]
  /** Oltre il limite i commit sono tagliati (restano i più recenti). */
  truncated: boolean
  suggestion: VersionSuggestion
  checks: ReleaseCheck[]
}

export interface ReleaseCheck {
  id: 'clean' | 'branch' | 'upstream' | 'commits'
  ok: boolean
  text: string
}

export interface VersionSuggestion {
  version: string
  bump: Bump | null
  reason: string
  /** Falso se i messaggi non sono Conventional Commits: l'incremento è solo un'ipotesi. */
  conventional: boolean
}

export interface TagCreateInput {
  name: string
  /** `HEAD` oppure l'hash completo di un commit. */
  commit: string
  message: string
}

export interface TagCreateResult {
  tag: TagInfo
  warnings: string[]
}

export type ReleaseStep = 'changelog' | 'tag' | 'push'

export interface ReleaseStepInput {
  step: ReleaseStep
  version: string
  message: string
  /** Voce di CHANGELOG da scrivere (solo per `changelog`); vuota = nessun changelog. */
  changelogEntry: string
  updatePackageJson: boolean
}

export interface ReleaseStepResult {
  step: ReleaseStep
  message: string
  /** Hash del commit creato (changelog). */
  commit: string | null
}

export interface ReleaseAiPreview {
  commits: number
  /** Commit i cui diff vengono inviati perché il messaggio non basta. */
  withDiff: number
  included: { path: string; additions: number; deletions: number; truncated: boolean }[]
  excluded: { path: string; reason: string }[]
  secrets: SecretFinding[]
  tokens: number
}

export interface ChangelogPreview {
  exists: boolean
  /** Il file contiene già questa versione. */
  duplicate: boolean
  entry: string
}

// ───────── Versioni ─────────

export type Bump = 'major' | 'minor' | 'patch'

export interface Semver {
  major: number
  minor: number
  patch: number
  pre: string
}

const VERSION = /^(v?)(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/

export function parseVersion(tag: string): { prefix: string; version: Semver } | null {
  const m = VERSION.exec(tag.trim())
  if (!m) return null
  return {
    prefix: m[1] as string,
    version: { major: Number(m[2]), minor: Number(m[3]), patch: Number(m[4]), pre: m[5] ?? '' },
  }
}

export const formatVersion = (prefix: string, v: Semver): string =>
  `${prefix}${v.major}.${v.minor}.${v.patch}${v.pre ? `-${v.pre}` : ''}`

/** Ordine semver (una pre-release viene prima della versione finale). */
export function compareVersions(a: Semver, b: Semver): number {
  return (
    a.major - b.major ||
    a.minor - b.minor ||
    a.patch - b.patch ||
    (a.pre === b.pre ? 0 : a.pre === '' ? 1 : b.pre === '' ? -1 : a.pre < b.pre ? -1 : 1)
  )
}

/** Il tag di versione più alto tra quelli dati (ignora quelli che non sono semver). */
export function latestVersionTag(tags: string[]): string | null {
  let best: { tag: string; v: Semver } | null = null
  for (const tag of tags) {
    const p = parseVersion(tag)
    if (p && (!best || compareVersions(p.version, best.v) > 0)) best = { tag, v: p.version }
  }
  return best?.tag ?? null
}

/** Il prefisso (`v` o nessuno) usato dai tag esistenti; `v` se non ce ne sono. */
export function detectPrefix(tags: string[]): string {
  const parsed = tags.map(parseVersion).filter((p) => p !== null)
  if (!parsed.length) return 'v'
  return parsed.filter((p) => p.prefix === 'v').length >= parsed.length / 2 ? 'v' : ''
}

export function bumpVersion(prefix: string, v: Semver, bump: Bump): string {
  const next: Semver =
    bump === 'major'
      ? { major: v.major + 1, minor: 0, patch: 0, pre: '' }
      : bump === 'minor'
        ? { major: v.major, minor: v.minor + 1, patch: 0, pre: '' }
        : { major: v.major, minor: v.minor, patch: v.pre ? v.patch : v.patch + 1, pre: '' }
  return formatVersion(prefix, next)
}

/** Nome di tag accettabile (git check-ref-format lo ripete nel main). */
export function validateTagName(name: string): string | null {
  const n = name.trim()
  if (!n) return 'Scrivi il nome del tag.'
  if (n.length > 100) return 'Il nome è troppo lungo.'
  if (n.startsWith('-') || n.startsWith('.') || n.endsWith('.') || n.endsWith('/') || n.endsWith('.lock'))
    return 'Il nome non può iniziare con «-» o «.» né finire con «.», «/» o «.lock».'
  if (/[\s~^:?*[\\]|\.\.|@\{|\/\/|^@$/.test(n))
    return 'Il nome contiene caratteri non ammessi (spazi, ~ ^ : ? * [ \\ .. @{).'
  // biome-ignore lint/suspicious/noControlCharactersInRegex: serve proprio a rifiutarli
  if (/[\x00-\x1f\x7f]/.test(n)) return 'Il nome contiene caratteri di controllo.'
  return null
}

// ───────── Commit → tipo ─────────

export interface ConventionalInfo {
  type: string | null
  scope: string | null
  breaking: boolean
  description: string
}

const CONVENTIONAL = /^(\w+)(?:\(([^)]*)\))?(!)?:\s*(.+)$/

export function parseConventional(subject: string, body = ''): ConventionalInfo {
  const m = CONVENTIONAL.exec(subject.trim())
  const breakingBody = /^BREAKING[ -]CHANGE:/m.test(body)
  if (!m) return { type: null, scope: null, breaking: breakingBody, description: subject.trim() }
  return {
    type: (m[1] as string).toLowerCase(),
    scope: m[2] || null,
    breaking: m[3] === '!' || breakingBody,
    description: (m[4] as string).trim(),
  }
}

/** Numeri `#123` citati nel testo (PR o issue), senza doppioni. */
export function extractRefs(text: string): number[] {
  const out = new Set<number>()
  for (const m of text.matchAll(/(?:^|[\s(])#(\d{1,7})\b/g)) out.add(Number(m[1]))
  return [...out]
}

export type SectionKey = 'breaking' | 'feature' | 'fix' | 'perf' | 'other'

export const SECTION_LABELS: Record<SectionKey, string> = {
  breaking: 'Modifiche incompatibili',
  feature: 'Nuove funzioni',
  fix: 'Correzioni',
  perf: 'Prestazioni',
  other: 'Altro',
}

export const sectionOf = (c: ConventionalInfo): SectionKey =>
  c.breaking
    ? 'breaking'
    : c.type === 'feat'
      ? 'feature'
      : c.type === 'fix'
        ? 'fix'
        : c.type === 'perf'
          ? 'perf'
          : 'other'

/** Commit raggruppati per tipo, nell'ordine delle sezioni; i commit di sola manutenzione finiscono in «Altro». */
export function groupCommits(
  commits: ReleaseCommit[],
): { key: SectionKey; label: string; commits: ReleaseCommit[] }[] {
  const order: SectionKey[] = ['breaking', 'feature', 'fix', 'perf', 'other']
  const map = new Map<SectionKey, ReleaseCommit[]>()
  for (const c of commits) {
    const key = sectionOf(parseConventional(c.subject, c.body))
    map.set(key, [...(map.get(key) ?? []), c])
  }
  return order
    .filter((k) => map.has(k))
    .map((k) => ({ key: k, label: SECTION_LABELS[k], commits: map.get(k) as ReleaseCommit[] }))
}

/** Incremento suggerito dai commit; in 0.x le modifiche incompatibili salgono solo di minor. */
export function suggestVersion(
  commits: ReleaseCommit[],
  last: string | null,
  prefix: string,
): VersionSuggestion {
  const base = last ? parseVersion(last)?.version : null
  const from: Semver = base ?? { major: 0, minor: 0, patch: 0, pre: '' }
  const infos = commits.map((c) => parseConventional(c.subject, c.body))
  const conventional = infos.length > 0 && infos.filter((i) => i.type).length >= infos.length / 2
  if (!base)
    return {
      version: `${prefix}0.1.0`,
      bump: null,
      reason: 'Nessun tag di versione: si parte da 0.1.0.',
      conventional,
    }
  if (!commits.length)
    return {
      version: bumpVersion(prefix, from, 'patch'),
      bump: null,
      reason: 'Nessun commit dopo l’ultimo tag.',
      conventional,
    }
  if (!conventional)
    return {
      version: bumpVersion(prefix, from, 'patch'),
      bump: null,
      reason: 'I messaggi non sono Conventional Commits: scegli tu l’incremento.',
      conventional,
    }
  const breaking = infos.some((i) => i.breaking)
  const bump: Bump = breaking
    ? from.major === 0
      ? 'minor'
      : 'major'
    : infos.some((i) => i.type === 'feat')
      ? 'minor'
      : 'patch'
  const reason = breaking
    ? from.major === 0
      ? 'Modifiche incompatibili in 0.x: sale il minor.'
      : 'Ci sono modifiche incompatibili: sale il major.'
    : bump === 'minor'
      ? 'Ci sono nuove funzioni: sale il minor.'
      : 'Solo correzioni e manutenzione: sale il patch.'
  return { version: bumpVersion(prefix, from, bump), bump, reason, conventional }
}

// ───────── Versione suggerita dall'AI ─────────

export const VERSION_SYSTEM =
  'Scegli il numero della prossima versione di un software con il versionamento semantico, leggendo solo i messaggi dei commit ' +
  'dall’ultimo tag. Modifiche incompatibili = major (in 0.x salgono solo il minor), nuove funzioni = minor, solo correzioni e ' +
  'manutenzione = patch. Non inventare nulla che non compaia nei messaggi. Usa lo strumento fornito.'

export function buildVersionPrompt(i: {
  language: 'it' | 'en'
  last: string | null
  prefix: string
  commits: { subject: string; body: string }[]
}): string {
  const lang = i.language === 'it' ? 'italiano' : 'inglese'
  const lines = [
    i.last
      ? `Ultimo tag di versione: ${i.last}. Proponi la versione successiva, con lo stesso prefisso («${i.prefix}»).`
      : `Non esiste ancora un tag di versione: proponi la prima, con prefisso «${i.prefix}».`,
    `«reason»: una frase in ${lang} che spiega l'incremento scelto. «message»: messaggio del tag annotato, una riga in ${lang}, ` +
      'senza righe «Co-Authored-By».',
    '',
    `Commit (${i.commits.length}):`,
  ]
  for (const c of i.commits) {
    lines.push(`- ${c.subject}`)
    if (c.body.trim()) lines.push(`  ${c.body.trim().replace(/\s+/g, ' ').slice(0, 240)}`)
  }
  return lines.join('\n')
}

export interface AiVersion {
  version: string
  reason: string
  /** Messaggio proposto per il tag annotato. */
  message: string
}

/**
 * Controlla la proposta dell'AI: nome valido, stesso prefisso dei tag esistenti e versione davvero successiva
 * all'ultima; altrimenti `null` (si ricade sul suggerimento dai commit).
 */
export function parseAiVersion(raw: unknown, last: string | null, prefix: string): AiVersion | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const proposed = typeof r.version === 'string' ? r.version.trim() : ''
  const parsed = parseVersion(proposed)
  if (!parsed || validateTagName(proposed)) return null
  const version = formatVersion(prefix, parsed.version)
  const base = last ? parseVersion(last)?.version : null
  if (base && compareVersions(parsed.version, base) <= 0) return null
  const reason = typeof r.reason === 'string' ? stripSignatures(r.reason.trim()).slice(0, 400) : ''
  const message =
    typeof r.message === 'string' ? stripSignatures(r.message.trim()).split('\n')[0]?.slice(0, 200) : ''
  return { version, reason, message: message || version }
}

// ───────── Note di rilascio con l'AI ─────────

export const MAX_RELEASE_COMMITS = 200

export interface ReleaseNotesItem {
  text: string
  /** Hash completi dei commit a cui si riferisce la voce. */
  commits: string[]
  pr: number | null
}

export interface ReleaseNotes {
  title: string
  summary: string
  sections: { key: SectionKey; label: string; items: ReleaseNotesItem[] }[]
  /** Cosa devono fare gli utenti per le modifiche incompatibili. */
  breaking: string[]
  warnings: string[]
}

export const RELEASE_NOTES_SYSTEM =
  'Scrivi le note di rilascio di un software per chi lo usa, non per chi lo sviluppa: parla di cosa cambia e perché conta, ' +
  'senza gergo interno né nomi di file. Ogni voce deve riferirsi a commit reali dell’elenco (con il loro identificatore) e ' +
  'non devi inventare nulla che non compaia nei messaggi o nei diff. Unisci i commit sullo stesso argomento in una sola voce, ' +
  'ignora la manutenzione senza effetti visibili. Usa lo strumento fornito.'

export const RELEASE_ID_LENGTH = 10

export interface ReleasePromptCommit {
  id: string
  subject: string
  body: string
  diff: string
}

export function buildNotesPrompt(i: {
  language: 'it' | 'en'
  version: string
  previous: string | null
  commits: ReleasePromptCommit[]
}): string {
  const lang = i.language === 'it' ? 'italiano' : 'inglese'
  const lines = [
    `Scrivi le note di rilascio della versione ${i.version}${i.previous ? ` (precedente: ${i.previous})` : ''} in ${lang}.`,
    '',
    'Regole:',
    '- Raggruppa in sezioni: feature (nuove funzioni), fix (correzioni), perf (prestazioni), other (altro), breaking (modifiche incompatibili).',
    '- Ogni voce è una frase chiara; indica in «commits» gli identificatori dei commit che la compongono e, se compare nei messaggi, il numero della PR.',
    '- Nelle modifiche incompatibili spiega cosa devono cambiare gli utenti.',
    '- «title» è un titolo breve della release; «summary» sono 2-4 frasi sul tema principale.',
    '- Non aggiungere righe «Co-Authored-By» né firme.',
    '',
    `Commit (${i.commits.length}):`,
  ]
  for (const c of i.commits) {
    lines.push('', `### ${c.id} — ${c.subject}`)
    if (c.body.trim()) lines.push(c.body.trim().slice(0, 1200))
    if (c.diff.trim()) lines.push('Diff (il messaggio non basta):', '```diff', c.diff.trim(), '```')
  }
  return lines.join('\n')
}

const text = (v: unknown, max: number): string =>
  typeof v === 'string' ? stripSignatures(v.trim()).slice(0, max) : ''

/** Ripulisce la risposta dell'AI: le voci devono riferirsi a commit veri, altrimenti sono scartate. */
export function parseReleaseNotes(raw: unknown, commits: ReleaseCommit[]): ReleaseNotes {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const byPrefix = (id: string): string | null => {
    const clean = id.trim().toLowerCase()
    if (clean.length < 7) return null
    const hit = commits.filter((c) => c.hash.startsWith(clean))
    return hit.length === 1 ? (hit[0] as ReleaseCommit).hash : null
  }
  const warnings: string[] = []
  const keys = new Set<SectionKey>(['breaking', 'feature', 'fix', 'perf', 'other'])
  const sections = new Map<SectionKey, ReleaseNotesItem[]>()
  let dropped = 0
  const rawSections = Array.isArray(input.sections) ? input.sections : []
  for (const s of rawSections) {
    const sec = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>
    const key = keys.has(sec.key as SectionKey) ? (sec.key as SectionKey) : 'other'
    for (const it of Array.isArray(sec.items) ? sec.items : []) {
      const item = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>
      const hashes = [
        ...new Set(
          (Array.isArray(item.commits) ? item.commits : [])
            .map((c) => (typeof c === 'string' ? byPrefix(c) : null))
            .filter((h): h is string => h !== null),
        ),
      ]
      const body = text(item.text, 600)
      if (!body || !hashes.length) {
        dropped++
        continue
      }
      const pr = typeof item.pr === 'number' && Number.isInteger(item.pr) && item.pr > 0 ? item.pr : null
      sections.set(key, [...(sections.get(key) ?? []), { text: body, commits: hashes, pr }])
    }
  }
  if (dropped)
    warnings.push(
      `${dropped} ${dropped === 1 ? 'voce scartata' : 'voci scartate'}: non si riferivano a commit dell’elenco.`,
    )
  const order: SectionKey[] = ['breaking', 'feature', 'fix', 'perf', 'other']
  const breaking = (Array.isArray(input.breaking) ? input.breaking : [])
    .map((b) => text(b, 500))
    .filter(Boolean)
    .slice(0, 20)
  return {
    title: text(input.title, 120),
    summary: text(input.summary, 800),
    sections: order
      .filter((k) => sections.has(k))
      .map((k) => ({ key: k, label: SECTION_LABELS[k], items: sections.get(k) as ReleaseNotesItem[] })),
    breaking,
    warnings,
  }
}

/** Messaggio del tag annotato: titolo e sintesi. */
export function tagMessage(version: string, notes: Pick<ReleaseNotes, 'title' | 'summary'>): string {
  const head = notes.title ? `${version} — ${notes.title}` : version
  return notes.summary ? `${head}\n\n${notes.summary}` : head
}

const refs = (item: ReleaseNotesItem, short: (h: string) => string): string => {
  const parts = [...(item.pr ? [`#${item.pr}`] : []), ...item.commits.map(short)]
  return parts.length ? ` (${parts.join(', ')})` : ''
}

/** Note in Markdown (corpo della release GitHub). */
export function notesToMarkdown(notes: ReleaseNotes): string {
  const short = (h: string) => h.slice(0, 7)
  const out: string[] = []
  if (notes.summary) out.push(notes.summary, '')
  for (const s of notes.sections) {
    out.push(`## ${s.label}`, '', ...s.items.map((i) => `- ${i.text}${refs(i, short)}`), '')
  }
  if (notes.breaking.length) out.push('## Come aggiornare', '', ...notes.breaking.map((b) => `- ${b}`), '')
  return `${out.join('\n').trim()}\n`
}

/** Voce di CHANGELOG nello stile Keep a Changelog. */
export function changelogEntry(version: string, date: string, notes: ReleaseNotes): string {
  const short = (h: string) => h.slice(0, 7)
  const out: string[] = [`## [${version.replace(/^v/, '')}] - ${date}`, '']
  if (notes.summary) out.push(notes.summary, '')
  for (const s of notes.sections)
    out.push(`### ${s.label}`, '', ...s.items.map((i) => `- ${i.text}${refs(i, short)}`), '')
  if (notes.breaking.length) out.push('### Come aggiornare', '', ...notes.breaking.map((b) => `- ${b}`), '')
  return `${out.join('\n').trim()}\n`
}

const CHANGELOG_HEADER = '# Changelog\n\nTutte le modifiche rilevanti del progetto sono elencate qui.\n'

/** Il file con la voce nuova in testa (sotto l'intestazione e un eventuale «Unreleased»); lo crea se manca. */
export function insertChangelog(existing: string | null, entry: string): string {
  if (!existing?.trim()) return `${CHANGELOG_HEADER}\n${entry}`
  const lines = existing.replace(/\r\n/g, '\n').split('\n')
  const at = lines.findIndex((l, i) => /^##\s/.test(l) && !(i >= 0 && /^##\s*\[?unreleased/i.test(l)))
  if (at === -1) return `${existing.trimEnd()}\n\n${entry}`
  return `${[...lines.slice(0, at)].join('\n').trimEnd()}\n\n${entry}\n${lines.slice(at).join('\n')}`
}

/** Il file contiene già una voce per questa versione? */
export const hasChangelogVersion = (existing: string | null, version: string): boolean =>
  !!existing &&
  new RegExp(
    `^##\\s*\\[?v?${version.replace(/^v/, '').replace(/[.+*?^${}()|[\]\\]/g, '\\$&')}\\]?(\\s|$)`,
    'm',
  ).test(existing)

/** Sostituisce `"version"` in un package.json senza riformattarlo; null se non trova il campo. */
export function setPackageVersion(json: string, version: string): string | null {
  const next = json.replace(/("version"\s*:\s*")[^"]*(")/, `$1${version.replace(/^v/, '')}$2`)
  return next === json && !json.includes(`"${version.replace(/^v/, '')}"`) ? null : next
}

/** Ripulisce l'input del passo di rilascio ricevuto dal renderer. */
export function parseStepInput(raw: unknown): ReleaseStepInput {
  const i = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const step = i.step
  if (step !== 'changelog' && step !== 'tag' && step !== 'push') throw new Error('Passo non valido.')
  const version = typeof i.version === 'string' ? i.version.trim() : ''
  const problem = validateTagName(version)
  if (problem) throw new Error(problem)
  return {
    step,
    version,
    message: typeof i.message === 'string' ? i.message.slice(0, 20_000) : '',
    changelogEntry: typeof i.changelogEntry === 'string' ? i.changelogEntry.slice(0, 100_000) : '',
    updatePackageJson: i.updatePackageJson === true,
  }
}
