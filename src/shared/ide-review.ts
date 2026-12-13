/** Revisione del codice nell'IDE: solo lettura, nulla viene scritto nel file. */

export const REVIEW_CATEGORIES = {
  scrittura: 'Scrittura del codice',
  ottimizzazione: 'Ottimizzazione',
  bug: 'Possibili problemi e bug',
  sicurezza: 'Vulnerabilità di sicurezza',
} as const
export type ReviewCategory = keyof typeof REVIEW_CATEGORIES

export const REVIEW_SEVERITIES = ['alta', 'media', 'bassa'] as const
export type ReviewSeverity = (typeof REVIEW_SEVERITIES)[number]

export interface ReviewFinding {
  category: ReviewCategory
  severity: ReviewSeverity
  /** Riga del problema, da 1; assente se riguarda tutto il file. */
  line?: number
  title: string
  description: string
  suggestion: string
}

export interface IdeReview {
  summary: string
  findings: ReviewFinding[]
}

/** Richiesta inviata con la revisione: il testo passa per la validazione comune delle richieste AI. */
export const REVIEW_REQUEST =
  'Fai la revisione del codice: scrittura, ottimizzazione, possibili problemi e bug, vulnerabilità di sicurezza.'

export const IDE_REVIEW_MAX_FINDINGS = 60

export const IDE_REVIEW_SYSTEM = [
  'Sei un revisore di codice senior. Ricevi un solo file.',
  'Controlla quattro aspetti: scrittura del codice (leggibilità, struttura, nomi, duplicazioni), ottimizzazione (complessità, lavoro inutile, risorse), possibili problemi e bug (casi limite, errori non gestiti, condizioni sbagliate), vulnerabilità di sicurezza (injection, segreti in chiaro, dati non validati, permessi).',
  'Segnala solo problemi reali presenti nel file: non inventare, non ripetere lo stesso punto, non proporre modifiche di stile senza effetto.',
  'Per ogni problema indica la categoria, la riga (numero da 1), la gravità (alta, media, bassa), un titolo breve, la spiegazione e un suggerimento concreto.',
  'Testi in italiano. Se il file non ha problemi, restituisci una lista vuota e spiega in una frase nel riepilogo.',
].join('\n')

/** Schema del risultato: uguale per il tool dell'API e per il `--json-schema` di Claude Code. */
export const IDE_REVIEW_SCHEMA = {
  type: 'object' as const,
  properties: {
    summary: {
      type: 'string',
      description: 'Riepilogo in italiano in poche righe.',
    },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: Object.keys(REVIEW_CATEGORIES) },
          severity: { type: 'string', enum: [...REVIEW_SEVERITIES] },
          line: {
            type: 'integer',
            minimum: 1,
            description: 'Riga del problema, da 1.',
          },
          title: { type: 'string' },
          description: { type: 'string' },
          suggestion: { type: 'string' },
        },
        required: ['category', 'severity', 'title', 'description', 'suggestion'],
      },
    },
  },
  required: ['summary', 'findings'],
}

const isCategory = (v: unknown): v is ReviewCategory =>
  typeof v === 'string' && Object.keys(REVIEW_CATEGORIES).includes(v)
const isSeverity = (v: unknown): v is ReviewSeverity =>
  typeof v === 'string' && (REVIEW_SEVERITIES as readonly string[]).includes(v)
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

/** Risposta dell'AI: scarta le voci incomplete o con categoria/gravità non valide. */
export function parseIdeReview(raw: unknown): IdeReview {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  if (!Array.isArray(o.findings)) throw new Error('L’AI non ha restituito la revisione.')
  const findings: ReviewFinding[] = []
  for (const item of o.findings) {
    if (!item || typeof item !== 'object') continue
    const f = item as Record<string, unknown>
    const title = text(f.title)
    if (!isCategory(f.category) || !isSeverity(f.severity) || !title) continue
    const line = typeof f.line === 'number' && Number.isInteger(f.line) && f.line >= 1 ? f.line : undefined
    findings.push({
      category: f.category,
      severity: f.severity,
      line,
      title,
      description: text(f.description),
      suggestion: text(f.suggestion),
    })
    if (findings.length >= IDE_REVIEW_MAX_FINDINGS) break
  }
  return { summary: text(o.summary), findings }
}
