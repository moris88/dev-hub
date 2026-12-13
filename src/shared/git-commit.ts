/** Controlli sui messaggi di commit (Conventional Commits): codice puro e testato. */

export const COMMIT_TYPES = [
  'feat',
  'fix',
  'docs',
  'style',
  'refactor',
  'test',
  'chore',
  'perf',
  'ci',
  'revert',
  'build',
] as const

export const MAX_SUBJECT_LENGTH = 100

export interface MessageCheck {
  ok: boolean
  problems: string[]
}

export function splitMessage(message: string): { subject: string; body: string } {
  const text = message.replace(/\r\n?/g, '\n').trim()
  const [subject = '', ...rest] = text.split('\n')
  return { subject: subject.trim(), body: rest.join('\n').trim() }
}

/** Pulisce il messaggio come farebbe git: fine riga LF, niente spazi a fine riga, una riga finale. */
export function cleanMessage(message: string): string {
  return `${message
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/, ''))
    .join('\n')
    .trim()}\n`
}

const HEADER = new RegExp(`^(${COMMIT_TYPES.join('|')})(\\([^()\\s][^()]*\\))?(!)?: (\\S.*)$`)
/** Messaggi che git genera da solo e che non vanno rifiutati. */
const GENERATED = /^(Merge |Revert "|fixup! |squash! |amend! )/

export function validateConventional(message: string): MessageCheck {
  const text = message.replace(/\r\n?/g, '\n').trim()
  if (!text) return { ok: false, problems: ['Il messaggio è vuoto.'] }
  const lines = text.split('\n')
  const header = lines[0] ?? ''
  if (GENERATED.test(header)) return { ok: true, problems: [] }
  const problems: string[] = []
  const m = HEADER.exec(header)
  if (!m)
    problems.push(
      `La prima riga deve essere «tipo(ambito): descrizione», con tipo tra ${COMMIT_TYPES.join(', ')} (es. «feat(auth): aggiunto il login»).`,
    )
  else if (/\.\s*$/.test(m[4] ?? '')) problems.push('La descrizione non deve finire con un punto.')
  if (header.length > MAX_SUBJECT_LENGTH)
    problems.push(`La prima riga è lunga ${header.length} caratteri: il massimo è ${MAX_SUBJECT_LENGTH}.`)
  if (lines.length > 1 && (lines[1] ?? '').trim() !== '')
    problems.push('Dopo la prima riga serve una riga vuota.')
  return { ok: problems.length === 0, problems }
}

/** Modelli di messaggio da completare a mano, senza AI: il testo va sempre rivisto prima del commit. */
export const COMMIT_TEMPLATES: { id: string; label: string; text: string }[] = [
  { id: 'feat', label: 'Nuova funzione', text: 'feat(ambito): descrizione breve\n\nCosa cambia e perché.' },
  { id: 'fix', label: 'Correzione', text: 'fix(ambito): cosa non funzionava\n\nCausa e soluzione.' },
  {
    id: 'refactor',
    label: 'Riorganizzazione',
    text: 'refactor(ambito): cosa si riorganizza\n\nNessun cambio di comportamento.',
  },
  { id: 'docs', label: 'Documentazione', text: 'docs(ambito): cosa si documenta' },
  { id: 'test', label: 'Test', text: 'test(ambito): cosa si verifica' },
  { id: 'chore', label: 'Manutenzione', text: 'chore(ambito): cosa si aggiorna' },
]
