/** Rami, stash e sincronizzazione: tipi e parser puri (nessun accesso a disco o processi). */
import type { HookResult, HookStage } from './git'

export type PullStrategy = 'ff-only' | 'rebase' | 'merge'

export const PULL_STRATEGIES: { id: PullStrategy; label: string; text: string }[] = [
  { id: 'ff-only', label: 'Solo avanzamento', text: 'Aggiorna solo se non servono merge (la più sicura).' },
  { id: 'rebase', label: 'Rebase', text: 'Rimette i tuoi commit sopra quelli nuovi del remoto.' },
  { id: 'merge', label: 'Merge', text: 'Crea un commit di merge se le storie sono divergenti.' },
]

export const normalizePullStrategy = (raw: unknown): PullStrategy =>
  raw === 'rebase' || raw === 'merge' ? raw : 'ff-only'

export interface BranchInfo {
  /** Nome breve: `main` oppure `origin/main` per i remoti. */
  name: string
  remote: boolean
  /** Nome del remoto (solo per i rami remoti). */
  remoteName: string
  current: boolean
  upstream: string
  ahead: number
  behind: number
  /** L'upstream non esiste più sul remoto. */
  gone: boolean
  shortHash: string
  subject: string
  date: string
  /** Già integrato nel ramo predefinito. */
  merged: boolean
}

/** Formato di `for-each-ref` per `parseBranches`. */
export const BRANCH_FORMAT = [
  '%(HEAD)',
  '%(refname)',
  '%(refname:short)',
  '%(upstream:short)',
  '%(upstream:track)',
  '%(objectname:short)',
  '%(contents:subject)',
  '%(committerdate:iso-strict)',
].join('%1f')
const RS = '\x1e'

function parseTrack(track: string): { ahead: number; behind: number; gone: boolean } {
  return {
    ahead: Number(/ahead (\d+)/.exec(track)?.[1] ?? 0),
    behind: Number(/behind (\d+)/.exec(track)?.[1] ?? 0),
    gone: /gone/.test(track),
  }
}

/** Legge l'output di `git for-each-ref --format=BRANCH_FORMAT%1e`. */
export function parseBranches(output: string, merged: ReadonlySet<string> = new Set()): BranchInfo[] {
  const list: BranchInfo[] = []
  for (const record of output.split(RS)) {
    const text = record.replace(/^\n+/, '')
    if (!text.trim()) continue
    const [head = '', ref = '', short = '', upstream = '', track = '', hash = '', subject = '', date = ''] =
      text.split('\x1f')
    if (!ref.startsWith('refs/heads/') && !ref.startsWith('refs/remotes/')) continue
    const remote = ref.startsWith('refs/remotes/')
    if (remote && (short.endsWith('/HEAD') || !short.includes('/'))) continue
    list.push({
      name: short,
      remote,
      remoteName: remote ? short.slice(0, short.indexOf('/')) : '',
      current: head.trim() === '*',
      upstream,
      ...parseTrack(track),
      shortHash: hash,
      subject,
      date,
      merged: merged.has(short),
    })
  }
  return list.sort(
    (a, b) =>
      Number(b.current) - Number(a.current) ||
      Number(a.remote) - Number(b.remote) ||
      a.name.localeCompare(b.name),
  )
}

/** Controlli sul nome di un ramo (le stesse regole di `git check-ref-format`); null se valido. */
export function validateBranchName(name: string): string | null {
  if (!name) return 'Indica il nome del ramo.'
  if (name.length > 200) return 'Il nome è troppo lungo.'
  if (name === '@') return 'Il nome «@» non è ammesso.'
  // biome-ignore lint/suspicious/noControlCharactersInRegex: i caratteri di controllo sono proprio ciò che si vieta
  if (/[\s\x00-\x1f\x7f~^:?*[\\<>|"]/.test(name))
    return 'Il nome contiene spazi o caratteri non ammessi (~ ^ : ? * [ \\).'
  if (name.startsWith('-') || name.startsWith('/') || name.endsWith('/'))
    return 'Il nome non può iniziare con «-» o «/» né finire con «/».'
  if (name.includes('..') || name.includes('//') || name.includes('@{'))
    return 'Il nome non può contenere «..», «//» o «@{».'
  if (name.endsWith('.')) return 'Il nome non può finire con un punto.'
  if (name.split('/').some((p) => p.startsWith('.') || p.endsWith('.lock')))
    return 'Nessuna parte del nome può iniziare con «.» o finire con «.lock».'
  return null
}

/** Rami su cui non si fanno push forzati né eliminazioni. */
export function isProtectedBranch(name: string, defaultBranch: string): boolean {
  const short = name.replace(/^[^/]+\//, '')
  return (
    name === 'main' ||
    name === 'master' ||
    short === 'main' ||
    short === 'master' ||
    (!!defaultBranch && (name === defaultBranch || short === defaultBranch))
  )
}

export interface StashEntry {
  index: number
  ref: string
  message: string
  /** Ramo su cui era stato creato. */
  branch: string
  date: string
}

export const STASH_FORMAT = '%gd%x1f%gs%x1f%cI%x1e'

/** Legge `git stash list --format=STASH_FORMAT`. */
export function parseStashList(output: string): StashEntry[] {
  const out: StashEntry[] = []
  for (const record of output.split(RS)) {
    const [ref = '', subject = '', date = ''] = record.replace(/^\n+/, '').split('\x1f')
    const index = /^stash@\{(\d+)\}$/.exec(ref.trim())?.[1]
    if (index === undefined) continue
    const m = /^(?:WIP on|On) ([^:]+): (.*)$/s.exec(subject)
    const wip = /^WIP on /.test(subject)
    const message = m ? (wip ? (m[2] ?? '').replace(/^[0-9a-f]{7,40} /, '') : (m[2] ?? '')) : subject
    out.push({ index: Number(index), ref: ref.trim(), message, branch: m?.[1] ?? '', date: date.trim() })
  }
  return out
}

/** Esito di fetch/pull/push. */
export type SyncOutcome =
  | { ok: true; message: string; hooks: HookResult[] }
  | {
      ok: false
      reason: 'untrusted' | 'hook' | 'git' | 'dirty' | 'no-upstream' | 'protected' | 'cancelled'
      message: string
      hooks: HookResult[]
      stage?: HookStage
    }

export interface PullInput {
  /** Accantona le modifiche, aggiorna e le riapplica. */
  autostash: boolean
  runId: string
}

export interface PushInput {
  /** `--force-with-lease`: rifiutato sui rami protetti. */
  forceWithLease: boolean
  skipHooks: boolean
  runId: string
}

export interface BranchCreateInput {
  name: string
  /** Ramo o commit di partenza; vuoto = ramo corrente. */
  from: string
  /** Passa subito al nuovo ramo. */
  switchTo: boolean
}

export type MergeMode = 'ff-only' | 'no-ff'

export const normalizeMergeMode = (v: unknown): MergeMode => (v === 'no-ff' ? 'no-ff' : 'ff-only')

export interface MergeInput {
  /** Ramo (locale o remoto) da integrare in quello corrente. */
  source: string
  mode: MergeMode
}

export interface MergePreview {
  /** Ramo corrente: quello che riceve il merge. */
  target: string
  source: string
  /** Commit di `source` non ancora in `target`. */
  count: number
  /** Primi commit da integrare (al massimo 10). */
  commits: { hash: string; subject: string }[]
  /** Si può solo far avanzare `target` (nessun commit di merge). */
  fastForward: boolean
  upToDate: boolean
  /** Motivo per cui ora non si può fare il merge (modifiche non committate, operazione in corso…). */
  blocked: string | null
}

export type MergeOutcome =
  | { ok: true; fastForward: boolean; message: string }
  | { ok: false; reason: 'dirty' | 'diverged' | 'conflicts' | 'up-to-date' | 'error'; message: string }

export interface SwitchInput {
  name: string
  /** Accantona le modifiche prima di cambiare. */
  stash: boolean
  /** Dopo il cambio riapplica lo stash creato (solo con `stash`). */
  reapply: boolean
}

export interface SwitchOutcome {
  branch: string
  /** Lo stash creato per il cambio è rimasto da parte (conflitto o scelta). */
  stashKept: boolean
  message: string
}

export interface StashPushInput {
  message: string
  includeUntracked: boolean
  /** Solo questi file; vuoto = tutto. */
  paths: string[]
}

export interface StashOutcome {
  message: string
  /** Applicando lo stash ci sono stati conflitti: lo stash resta salvo. */
  conflicts: boolean
}
