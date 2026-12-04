/** Rebase interattivo: piano (azioni per commit), validazione, todo di git, anteprima e prompt per l'AI. Codice puro. */

import { type CommitStyle, stripSignatures } from './git-commit-prompt'
import type { SecretFinding } from './git-diff'

export const REBASE_ACTIONS = [
  { id: 'pick', label: 'Mantieni' },
  { id: 'reword', label: 'Riscrivi il messaggio' },
  { id: 'squash', label: 'Unisci al precedente (unisce i messaggi)' },
  { id: 'fixup', label: 'Unisci al precedente (scarta il messaggio)' },
  { id: 'drop', label: 'Elimina' },
] as const
export type RebaseAction = (typeof REBASE_ACTIONS)[number]['id']

const ACTION_IDS = new Set<string>(REBASE_ACTIONS.map((a) => a.id))
export const isRebaseAction = (v: unknown): v is RebaseAction => typeof v === 'string' && ACTION_IDS.has(v)

/** Cosa riscrivere. */
export type RebaseRange =
  | { kind: 'unpublished' }
  | { kind: 'count'; count: number }
  | { kind: 'base'; base: string }

export interface RebaseCommit {
  hash: string
  shortHash: string
  subject: string
  body: string
  /** Il commit è già sul remoto: riscriverlo obbliga a un push forzato. */
  published: boolean
}

/** Un commit del piano. `message` è il messaggio completo del commit risultante (vuoto = invariato). */
export interface PlanItem {
  hash: string
  action: RebaseAction
  message: string
}

/** Elenco dei commit da riscrivere, dal più vecchio al più nuovo (l'ordine del todo di git). */
export interface RebaseList {
  /** Ramo corrente. */
  branch: string
  /** Commit sotto cui si riparte (la base del rebase). */
  onto: string
  commits: RebaseCommit[]
  publishedCount: number
  /** Il ramo è main/master/predefinito. */
  protectedBranch: boolean
  /** Ci sono modifiche non committate (si può accantonarle e riapplicarle). */
  dirty: boolean
}

export const MAX_COMMITS = 50
export const MAX_MESSAGE = 20_000

export const defaultPlan = (commits: RebaseCommit[]): PlanItem[] =>
  commits.map((c) => ({ hash: c.hash, action: 'pick', message: '' }))

export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items
  const next = [...items]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved as T)
  return next
}

const firstLine = (text: string) => text.replace(/\r\n?/g, '\n').split('\n')[0]?.trim() ?? ''

interface Group {
  head: number
  members: number[]
  /** Indice dell'ultima riga del gruppo nel piano (dopo di essa si ricrea il messaggio). */
  last: number
}

/** Raggruppa: ogni commit mantenuto/riscritto con gli «unisci» che lo seguono (gli eliminati sono trasparenti). */
function groups(items: PlanItem[]): { groups: Group[]; orphan: number | null } {
  const out: Group[] = []
  let orphan: number | null = null
  items.forEach((it, i) => {
    if (it.action === 'drop') return
    if (it.action === 'squash' || it.action === 'fixup') {
      const g = out.at(-1)
      if (!g) orphan ??= i
      else {
        g.members.push(i)
        g.last = i
      }
      return
    }
    out.push({ head: i, members: [], last: i })
  })
  return { groups: out, orphan }
}

/** Problemi del piano rispetto ai commit; vuoto se è eseguibile. */
export function validatePlan(items: PlanItem[], commits: RebaseCommit[]): string[] {
  const problems: string[] = []
  if (commits.length === 0) return ['Non ci sono commit da riscrivere.']
  if (items.length !== commits.length || items.some((it) => !commits.some((c) => c.hash === it.hash)))
    problems.push('Il piano non corrisponde ai commit attuali: ricarica l’elenco.')
  if (new Set(items.map((i) => i.hash)).size !== items.length)
    problems.push('Un commit compare due volte nel piano.')
  if (items.some((i) => !isRebaseAction(i.action))) problems.push('Azione non valida nel piano.')
  if (problems.length) return problems
  const g = groups(items)
  if (g.groups.length === 0)
    problems.push('Eliminare tutti i commit non ha senso: tienine almeno uno (o annulla).')
  if (g.orphan !== null) {
    const c = commits.find((x) => x.hash === items[g.orphan as number]?.hash)
    problems.push(
      `«${c?.subject ?? 'il primo commit'}» non può essere unito al precedente: prima di lui non c’è nessun commit mantenuto.`,
    )
  }
  for (const it of items) {
    const c = commits.find((x) => x.hash === it.hash)
    if (it.action === 'reword' && !it.message.trim())
      problems.push(`Scrivi il nuovo messaggio per «${c?.subject}».`)
    if (it.message.length > MAX_MESSAGE) problems.push('Un messaggio è troppo lungo.')
  }
  return problems
}

export interface PlanPreviewItem {
  subject: string
  /** Hash brevi dei commit che confluiscono in questo. */
  from: string[]
  rewritten: boolean
}

/** I commit che risulteranno dal piano, per mostrarli prima di partire. */
export function previewPlan(items: PlanItem[], commits: RebaseCommit[]): PlanPreviewItem[] {
  const byHash = new Map(commits.map((c) => [c.hash, c]))
  return groups(items).groups.map((g) => {
    const head = items[g.head] as PlanItem
    const message = head.message.trim()
    return {
      subject: firstLine(message) || byHash.get(head.hash)?.subject || '',
      from: [g.head, ...g.members].map((i) => byHash.get((items[i] as PlanItem).hash)?.shortHash ?? ''),
      rewritten: message !== '' || g.members.length > 0,
    }
  })
}

/** Quanti commit spariscono o cambiano (per il riepilogo di conferma). */
export function planStats(items: PlanItem[]): {
  dropped: number
  merged: number
  reworded: number
} {
  return {
    dropped: items.filter((i) => i.action === 'drop').length,
    merged: items.filter((i) => i.action === 'squash' || i.action === 'fixup').length,
    reworded: items.filter(
      (i) => i.message.trim() !== '' && i.action !== 'squash' && i.action !== 'fixup' && i.action !== 'drop',
    ).length,
  }
}

/** Vero se l'ordine è diverso dall'originale (può causare conflitti). */
export const isReordered = (items: PlanItem[], commits: RebaseCommit[]): boolean =>
  items.some((it, i) => commits[i]?.hash !== it.hash)

/** Percorso con barre dritte e tra virgolette: funziona nella shell con cui git esegue `exec`, anche su Windows. */
export const shellPath = (p: string): string => `"${p.replace(/\\/g, '/').replace(/(["$`])/g, '\\$1')}"`

/**
 * Testo del todo per `git rebase -i`. `reword` e i messaggi nuovi non aprono un editor: dopo l'ultimo commit
 * del gruppo c'è un `exec git commit --amend -F <file>` col messaggio scritto da noi.
 */
export function buildTodo(
  items: PlanItem[],
  commits: RebaseCommit[],
  messageFile: (hash: string) => string,
): string {
  const byHash = new Map(commits.map((c) => [c.hash, c]))
  const closes = new Map<number, string>()
  for (const g of groups(items).groups) {
    const head = items[g.head] as PlanItem
    if (head.message.trim()) closes.set(g.last, head.hash)
  }
  const lines: string[] = []
  items.forEach((it, i) => {
    const verb = it.action === 'reword' ? 'pick' : it.action
    lines.push(`${verb} ${it.hash} ${firstLine(byHash.get(it.hash)?.subject ?? '')}`.trimEnd())
    const msgOf = closes.get(i)
    if (msgOf) lines.push(`exec git commit --amend --no-verify -F ${shellPath(messageFile(msgOf))}`)
  })
  return `${lines.join('\n')}\n`
}

// ───────── AI ─────────

export interface RebasePromptCommit {
  /** Prefisso dell'hash usato come identificatore nel prompt. */
  id: string
  subject: string
  body: string
  published: boolean
  files: { path: string; additions: number; deletions: number }[]
  diff: string
}

export const REBASE_ID_LENGTH = 10

export const REBASE_SYSTEM =
  'Sei un esperto di Git che ripulisce la cronologia prima di una pull request. Proponi solo modifiche che migliorano ' +
  'davvero la storia (unire correzioni ovvie, eliminare commit inutili, raggruppare per argomento, riscrivere messaggi vaghi) ' +
  'e lascia invariato ciò che è già buono: un piano con tutti i commit mantenuti è una risposta valida. ' +
  'Non inventare modifiche che non compaiono nel diff. Usa lo strumento fornito.'

export interface RebasePromptInput {
  language: 'it' | 'en'
  conventional: boolean
  style: CommitStyle
  rules: string[]
  commits: RebasePromptCommit[]
}

export function buildRebasePrompt(i: RebasePromptInput): string {
  const lang = i.language === 'it' ? 'italiano' : 'inglese'
  const lines: string[] = [
    `Proponi un piano di rebase interattivo per questi ${i.commits.length} commit (dal più vecchio al più nuovo).`,
    '',
    'Regole:',
    '- Restituisci ogni commit esattamente una volta, con il suo identificatore, nell’ordine finale desiderato.',
    '- Azioni: pick (invariato), reword (nuovo messaggio), squash (unisci al precedente e unisci i messaggi), fixup (unisci al precedente e scarta il messaggio), drop (elimina).',
    '- Un commit squash/fixup si unisce al commit mantenuto che lo precede nel piano: non metterlo per primo.',
    '- Riordina solo se serve davvero (ogni spostamento può creare conflitti); tieni vicini i commit che toccano gli stessi file.',
    `- Il campo message è il messaggio completo del commit risultante, in ${lang}${i.conventional ? ' e in Conventional Commits («tipo(ambito): descrizione»)' : ''}; compilalo solo per reword o quando un gruppo unito merita un nuovo messaggio, altrimenti lascialo vuoto.`,
    '- Non aggiungere righe «Co-Authored-By» né firme.',
    '- I commit marcati «già pubblicato» sono sul remoto: riscriverli obbliga a un push forzato, quindi toccali solo se il vantaggio è chiaro.',
  ]
  if (i.style.sample >= 5)
    lines.push(
      `- Stile della repo (ultimi ${i.style.sample} commit): ${Math.round(i.style.conventionalRatio * 100)}% in Conventional Commits, prima riga media di ${i.style.avgSubject} caratteri.`,
    )
  for (const r of i.rules) lines.push('', r)
  lines.push('', 'Commit:')
  for (const c of i.commits) {
    lines.push('', `### ${c.id} — ${c.subject}${c.published ? ' [già pubblicato]' : ''}`)
    const body = c.body.trim()
    if (body) lines.push(...body.split('\n').slice(0, 8))
    if (c.files.length)
      lines.push(`File: ${c.files.map((f) => `${f.path} (+${f.additions} −${f.deletions})`).join(', ')}`)
    if (c.diff.trim()) lines.push('```diff', c.diff.trimEnd(), '```')
  }
  return lines.join('\n')
}

export interface ParsedRebasePlan {
  items: PlanItem[]
  summary: string
  /** Cose corrette o ignorate nella risposta dell'AI. */
  warnings: string[]
}

const txt = (v: unknown, max = MAX_MESSAGE): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Legge il piano dell'AI e lo rende sempre eseguibile: hash sconosciuti scartati, mancanti rimessi, azioni incoerenti corrette. */
export function parseRebasePlan(raw: unknown, commits: RebaseCommit[]): ParsedRebasePlan {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const warnings: string[] = []
  const items: PlanItem[] = []
  const seen = new Set<string>()
  for (const entry of Array.isArray(o.plan) ? o.plan.slice(0, MAX_COMMITS * 2) : []) {
    const e = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>
    const id = txt(e.hash, 80)
    const commit =
      id.length >= 7 ? commits.find((c) => c.hash.startsWith(id) || id.startsWith(c.shortHash)) : undefined
    if (!commit) {
      warnings.push(`L’AI ha citato un commit sconosciuto («${id.slice(0, 12)}»): ignorato.`)
      continue
    }
    if (seen.has(commit.hash)) {
      warnings.push(`Il commit ${commit.shortHash} compariva due volte: tenuta la prima.`)
      continue
    }
    seen.add(commit.hash)
    const action = isRebaseAction(e.action) ? e.action : 'pick'
    const message = stripSignatures(txt(e.message))
    items.push({ hash: commit.hash, action, message: action === 'drop' || action === 'fixup' ? '' : message })
  }
  for (const c of commits)
    if (!seen.has(c.hash)) {
      warnings.push(`L’AI non ha indicato il commit ${c.shortHash}: rimesso com’era, in fondo.`)
      items.push({ hash: c.hash, action: 'pick', message: '' })
    }
  // messaggio uguale all'originale = nessuna riscrittura
  for (const it of items) {
    const c = commits.find((x) => x.hash === it.hash)
    if (c && it.message === `${c.subject}${c.body ? `\n\n${c.body}` : ''}`.trim()) it.message = ''
    if (it.action === 'reword' && !it.message) {
      it.action = 'pick'
      warnings.push(`Riscrittura senza testo per ${c?.shortHash}: lasciato com’era.`)
    }
  }
  const firstKept = items.findIndex((i) => i.action !== 'drop')
  const first = items[firstKept]
  if (first && (first.action === 'squash' || first.action === 'fixup')) {
    first.action = 'pick'
    warnings.push('Il primo commit mantenuto non può essere unito al precedente: lasciato com’era.')
  }
  // nessun commit mantenuto: si annulla il piano
  if (items.every((i) => i.action === 'drop')) {
    for (const it of items) it.action = 'pick'
    warnings.push('Il piano eliminava tutti i commit: ignorato.')
  }
  return { items, summary: txt(o.summary, 2000), warnings }
}

// ───────── Tipi scambiati con il main ─────────

export interface RebaseStartInput {
  range: RebaseRange
  plan: PlanItem[]
  /** Accantona le modifiche non committate e le riapplica alla fine. */
  autostash: boolean
  /** Conferma di riscrivere commit già pubblicati (poi serve un push forzato). */
  allowPublished: boolean
}

export interface RebaseOutcome {
  /** Il rebase è finito. */
  done: boolean
  /** File in conflitto, se si è fermato. */
  conflicts: string[]
  message: string
  /** Ref con lo stato precedente, per tornare indietro. */
  backupRef: string | null
}

export interface RebaseBackup {
  ref: string
  date: string
}

export interface RebaseState {
  inProgress: boolean
  step: number
  total: number
  conflicts: string[]
  backups: RebaseBackup[]
}

/** Cosa verrebbe inviato all'AI per proporre il piano. */
export interface RebaseAiPreview {
  included: { path: string; additions: number; deletions: number; truncated: boolean }[]
  excluded: { path: string; reason: string }[]
  secrets: SecretFinding[]
  tokens: number
  commits: number
}

const BAD_REF = /[\s~^:?*[\\]|\.\.|@\{/

/** Parsing dell'intervallo ricevuto dal renderer. */
export function parseRange(raw: unknown): RebaseRange {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  if (o.kind === 'unpublished') return { kind: 'unpublished' }
  if (o.kind === 'count') {
    const n = o.count
    if (typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= MAX_COMMITS)
      return { kind: 'count', count: n }
    throw new Error(`Scegli quanti commit riscrivere (da 1 a ${MAX_COMMITS}).`)
  }
  if (o.kind === 'base') {
    const base = typeof o.base === 'string' ? o.base.trim() : ''
    if (base && base.length < 250 && !base.startsWith('-') && !BAD_REF.test(base))
      return { kind: 'base', base }
    throw new Error('Scegli il ramo di base.')
  }
  throw new Error('Scegli quali commit riscrivere.')
}

const HASH40 = /^[0-9a-f]{40}$/

/** Controlla la forma del piano arrivato dal renderer. */
export function parsePlanItems(raw: unknown): PlanItem[] {
  if (!Array.isArray(raw) || raw.length > MAX_COMMITS) throw new Error('Piano non valido.')
  return raw.map((entry) => {
    const e = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>
    if (typeof e.hash !== 'string' || !HASH40.test(e.hash) || !isRebaseAction(e.action))
      throw new Error('Piano non valido.')
    return {
      hash: e.hash,
      action: e.action,
      message: typeof e.message === 'string' ? e.message.slice(0, MAX_MESSAGE) : '',
    }
  })
}

// ───────── Rebase su un altro ramo (come «Rebase current branch» di GitHub Desktop) ─────────

export interface RebaseOntoPreview {
  /** Ramo corrente, quello che verrà spostato. */
  branch: string
  /** Ramo (o riferimento) su cui riappoggiarlo. */
  base: string
  /** Commit del ramo che verranno riapplicati sopra la base, dal più vecchio. */
  commits: { hash: string; shortHash: string; subject: string }[]
  /** Quanti commit della base il ramo non ha ancora. */
  behind: number
  /** Il ramo è già costruito sopra la punta della base: niente da fare. */
  upToDate: boolean
  /** Commit già pubblicati sul remoto: dopo servirà un push forzato. */
  publishedCount: number
  protectedBranch: boolean
  dirty: boolean
  /** Ci sono commit di merge: si mantengono con `--rebase-merges`. */
  hasMerges: boolean
}

export interface RebaseOntoInput {
  base: string
  autostash: boolean
  allowPublished: boolean
}

/** Controlla il nome del ramo di base ricevuto dal renderer. */
export function parseOntoBase(raw: unknown): string {
  const base = typeof raw === 'string' ? raw.trim() : ''
  if (!base || base.length >= 250 || base.startsWith('-') || BAD_REF.test(base))
    throw new Error('Scegli il ramo su cui spostare il tuo.')
  return base
}
