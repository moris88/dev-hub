/** Stile dei commit della repo, prompt per l'AI e normalizzazione della risposta. Codice puro. */

import type { AiEngine } from './ai-engine'
import { COMMIT_TYPES, MAX_SUBJECT_LENGTH } from './git-commit'
import type { AiDiffSummary } from './git-diff'

export interface CommitStyle {
  sample: number
  /** Quota (0–1) di messaggi in formato Conventional Commits. */
  conventionalRatio: number
  /** Ambiti ricorrenti, dal più usato. */
  scopes: string[]
  /** Quota di messaggi con un corpo. */
  bodyRatio: number
  /** Lunghezza media della prima riga. */
  avgSubject: number
}

const CONVENTIONAL = /^(\w+)(?:\(([^)]+)\))?!?: .+/

/** Ricava lo stile dai messaggi recenti (interi, il più recente per primo). */
export function inferCommitStyle(messages: string[]): CommitStyle {
  const list = messages
    .map((m) => m.replace(/\r\n?/g, '\n').trim())
    .filter((m) => m && !/^(Merge|Revert) /.test(m))
  const counts = new Map<string, number>()
  let conventional = 0
  let withBody = 0
  let subjectChars = 0
  for (const m of list) {
    const [subject = '', ...rest] = m.split('\n')
    subjectChars += subject.length
    if (rest.some((l) => l.trim())) withBody++
    const match = CONVENTIONAL.exec(subject)
    if (match && (COMMIT_TYPES as readonly string[]).includes(match[1] as string)) {
      conventional++
      if (match[2]) counts.set(match[2], (counts.get(match[2]) ?? 0) + 1)
    }
  }
  const n = list.length || 1
  return {
    sample: list.length,
    conventionalRatio: conventional / n,
    scopes: [...counts.entries()]
      .filter(([, c]) => c >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([s]) => s),
    bodyRatio: withBody / n,
    avgSubject: Math.round(subjectChars / n),
  }
}

export interface CommitPromptInput {
  language: 'it' | 'en'
  conventional: boolean
  style: CommitStyle
  /** Estratti di CONTRIBUTING/CLAUDE/commitlint e note dell'utente per questa repo. */
  rules: string[]
  files: { path: string; additions: number; deletions: number; truncated: boolean }[]
  omitted: string[]
  diff: string
  /** Problemi della prima risposta, per la seconda. */
  problems?: string[]
}

export const COMMIT_SYSTEM =
  'Sei un esperto di Git. Scrivi messaggi di commit chiari, precisi e fedeli al diff: descrivi il perché e il cosa, ' +
  'non inventare modifiche che nel diff non ci sono, non citare file che non compaiono. Usa lo strumento fornito.'

export function buildCommitPrompt(i: CommitPromptInput): string {
  const lang = i.language === 'it' ? 'italiano' : 'inglese'
  const lines: string[] = [
    'Scrivi il messaggio di commit per le modifiche in stage qui sotto.',
    '',
    'Regole:',
    `- Lingua del messaggio: ${lang}.`,
    i.conventional
      ? `- Formato Conventional Commits: «tipo(ambito): descrizione», tipo tra ${COMMIT_TYPES.join(', ')}; ambito facoltativo.`
      : '- Prima riga breve e descrittiva.',
    `- Prima riga al massimo ${MAX_SUBJECT_LENGTH} caratteri, all'imperativo o al passato prossimo coerente con la cronologia, senza punto finale.`,
    '- Corpo solo se serve a spiegare il perché (righe corte, dopo una riga vuota); niente elenchi dei file.',
    '- Non aggiungere righe «Co-Authored-By» né firme.',
    '- Se le modifiche mescolano più argomenti indipendenti, compila anche «split» con i commit atomici suggeriti (ogni gruppo con i suoi file e il messaggio), altrimenti lascialo vuoto.',
  ]
  if (i.style.sample >= 5) {
    const scopes = i.style.scopes.length ? ` Ambiti ricorrenti: ${i.style.scopes.join(', ')}.` : ''
    lines.push(
      `- Stile della repo (ultimi ${i.style.sample} commit): ${Math.round(i.style.conventionalRatio * 100)}% in Conventional Commits, ` +
        `prima riga media di ${i.style.avgSubject} caratteri, corpo nel ${Math.round(i.style.bodyRatio * 100)}% dei casi.${scopes}`,
    )
  }
  for (const r of i.rules) lines.push('', r)
  if (i.problems?.length)
    lines.push(
      '',
      'La risposta precedente non era valida, correggi questi problemi:',
      ...i.problems.map((p) => `- ${p}`),
    )
  lines.push('', 'File inclusi:')
  for (const f of i.files)
    lines.push(`- ${f.path} (+${f.additions} −${f.deletions})${f.truncated ? ' [diff parziale]' : ''}`)
  if (i.omitted.length)
    lines.push('', `File non inviati (non rilevanti o riservati): ${i.omitted.join(', ')}`)
  lines.push('', 'Diff:', '```diff', i.diff.trimEnd(), '```')
  return lines.join('\n')
}

export interface CommitSplit {
  files: string[]
  message: string
  reason: string
}

/** Cosa verrebbe inviato all'AI per il messaggio di commit, da mostrare prima dell'invio. */
/** Risposta massima chiesta all'AI per un messaggio di commit (token). */
export const COMMIT_MAX_TOKENS = 3_000

export interface CommitAiPreview extends AiDiffSummary {
  /** File della repo da cui sono state lette le regole sui commit. */
  rulesFrom: string[]
  /** Token stimati in ingresso: istruzioni, stile, regole e diff. */
  promptTokens: number
  /** Massimo di token della risposta. */
  outputTokens: number
  /** Motore che riceverà la richiesta. */
  engine: AiEngine
  /** Finestra di contesto del motore locale; null per API e Claude Code. */
  contextTokens: number | null
}

export interface CommitSuggestion {
  message: string
  notes: string
  split: CommitSplit[]
  /** Problemi residui rispetto alle Conventional Commits (dopo la rigenerazione), se ce ne sono. */
  warnings: string[]
  /** Dati sull'invio: cosa è stato inviato. */
  sent: { files: number; tokens: number }
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

/** Toglie le righe di co-autore/firma che l'AI potrebbe aver aggiunto. */
export function stripSignatures(message: string): string {
  return message
    .split('\n')
    .filter((l) => !/^\s*(Co-Authored-By|Signed-off-by|Generated with|🤖)/i.test(l))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Compone il messaggio dalla risposta strutturata dell'AI. */
export function composeMessage(raw: unknown, conventional: boolean): string {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const subject = str(r.subject).replace(/\.$/, '')
  const type = str(r.type).toLowerCase()
  const scope = str(r.scope)
  const useType = conventional && (COMMIT_TYPES as readonly string[]).includes(type)
  const head = useType
    ? `${type}${scope ? `(${scope})` : ''}${r.breaking === true ? '!' : ''}: ${subject}`
    : subject
  const body = str(r.body)
  return stripSignatures(body ? `${head}\n\n${body}` : head)
}

export function parseSplit(raw: unknown, conventional: boolean): CommitSplit[] {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { split?: unknown }).split)) return []
  const out: CommitSplit[] = []
  for (const g of (raw as { split: unknown[] }).split.slice(0, 8)) {
    const o = (g && typeof g === 'object' ? g : {}) as Record<string, unknown>
    const files = Array.isArray(o.files) ? o.files.map(str).filter(Boolean) : []
    const message = composeMessage(
      { ...o, subject: str(o.subject) || str(o.message), body: o.body },
      conventional,
    )
    if (files.length && message) out.push({ files, message, reason: str(o.reason) })
  }
  return out.length >= 2 ? out : []
}
