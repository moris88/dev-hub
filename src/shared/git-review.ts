/** Revisione del codice con l'AI: tipi, preparazione a gruppi di file, prompt, lettura del risultato ed export. Codice puro. */
import {
  type AiDiffSummary,
  CHARS_PER_TOKEN,
  cut,
  type ExcludedFile,
  estimateTokens,
  excludeReason,
  scanSecrets,
  splitDiff,
  withoutAllowed,
} from './git-diff'

export const REVIEW_CATEGORIES = [
  { id: 'accessibility', label: 'Accessibilità' },
  { id: 'security', label: 'Sicurezza' },
  { id: 'bug', label: 'Bug' },
  { id: 'refactor', label: 'Refactoring' },
  { id: 'duplication', label: 'Duplicazione del codice' },
  { id: 'performance', label: 'Prestazioni' },
  { id: 'improvement', label: 'Miglioramenti' },
  { id: 'test', label: 'Test' },
] as const
export type ReviewCategory = (typeof REVIEW_CATEGORIES)[number]['id']

export const REVIEW_SEVERITIES = [
  { id: 'high', label: 'Alta' },
  { id: 'medium', label: 'Media' },
  { id: 'low', label: 'Bassa' },
] as const
export type ReviewSeverity = (typeof REVIEW_SEVERITIES)[number]['id']

export const categoryLabel = (id: ReviewCategory) => REVIEW_CATEGORIES.find((c) => c.id === id)?.label ?? id
export const severityLabel = (id: ReviewSeverity) => REVIEW_SEVERITIES.find((s) => s.id === id)?.label ?? id

/** Cosa rivedere. */
export type ReviewScope =
  | { kind: 'staged' }
  | { kind: 'all' }
  | { kind: 'commit'; hash: string }
  | { kind: 'branch'; base: string }

export interface ReviewOptions {
  /** Percorsi da non inviare, scelti dall'utente (ad esempio dopo un possibile segreto). */
  excludePaths: string[]
  /** Invia anche il contenuto intero dei file modificati, entro un budget. */
  includeFiles: boolean
}

export interface ReviewFinding {
  category: ReviewCategory
  severity: ReviewSeverity
  file: string
  line: number | null
  title: string
  explanation: string
  suggestion: string
}

export interface ReviewVerdict {
  summary: string
  /** Giudizio sintetico in una frase. */
  verdict: string
}

export interface ReviewResult extends ReviewVerdict {
  findings: ReviewFinding[]
  /** Modello e quanti gruppi di file sono stati esaminati. */
  groups: number
  /** File che non sono rientrati nel limite di gruppi e non sono stati esaminati. */
  notReviewed: string[]
  /** Diff dei file esaminati (per mostrarlo alla riga segnalata). */
  patches: Record<string, string>
}

/** Cosa verrebbe inviato, mostrato prima di inviare qualunque cosa. */
export interface ReviewPreview extends AiDiffSummary {
  scopeLabel: string
  /** Quante chiamate all'AI servono (un gruppo di file ciascuna). */
  groups: number
  notReviewed: string[]
  /** Vero se si invia anche il contenuto intero di qualche file. */
  withFiles: boolean
}

export const REVIEW_CONTEXT_LINES = 10
export const CHUNK_TOKENS = 14_000
export const MAX_GROUPS = 6
const MIN_FILE_CHARS = 400

export interface ReviewChunk {
  /** Percorsi del gruppo. */
  paths: string[]
  /** Diff dei file del gruppo. */
  text: string
}

export interface PreparedReview extends AiDiffSummary {
  chunks: ReviewChunk[]
  notReviewed: string[]
  patches: Record<string, string>
  /** Per ogni file incluso, i suoi dati nel diff (per il contenuto intero). */
  files: Map<string, { additions: number; deletions: number; binary: boolean }>
}

/**
 * Esclusioni, scan dei segreti e divisione in gruppi di file entro il budget di token di ciascuna chiamata.
 * Un file più grande del budget viene troncato; oltre `maxGroups` i file restano non esaminati.
 */
export function prepareReview(
  patch: string,
  options: {
    aiExclude?: string[]
    secretAllow?: string[]
    excludePaths?: string[]
    chunkTokens?: number
    maxGroups?: number
  } = {},
): PreparedReview {
  const budget = Math.floor((options.chunkTokens ?? CHUNK_TOKENS) * CHARS_PER_TOKEN)
  const maxGroups = options.maxGroups ?? MAX_GROUPS
  const excluded: ExcludedFile[] = []
  const usable = [] as ReturnType<typeof splitDiff>
  for (const f of splitDiff(patch)) {
    const reason = excludeReason(f.path, options.aiExclude ?? [], options.excludePaths)
    if (reason) excluded.push({ path: f.path, reason })
    else usable.push(f)
  }
  const secrets = withoutAllowed(usable.flatMap(scanSecrets), options.secretAllow)
  const chunks: ReviewChunk[] = []
  const notReviewed: string[] = []
  const patches: Record<string, string> = {}
  const sent: { path: string; additions: number; deletions: number; truncated: boolean }[] = []
  let current: { paths: string[]; texts: string[]; size: number } | null = null
  const flush = () => {
    if (current?.paths.length) chunks.push({ paths: current.paths, text: current.texts.join('\n') })
    current = null
  }
  for (const f of usable) {
    let text = f.patch
    let truncated = false
    if (f.binary) {
      text = `diff --git ${f.path}\n[file binario]\n`
      truncated = true
    } else if (text.length > budget) {
      text = cut(text, Math.max(budget, MIN_FILE_CHARS))
      truncated = true
    }
    if (!current || (current.size + text.length > budget && current.paths.length > 0)) {
      flush()
      if (chunks.length >= maxGroups) {
        notReviewed.push(f.path)
        continue
      }
      current = { paths: [], texts: [], size: 0 }
    }
    current.paths.push(f.path)
    current.texts.push(text)
    current.size += text.length
    patches[f.path] = text
    sent.push({ path: f.path, additions: f.additions, deletions: f.deletions, truncated })
  }
  flush()
  const reviewedSet = new Set(sent.map((s) => s.path))
  const tokens = chunks.reduce((n, c) => n + estimateTokens(c.text), 0)
  return {
    included: sent,
    excluded,
    secrets: secrets.filter((s) => reviewedSet.has(s.path)),
    tokens,
    chunks,
    notReviewed,
    patches,
    files: new Map(
      usable.map((f) => [f.path, { additions: f.additions, deletions: f.deletions, binary: f.binary }]),
    ),
  }
}

export const REVIEW_SYSTEM =
  'Sei un revisore di codice esperto, preciso e prudente. Segnali solo problemi reali che emergono dal diff, ' +
  'con il file e la riga (numero di riga nel file nuovo) quando li conosci; non inventare file o righe, ' +
  'non ripetere lo stesso problema più volte e non fare rilievi di puro gusto. Se non trovi nulla di rilevante ' +
  'lascia vuoto l’elenco: un elenco vuoto è una risposta valida. Usa lo strumento fornito.'

export interface ReviewPromptInput {
  scopeLabel: string
  language: 'it' | 'en'
  paths: string[]
  diff: string
  /** Contenuto intero di alcuni file (già filtrato e limitato), se richiesto. */
  fileContents?: { path: string; content: string }[]
  /** Posizione del gruppo, se la revisione è divisa. */
  part?: { index: number; total: number }
}

export function buildReviewPrompt(i: ReviewPromptInput): string {
  const lang = i.language === 'it' ? 'italiano' : 'inglese'
  const lines: string[] = [
    `Rivedi queste modifiche (${i.scopeLabel}).`,
    i.part && i.part.total > 1
      ? `Questo è il gruppo ${i.part.index} di ${i.part.total}: rivedi solo i file elencati.`
      : '',
    '',
    `Scrivi in ${lang}. Ogni segnalazione ha categoria, gravità, file, riga, titolo, spiegazione e suggerimento (con un breve esempio di codice quando aiuta).`,
    'Aree da controllare, con attenzione al frontend:',
    '- accessibilità (WCAG 2.2): ARIA, etichette, ruoli, tastiera e focus, contrasto, testo alternativo, semantica HTML;',
    '- sicurezza (OWASP): injection e XSS, segreti nel codice, input non validato, dipendenze nuove o sospette;',
    '- duplicazione del codice: blocchi copiati o quasi identici (nel diff o rispetto al codice mostrato) che conviene estrarre in una funzione, un componente o un hook condiviso; indica dove si ripete e come unificare;',
    '- bug e casi limite, prestazioni, test mancanti, refactoring e miglioramenti ragionevoli.',
    'Gravità alta solo per ciò che rompe, espone dati o blocca l’uso; il resto media o bassa.',
    '',
    'File del gruppo:',
    ...i.paths.map((p) => `- ${p}`),
  ]
  if (i.fileContents?.length) {
    lines.push('', 'Contenuto intero di alcuni file (per il contesto, le righe sono quelle del file nuovo):')
    for (const f of i.fileContents) lines.push('', `### ${f.path}`, '```', f.content.trimEnd(), '```')
  }
  lines.push('', 'Diff:', '```diff', i.diff.trimEnd(), '```')
  return lines.filter((l, idx) => l !== '' || lines[idx - 1] !== '').join('\n')
}

export const SUMMARY_SYSTEM =
  'Riassumi in modo fedele i risultati parziali di una revisione di codice, senza aggiungere problemi nuovi. Usa lo strumento fornito.'

export function buildSummaryPrompt(parts: ReviewVerdict[], total: number, language: 'it' | 'en'): string {
  return [
    `Unisci i ${parts.length} riepiloghi parziali (su ${total} segnalazioni) in un solo riepilogo di 2-4 frasi e un giudizio di una frase, in ${language === 'it' ? 'italiano' : 'inglese'}.`,
    '',
    ...parts.map((p, i) => `Parte ${i + 1}:\nRiepilogo: ${p.summary}\nGiudizio: ${p.verdict}`),
  ].join('\n')
}

const text = (v: unknown, max = 4000): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const CATEGORY_IDS = new Set<string>(REVIEW_CATEGORIES.map((c) => c.id))
const SEVERITY_IDS = new Set<string>(REVIEW_SEVERITIES.map((s) => s.id))
const SEVERITY_ORDER: Record<ReviewSeverity, number> = { high: 0, medium: 1, low: 2 }

/** Legge la risposta dell'AI: scarta le voci incomplete, i file che non fanno parte del diff e i doppioni. */
export function parseReview(
  raw: unknown,
  knownPaths: Iterable<string>,
): ReviewVerdict & { findings: ReviewFinding[] } {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const known = new Set(knownPaths)
  const findings: ReviewFinding[] = []
  const seen = new Set<string>()
  for (const item of Array.isArray(o.findings) ? o.findings.slice(0, 100) : []) {
    const f = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    const category = text(f.category, 40)
    const severity = text(f.severity, 20)
    const title = text(f.title, 200)
    const explanation = text(f.explanation)
    if (!CATEGORY_IDS.has(category) || !SEVERITY_IDS.has(severity) || !title || !explanation) continue
    const file = text(f.file, 500)
    const line = typeof f.line === 'number' && Number.isInteger(f.line) && f.line > 0 ? f.line : null
    const key = `${category}|${file}|${line}|${title.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    findings.push({
      category: category as ReviewCategory,
      severity: severity as ReviewSeverity,
      // un file che non è nel diff non può essere aperto: la segnalazione resta, senza file
      file: known.has(file) ? file : '',
      line: known.has(file) ? line : null,
      title,
      explanation,
      suggestion: text(f.suggestion),
    })
  }
  return { summary: text(o.summary), verdict: text(o.verdict, 400), findings: sortFindings(findings) }
}

/** Dalla più grave, poi per file e riga. */
export function sortFindings(list: ReviewFinding[]): ReviewFinding[] {
  return [...list].sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.file.localeCompare(b.file) ||
      (a.line ?? 0) - (b.line ?? 0),
  )
}

export function filterFindings(
  list: ReviewFinding[],
  filter: { category?: ReviewCategory | ''; severity?: ReviewSeverity | '' },
): ReviewFinding[] {
  return list.filter(
    (f) =>
      (!filter.category || f.category === filter.category) &&
      (!filter.severity || f.severity === filter.severity),
  )
}

export function countBy<K extends string>(
  list: { [key: string]: unknown }[],
  key: string,
): Record<K, number> {
  const out = {} as Record<K, number>
  for (const f of list) {
    const k = f[key] as K
    out[k] = (out[k] ?? 0) + 1
  }
  return out
}

/** Etichetta leggibile dell'ambito. */
export function scopeLabel(scope: ReviewScope): string {
  switch (scope.kind) {
    case 'staged':
      return 'modifiche in stage'
    case 'all':
      return 'tutte le modifiche non ancora committate'
    case 'commit':
      return `commit ${scope.hash.slice(0, 8)}`
    case 'branch':
      return `ramo rispetto a ${scope.base}`
  }
}

export const REVIEW_DISCLAIMER =
  'Revisione automatica: ogni segnalazione è un suggerimento, non un verdetto. L’AI può sbagliare o non vedere il contesto: verifica prima di agire.'

/** Report in Markdown per salvarlo come documento. */
export function reviewToMarkdown(
  result: ReviewResult,
  meta: { repo: string; scope: string; date: string },
): string {
  const out: string[] = [
    `# Revisione AI — ${meta.repo}`,
    '',
    `_${meta.scope}, ${meta.date}. ${REVIEW_DISCLAIMER}_`,
    '',
    '## Riepilogo',
    '',
    result.summary || '—',
  ]
  if (result.verdict) out.push('', `**Giudizio:** ${result.verdict}`)
  if (result.notReviewed.length)
    out.push('', `**Non esaminati (troppi file):** ${result.notReviewed.map((p) => `\`${p}\``).join(', ')}`)
  out.push('', `## Segnalazioni (${result.findings.length})`)
  if (!result.findings.length) out.push('', 'Nessuna segnalazione.')
  for (const f of result.findings) {
    const where = f.file ? ` — \`${f.file}${f.line ? `:${f.line}` : ''}\`` : ''
    out.push(
      '',
      `### ${f.title}`,
      '',
      `${categoryLabel(f.category)} · gravità ${severityLabel(f.severity).toLowerCase()}${where}`,
      '',
      f.explanation,
    )
    if (f.suggestion) out.push('', '**Suggerimento**', '', f.suggestion)
  }
  return `${out.join('\n')}\n`
}
