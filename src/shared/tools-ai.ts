// Strumenti → AWS e Regex: guida ai valori e generazione con l'AI (prompt, schemi dei tool, parser).
import { parseAwsSchedule } from './devtools'

export const TOOLS_AI_PROMPT_MAX = 500
export type ToolsAiKind = 'aws' | 'regex'

export interface ToolsAiResult {
  /** Espressione AWS (`cron(...)`, `rate(...)`, `at(...)`) o pattern della regex. */
  value: string
  /** Solo per la regex. */
  flags: string
  explanation: string
}

/** Cosa si può scrivere in ogni campo di `cron()` di AWS (stesso ordine di `AWS_CRON_FIELDS`). */
export const AWS_FIELD_HELP = [
  '0-59 · , - * /',
  '0-23 (UTC) · , - * /',
  '1-31 · , - * ? / L W',
  '1-12 o JAN-DEC · , - * /',
  '1-7 (1 = domenica) o SUN-SAT · , - * ? L #',
  '1970-2199 · , - * /',
]

export const AWS_GUIDE: [string, string][] = [
  ['*', 'qualsiasi valore (ogni minuto, ogni ora…)'],
  [
    '?',
    'nessun valore specifico: va in «Giorno del mese» o in «Giorno della settimana», mai in entrambi i campi con un valore',
  ],
  [',', 'elenco di valori: 1,15 = il 1 e il 15'],
  ['-', 'intervallo: MON-FRI = da lunedì a venerdì'],
  ['/', 'ripetizione: 0/15 nei minuti = ogni 15 minuti partendo da 0'],
  ['L', 'ultimo: L nel giorno del mese = ultimo giorno; 6L nella settimana = ultimo venerdì'],
  ['W', 'giorno feriale più vicino: 15W = il feriale più vicino al 15'],
  ['#', 'n-esimo giorno della settimana nel mese: 2#1 = primo lunedì'],
  ['rate(5 minutes)', 'ogni N minutes/hours/days (singolare con 1: rate(1 hour))'],
  ['at(2026-12-31T23:00:00)', 'una sola volta, in quella data e ora'],
]

export const REGEX_GUIDE: [string, string][] = [
  ['.', 'qualsiasi carattere (tranne l’a capo, se manca il flag s)'],
  ['\\d  \\w  \\s', 'cifra · lettera, cifra o _ · spazio; in maiuscolo il contrario (\\D, \\W, \\S)'],
  ['[abc]  [^abc]  [a-z]', 'uno dei caratteri · nessuno di quelli · un intervallo'],
  ['*  +  ?', '0 o più · 1 o più · 0 o 1 volte'],
  ['{3}  {2,5}  {2,}', 'esattamente 3 · da 2 a 5 · almeno 2 volte'],
  ['^  $', 'inizio e fine del testo (della riga con il flag m)'],
  ['\\b', 'confine di parola'],
  ['(abc)  (?:abc)  (?<nome>abc)', 'gruppo catturato ($1) · gruppo non catturato · gruppo con nome'],
  ['a|b', 'a oppure b'],
  ['\\.  \\(  \\\\', 'un carattere speciale da cercare alla lettera va preceduto da \\'],
]

export const REGEX_FLAGS: [string, string][] = [
  ['g', 'tutte le corrispondenze, non solo la prima'],
  ['i', 'ignora maiuscole e minuscole'],
  ['m', '^ e $ valgono per ogni riga'],
  ['s', 'il punto trova anche l’a capo'],
  ['u', 'Unicode completo (emoji, \\p{…})'],
  ['y', 'cerca solo dalla posizione corrente'],
  ['d', 'restituisce anche le posizioni dei gruppi'],
]

export const TOOLS_AI_SYSTEM: Record<ToolsAiKind, string> = {
  aws: `Converti la richiesta dell'utente (in italiano) in una schedulazione di Amazon EventBridge/CloudWatch.
Usa cron(minuti ore giorno-mese mese giorno-settimana anno) con 6 campi, oppure rate(...) o at(...).
Gli orari AWS sono in UTC: se l'utente indica un orario italiano, convertilo e dillo nella spiegazione.
In cron uno tra giorno del mese e giorno della settimana deve essere "?". Spiegazione breve in italiano.`,
  regex: `Scrivi un'espressione regolare JavaScript per la richiesta dell'utente (in italiano).
Restituisci il pattern senza le barre /, i flag separati (solo d g i m s u v y) e una spiegazione breve in italiano
delle parti principali. Preferisci pattern semplici e leggibili.`,
}

export const TOOLS_AI_TOOL = {
  aws: {
    name: 'submit_aws_schedule',
    description: 'Restituisce la schedulazione AWS.',
    input_schema: {
      type: 'object' as const,
      properties: {
        expression: {
          type: 'string',
          description: 'es. cron(0 8 ? * MON-FRI *)',
        },
        explanation: { type: 'string' },
      },
      required: ['expression', 'explanation'],
    },
  },
  regex: {
    name: 'submit_regex',
    description: "Restituisce l'espressione regolare.",
    input_schema: {
      type: 'object' as const,
      properties: {
        pattern: { type: 'string' },
        flags: { type: 'string' },
        explanation: { type: 'string' },
      },
      required: ['pattern', 'flags', 'explanation'],
    },
  },
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Valida la risposta dell'AI: un'espressione che non si interpreta è un errore, non un risultato. */
export function parseToolsAi(kind: ToolsAiKind, raw: unknown): ToolsAiResult {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const explanation = text(obj.explanation, 2000)
  if (kind === 'aws') {
    const value = text(obj.expression, 200)
    const parsed = parseAwsSchedule(value)
    if (!parsed.ok) throw new Error(`L'AI ha proposto un'espressione non valida (${value}): riprova.`)
    return { value, flags: '', explanation }
  }
  const value = text(obj.pattern, 1000)
  const flags = [...new Set(text(obj.flags, 10).replace(/[^dgimsuvy]/g, ''))].join('')
  try {
    new RegExp(value, flags)
  } catch {
    throw new Error("L'AI ha proposto una regex non valida: riprova.")
  }
  if (!value) throw new Error("L'AI non ha proposto nessuna regex: riprova.")
  return { value, flags, explanation }
}
