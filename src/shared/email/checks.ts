import { findPlaceholders } from './placeholders'
import { findSensitiveData, REDACTION_LABELS } from './redact'

export type CheckSeverity = 'error' | 'warning' | 'info'
export interface CheckIssue {
  id: string
  severity: CheckSeverity
  message: string
}

const SUBJECT_MAX_LENGTH = 70
const GREETING = /^(gentile|buongiorno|buonasera|ciao|salve|hi|hello|dear|bonjour|hola|hallo)\b/i
const CLOSING =
  /(cordiali saluti|distinti saluti|un saluto|saluti|grazie|a presto|buona giornata|buon lavoro|best regards|kind regards|regards|thanks)/i

const isMostlyUppercase = (text: string): boolean => {
  const letters = text.replace(/[^A-Za-zÀ-ÿ]/g, '')
  if (letters.length < 10) return false
  return letters.replace(/[^A-ZÀ-Ý]/g, '').length / letters.length > 0.6
}

/**
 * Controlli deterministici sul testo da inviare: istantanei, gratuiti, senza chiamate al modello.
 * Non modificano nulla. `forbiddenTerms` sono i termini da evitare impostati dall'utente.
 */
export function runLocalChecks(
  email: { subject: string; body: string },
  forbiddenTerms: string[] = [],
): CheckIssue[] {
  const issues: CheckIssue[] = []
  const body = email.body.trim()
  const subject = email.subject.trim()

  for (const [type, count] of Object.entries(findSensitiveData(body))) {
    issues.push({
      id: `sensitive-${type}`,
      severity: 'warning',
      message: `Ci sono ancora ${count} ${REDACTION_LABELS[type] ?? type} in chiaro: prima dell'invio controlla che siano necessari.`,
    })
  }

  const placeholders = findPlaceholders(body)
  if (placeholders.length > 0)
    issues.push({
      id: 'placeholders',
      severity: 'error',
      message: `Segnaposto da sostituire: ${placeholders.slice(0, 5).join(', ')}.`,
    })

  if (!subject) issues.push({ id: 'subject-missing', severity: 'error', message: "Manca l'oggetto." })
  else if (subject.length > SUBJECT_MAX_LENGTH)
    issues.push({
      id: 'subject-long',
      severity: 'warning',
      message: `L'oggetto è lungo ${subject.length} caratteri: meglio restare sotto i ${SUBJECT_MAX_LENGTH}.`,
    })
  else if (isMostlyUppercase(subject))
    issues.push({ id: 'subject-uppercase', severity: 'warning', message: "L'oggetto ha troppe maiuscole." })

  if (!body) issues.push({ id: 'body-empty', severity: 'error', message: "L'email è vuota." })
  else {
    if (body.split(/\s+/).length < 15)
      issues.push({ id: 'body-short', severity: 'warning', message: "L'email è molto breve." })
    const lines = body.split('\n').filter((line) => line.trim() !== '')
    if (!GREETING.test(lines[0] ?? ''))
      issues.push({ id: 'greeting-missing', severity: 'warning', message: 'Manca un saluto iniziale.' })
    if (!CLOSING.test(lines.slice(-3).join(' ')))
      issues.push({
        id: 'closing-missing',
        severity: 'warning',
        message: 'Mancano una formula di chiusura o una firma.',
      })
  }

  if ((body.match(/!/g) ?? []).length >= 3)
    issues.push({ id: 'exclamations', severity: 'warning', message: 'Ci sono molti punti esclamativi.' })
  if ((body.match(/\b[A-ZÀ-Ý]{4,}\b/g) ?? []).length >= 3)
    issues.push({ id: 'shouting', severity: 'warning', message: 'Ci sono molte parole in maiuscolo.' })
  if (body.split(/[.!?]+\s/).some((s) => s.trim().split(/\s+/).length > 35))
    issues.push({
      id: 'long-sentences',
      severity: 'info',
      message: 'Alcune frasi sono molto lunghe: spezzale per renderle più leggibili.',
    })

  const lower = body.toLowerCase()
  for (const term of forbiddenTerms.filter((t) => t && lower.includes(t.toLowerCase())))
    issues.push({
      id: `forbidden-${term}`,
      severity: 'warning',
      message: `Contiene il termine da evitare "${term}".`,
    })

  return issues
}
