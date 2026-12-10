/** «Controlla con AI» nel passo dei requisiti: l'AI dice se i requisiti sono chiari e cosa manca (puro). */
import type { Requirements } from './types'

export type CheckSeverity = 'alta' | 'media' | 'bassa'

export interface RequirementIssue {
  severity: CheckSeverity
  /** Cosa non è chiaro o manca. */
  problem: string
  /** La domanda da porsi o l'informazione da aggiungere. */
  suggestion: string
}

export interface RequirementsCheck {
  clear: boolean
  summary: string
  issues: RequirementIssue[]
}

const SEVERITIES: CheckSeverity[] = ['alta', 'media', 'bassa']
const MAX_ISSUES = 15

export const CHECK_SYSTEM = `Sei un analista software esperto. Valuti SOLO i requisiti scritti dall'utente per un lavoro di sviluppo: se sono chiari, coerenti e completi abbastanza da scrivere un piano senza inventare.
Segnala ambiguità, contraddizioni, informazioni mancanti (dati, casi limite, vincoli, criteri di accettazione, comportamento in caso di errore) e termini da definire.
Non proporre soluzioni tecniche e non riscrivere i requisiti. Niente problemi inventati: se i requisiti bastano, dillo e lascia l'elenco vuoto o con sole note di gravità bassa.
Scrivi in italiano, frasi brevi. Rispondi solo con lo strumento submit_requirements_check.`

export const CHECK_TOOL = {
  name: 'submit_requirements_check',
  description: 'Esito del controllo dei requisiti.',
  input_schema: {
    type: 'object' as const,
    properties: {
      clear: { type: 'boolean', description: 'Vero se i requisiti bastano per scrivere il piano.' },
      summary: { type: 'string', description: 'Giudizio complessivo in una o due frasi.' },
      issues: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            severity: { type: 'string', enum: SEVERITIES },
            problem: { type: 'string' },
            suggestion: { type: 'string' },
          },
          required: ['severity', 'problem', 'suggestion'],
        },
      },
    },
    required: ['clear', 'summary', 'issues'],
  },
}

export function checkPrompt(r: Requirements): string {
  const part = (title: string, text: string) => `## ${title}\n${text.trim() || '(vuoto)'}`
  return [
    part('Requisiti funzionali', r.functional),
    part('Requisiti non funzionali', r.nonFunctional),
    part('Altre note', r.extra),
  ].join('\n\n')
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Tiene solo le voci valide; senza un riepilogo la risposta non si usa. */
export function parseCheck(raw: unknown): RequirementsCheck {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const summary = str(o.summary, 600)
  if (!summary) throw new Error('L’AI non ha restituito un esito leggibile: riprova.')
  const issues = (Array.isArray(o.issues) ? o.issues : [])
    .map((i): RequirementIssue | null => {
      const v = i && typeof i === 'object' ? (i as Record<string, unknown>) : {}
      const severity = SEVERITIES.find((s) => s === v.severity) ?? 'media'
      const problem = str(v.problem, 500)
      return problem ? { severity, problem, suggestion: str(v.suggestion, 500) } : null
    })
    .filter((i): i is RequirementIssue => i !== null)
    .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity))
    .slice(0, MAX_ISSUES)
  return { clear: o.clear === true && !issues.some((i) => i.severity === 'alta'), summary, issues }
}
