// Proposta dei permessi di Claude Code con l'AI: prompt, tool e lettura sicura della risposta.
import { isPermissionRule, PERMISSION_PRESETS } from './claude-presets'

export interface PermissionsAiInput {
  /** Cosa vuole l'utente, a parole; può essere vuoto se c'è il contesto della repo. */
  request: string
  /** settings.json attuale (solo la parte permissions arriva all'AI). */
  current: string
  /** Riassunto di package.json (nomi di script e dipendenze), vuoto fuori da una repo. */
  packageSummary: string
  /** npm, pnpm o yarn dal lockfile; vuoto se non si sa. */
  packageManager: string
}

export interface PermissionsAiResult {
  allow: string[]
  ask: string[]
  deny: string[]
  notes: string
  /** Regole scartate perché non nella forma Strumento(argomento). */
  rejected: string[]
}

export const MAX_RULES_PER_LIST = 60
export const MAX_PERMISSIONS_REQUEST = 4_000

export const PERMISSIONS_SYSTEM = `Configuri i permessi di Claude Code (file settings.json, chiave "permissions").
Ogni regola è "Strumento" oppure "Strumento(argomento)". Strumenti: Bash, PowerShell (Windows), Read, Edit, Write, Glob, Grep, WebFetch, WebSearch, Agent, mcp__<server>__<tool>.
Esempi: Bash(npm run test *) · Bash(git push *) · Read(./.env) · Edit(./src/**) · WebFetch(domain:github.com).
"*" vale qualsiasi testo; "./" è la cartella del progetto, "~/" la home, "**" le sottocartelle.
allow = senza chiedere; ask = chiede conferma; deny = mai (vince sugli altri).
Principi: consenti le operazioni in sola lettura e i comandi di verifica (test, lint, build, typecheck) reali del progetto; chiedi per commit, push, installazioni e comandi che modificano lo stato; vieta segreti (.env, chiavi), cancellazioni distruttive, push forzati e pubblicazioni/deploy.
Usa il gestore di pacchetti del progetto e gli script che esistono davvero. Non inventare strumenti. Restituisci l'insieme COMPLETO di regole proposto (incluse quelle attuali da tenere). Note brevi in italiano.`

const rules = (description: string) => ({
  type: 'array',
  items: { type: 'string' },
  description,
})

export const PERMISSIONS_TOOL = {
  name: 'submit_permissions',
  description: 'Consegna le regole di permesso proposte.',
  input_schema: {
    type: 'object' as const,
    properties: {
      allow: rules('Regole consentite senza chiedere'),
      ask: rules('Regole da confermare'),
      deny: rules('Regole vietate'),
      notes: {
        type: 'string',
        description: 'Spiegazione breve per l’utente; vuoto se non serve',
      },
    },
    required: ['allow', 'ask', 'deny', 'notes'],
  },
}

/** Solo i permessi del file attuale, per non mandare all'AI env o altro. */
function currentPermissions(text: string): string {
  try {
    const o = JSON.parse(text) as { permissions?: Record<string, unknown> }
    const p = o.permissions ?? {}
    return JSON.stringify({ allow: p.allow ?? [], ask: p.ask ?? [], deny: p.deny ?? [] }, null, 2)
  } catch {
    return '(file non valido)'
  }
}

export function buildPermissionsPrompt(input: PermissionsAiInput): string {
  const out = [
    'Richiesta dell’utente:',
    input.request.trim().slice(0, MAX_PERMISSIONS_REQUEST) ||
      '(nessuna: proponi una configurazione sicura adatta al progetto)',
    '',
    'Permessi attuali:',
    currentPermissions(input.current),
  ]
  if (input.packageManager) out.push('', `Gestore di pacchetti: ${input.packageManager}`)
  if (input.packageSummary) out.push('', 'package.json (riassunto):', input.packageSummary)
  else out.push('', 'Configurazione generale dell’utente: vale per tutte le repo, nessun progetto specifico.')
  out.push('', `Regole pronte che l’app conosce (preferiscile quando calzano):`)
  out.push(PERMISSION_PRESETS.map((p) => p.rule).join('\n'))
  return out.join('\n')
}

const list = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map((x) => x.trim()) : []

/** Tiene solo regole ben formate, senza doppioni; una regola in più liste resta nella più restrittiva. */
export function parsePermissionsAi(raw: unknown): PermissionsAiResult {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const rejected: string[] = []
  const seen = new Set<string>()
  const pick = (v: unknown) => {
    const out: string[] = []
    for (const r of list(v)) {
      if (!r || seen.has(r)) continue
      if (!isPermissionRule(r)) {
        rejected.push(r)
        continue
      }
      seen.add(r)
      if (out.length < MAX_RULES_PER_LIST) out.push(r)
    }
    return out
  }
  const deny = pick(o.deny)
  const ask = pick(o.ask)
  const allow = pick(o.allow)
  if (!allow.length && !ask.length && !deny.length)
    throw new Error('L’AI non ha proposto regole valide: riprova.')
  return {
    allow,
    ask,
    deny,
    notes: typeof o.notes === 'string' ? o.notes.trim() : '',
    rejected,
  }
}
