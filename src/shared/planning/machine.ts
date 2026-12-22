/** Macchina a stati del Planning: passi per scenario e passaggi consentiti. Codice puro. */
import { attachmentName, isPlanDir, MAX_ATTACHMENTS } from './paths'
import type {
  ClosingState,
  DocName,
  PlanningSession,
  Requirements,
  Scenario,
  StepId,
  TaskStatus,
} from './types'

export const SESSION_DIR = '.devhub/planning'
export const SESSION_FILE = `${SESSION_DIR}/session.json`
/** Una sessione attiva per file (`<id>.json`): più planning possono stare nella stessa cartella. */
export const SESSIONS_DIR = `${SESSION_DIR}/sessions`
export const sessionFileOf = (id: string): string => `${SESSIONS_DIR}/${id}.json`
/** Un id di sessione è un UUID: serve anche a impedire percorsi strani nel nome del file. */
export const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export const ARCHIVE_DIR = `${SESSION_DIR}/archive`
/** Nome dei file in archivio, come li scrive l'app. */
export const ARCHIVE_NAME = /^\d+-[0-9a-f]{8}\.json$/
export const CONTEXT_FILES = [
  'CLAUDE.md',
  'README.md',
  'PLAN.md',
  'TODO.md',
  'BUGS.md',
  'REVIEW.md',
  'ENDING.md',
  'TESTING.md',
]
export const MAX_REQUIREMENT_CHARS = 20_000
export const MAX_DOC_CHARS = 100_000
export const DOC_NAMES: readonly DocName[] = ['PLAN', 'TODO', 'ENDING', 'TESTING', 'BUGS', 'CLAUDE', 'README']

export interface ScenarioInfo {
  id: Scenario
  title: string
  description: string
}

export const SCENARIOS: ScenarioInfo[] = [
  {
    id: 'create',
    title: 'Nuova implementazione',
    description: 'Un progetto da zero o nuove funzionalità: requisiti, piano, task ed esecuzione.',
  },
  {
    id: 'modify',
    title: 'Modifica implementazione',
    description: 'Cambia codice esistente: prima il sopralluogo con fattibilità e rischi, poi il piano.',
  },
  {
    id: 'bugfix',
    title: 'Correzione fix/patch',
    description: 'Descrivi bug o segnalazioni: diagnosi, lista delle correzioni ed esecuzione.',
  },
]

export const scenarioTitle = (id: Scenario): string => SCENARIOS.find((s) => s.id === id)?.title ?? id

const STEPS: Record<Scenario, StepId[]> = {
  create: ['context', 'requirements', 'plan', 'todo', 'execution', 'closing'],
  modify: ['context', 'requirements', 'survey', 'plan', 'todo', 'execution', 'closing'],
  bugfix: ['context', 'requirements', 'survey', 'todo', 'execution', 'closing'],
}

export const stepsFor = (scenario: Scenario): StepId[] => STEPS[scenario]

export function stepLabel(step: StepId, scenario: Scenario): string {
  const bugfix = scenario === 'bugfix'
  const labels: Record<StepId, string> = {
    context: 'Contesto',
    requirements: bugfix ? 'Segnalazioni' : 'Requisiti',
    survey: bugfix ? 'Diagnosi' : 'Sopralluogo',
    plan: 'Pianificazione',
    todo: 'Compiti',
    execution: bugfix ? 'Correzioni' : 'Esecuzione',
    closing: 'Chiusura',
  }
  return labels[step]
}

export interface RequirementField {
  key: keyof Requirements
  label: string
  help: string
  required: boolean
}

export function requirementFields(scenario: Scenario): RequirementField[] {
  const extra: RequirementField = {
    key: 'extra',
    label: 'Eventuali altri dati',
    help: 'Note, vincoli, contesto in più, link e riferimenti.',
    required: false,
  }
  if (scenario === 'bugfix')
    return [
      {
        key: 'functional',
        label: 'Bug da correggere',
        help: 'Per ognuno: cosa fai, cosa succede, cosa ti aspetti. Incolla anche i messaggi di errore.',
        required: true,
      },
      {
        key: 'nonFunctional',
        label: 'Vincoli',
        help: 'Cosa non va toccato, compatibilità, urgenza.',
        required: false,
      },
      extra,
    ]
  return [
    {
      key: 'functional',
      label: 'Requisiti funzionali',
      help: 'Cosa deve fare: funzionalità, schermate, flussi, regole. Es. «l’utente esporta la lista in CSV».',
      required: true,
    },
    {
      key: 'nonFunctional',
      label: 'Requisiti non funzionali',
      help: 'Prestazioni, sicurezza, accessibilità, vincoli tecnici, browser o sistemi supportati.',
      required: false,
    },
    extra,
  ]
}

export const isScenario = (v: unknown): v is Scenario => v === 'create' || v === 'modify' || v === 'bugfix'

export function newSession(scenario: Scenario, id: string, now: Date): PlanningSession {
  const at = now.toISOString()
  return {
    version: 1,
    id,
    scenario,
    step: 'context',
    phase: 'idle',
    requirements: { functional: '', nonFunctional: '', extra: '' },
    survey: null,
    drafts: {},
    context: { read: [], omitted: [] },
    questions: [],
    clarifications: [],
    docs: {},
    tasks: [],
    execution: { startedAt: null },
    installs: [],
    closing: { validatedAt: null, docs: {}, base: {} },
    dir: '',
    attachments: [],
    recap: '',
    recapOf: [],
    contextAt: null,
    contextDoc: '',
    messages: [],
    settings: { checks: [], pauseEachTask: false },
    usage: { input: 0, output: 0 },
    git: { branch: null, baseCommit: null },
    createdAt: at,
    updatedAt: at,
  }
}

const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
const records = (v: unknown) => (Array.isArray(v) ? v.map(record) : [])
const text = (v: unknown, max = MAX_REQUIREMENT_CHARS): string =>
  typeof v === 'string' ? v.slice(0, max) : ''
const question = (q: Record<string, unknown>) => ({
  id: text(q.id, 64),
  text: text(q.text),
  answer: text(q.answer),
})
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
const one = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(v as T) ? (v as T) : fallback
const PHASES = ['idle', 'generating', 'awaitingUser', 'paused', 'error', 'completed'] as const
const STATUSES: readonly TaskStatus[] = ['todo', 'running', 'done', 'manual']

export function parseRequirements(raw: unknown): Requirements {
  const o = record(raw)
  return { functional: text(o.functional), nonFunctional: text(o.nonFunctional), extra: text(o.extra) }
}

function parseClosing(raw: unknown): ClosingState {
  const o = record(raw)
  const out: ClosingState = {
    validatedAt: typeof o.validatedAt === 'string' ? text(o.validatedAt, 40) : null,
    docs: {},
    base: {},
  }
  for (const name of ['CLAUDE', 'README'] as const) {
    const state = record(o.docs)[name]
    if (state === 'updated' || state === 'unchanged' || state === 'skipped') out.docs[name] = state
    const base = record(o.base)[name]
    if (typeof base === 'string') out.base[name] = base.slice(0, 64)
  }
  return out
}

/** Legge una sessione salvata (anche modificata a mano). Null se non è una sessione utilizzabile. */
export function normalizeSession(raw: unknown): PlanningSession | null {
  const o = record(raw)
  const scenario = o.scenario
  if (o.version !== 1 || typeof o.id !== 'string' || !/^[\w-]{1,64}$/.test(o.id) || !isScenario(scenario))
    return null
  const base = newSession(scenario, o.id, new Date(0))
  const survey = o.survey ? record(o.survey) : null
  const settings = record(o.settings)
  const usage = record(o.usage)
  const git = record(o.git)
  return {
    ...base,
    step: one(o.step, stepsFor(scenario), 'requirements'),
    phase: one(o.phase, PHASES, 'idle'),
    requirements: parseRequirements(o.requirements),
    dir: isPlanDir(o.dir) ? o.dir : '',
    attachments: strings(o.attachments)
      .filter((a) => attachmentName(a) === a)
      .slice(0, MAX_ATTACHMENTS),
    recap: text(o.recap, MAX_DOC_CHARS),
    recapOf: strings(o.recapOf).slice(0, MAX_ATTACHMENTS),
    contextAt: typeof o.contextAt === 'string' ? text(o.contextAt, 40) || null : null,
    contextDoc: text(o.contextDoc, MAX_DOC_CHARS),
    survey: survey && {
      feasibility: text(survey.feasibility),
      strengths: strings(survey.strengths),
      risks: strings(survey.risks),
      impacts: strings(survey.impacts),
      approved: survey.approved === true,
    },
    drafts: Object.fromEntries(
      DOC_NAMES.filter((n) => typeof record(o.drafts)[n] === 'string').map((n) => [
        n,
        text(record(o.drafts)[n], MAX_DOC_CHARS),
      ]),
    ),
    context: {
      read: strings(record(o.context).read),
      omitted: records(record(o.context).omitted).map((f) => ({
        path: text(f.path, 500),
        reason: text(f.reason, 200),
      })),
    },
    questions: records(o.questions).map(question),
    clarifications: records(o.clarifications).map(question),
    docs: record(o.docs) as PlanningSession['docs'],
    installs: records(o.installs)
      .map((i) => ({
        id: text(i.id, 64),
        name: text(i.name, 214),
        version: text(i.version, 60),
        dev: i.dev === true,
        status: one(i.status, ['pending', 'installed', 'rejected'] as const, 'pending'),
      }))
      .filter((i) => i.id && i.name),
    closing: parseClosing(o.closing),
    execution: {
      startedAt:
        typeof record(o.execution).startedAt === 'string' ? text(record(o.execution).startedAt, 40) : null,
    },
    tasks: records(o.tasks).map((t) => ({
      id: text(t.id, 64),
      title: text(t.title, 500),
      status: one(t.status, STATUSES, 'todo'),
      files: strings(t.files),
      note: text(t.note),
      result: text(t.result),
      checks: records(t.checks).map((c) => ({
        name: text(c.name, 100),
        ok: c.ok === true,
        output: text(c.output),
      })),
    })),
    messages: records(o.messages).map((m) => ({
      step: one(m.step, stepsFor(scenario), 'requirements'),
      role: one(m.role, ['user', 'assistant'] as const, 'user'),
      text: text(m.text),
      at: text(m.at, 40),
    })),
    settings: {
      checks: records(settings.checks)
        .map((c) => ({ name: text(c.name, 100), signature: text(c.signature) }))
        .filter((c) => c.name && c.signature),
      pauseEachTask: settings.pauseEachTask === true,
    },
    usage: { input: Number(usage.input) || 0, output: Number(usage.output) || 0 },
    git: {
      branch: typeof git.branch === 'string' ? git.branch : null,
      baseCommit: typeof git.baseCommit === 'string' ? git.baseCommit : null,
    },
    createdAt: text(o.createdAt, 40) || base.createdAt,
    updatedAt: text(o.updatedAt, 40) || base.updatedAt,
  }
}

/** Perché non si può ancora andare avanti; stringa vuota se si può. */
export function blockedReason(session: PlanningSession): string {
  switch (session.step) {
    case 'context':
      return session.contextAt ? '' : 'Il contesto del progetto non è ancora pronto.'
    case 'requirements': {
      const missing = requirementFields(session.scenario).find(
        (f) => f.required && !session.requirements[f.key].trim(),
      )
      return missing ? `Compila «${missing.label}» per continuare.` : ''
    }
    case 'survey':
      return session.survey ? '' : 'Prima serve il sopralluogo.'
    case 'plan':
      return session.docs.PLAN?.approvedAt ? '' : 'Approva PLAN.md per continuare.'
    case 'todo':
      return session.docs.TODO?.approvedAt ? '' : 'Approva TODO.md per continuare.'
    case 'execution':
      if (!session.execution.startedAt || session.tasks.some((t) => ['todo', 'running'].includes(t.status)))
        return 'Ci sono ancora task da affrontare.'
      return session.installs.some((i) => i.status === 'pending')
        ? 'Decidi prima sui pacchetti in attesa.'
        : ''
    default:
      return 'Questo è l’ultimo passo.'
  }
}

export function nextStep(session: PlanningSession): PlanningSession {
  const reason = blockedReason(session)
  if (reason) throw new Error(reason)
  const steps = stepsFor(session.scenario)
  const next = steps[steps.indexOf(session.step) + 1]
  if (!next) return session
  const survey = session.step === 'survey' && session.survey
  // bozze di CLAUDE/README rimaste dal sopralluogo: in chiusura si riparte dai file
  const { CLAUDE: _c, README: _r, ...drafts } = session.drafts
  return {
    ...session,
    ...(next === 'closing' ? { drafts } : {}),
    ...(survey ? { survey: { ...survey, approved: true } } : {}),
    step: next,
    phase: 'idle',
  }
}

/**
 * Si torna a un passo precedente solo finché non è stato eseguito niente. Le bozze restano, ma da quel
 * passo in poi vanno approvate di nuovo.
 */
export function goToStep(session: PlanningSession, step: StepId): PlanningSession {
  const steps = stepsFor(session.scenario)
  const to = steps.indexOf(step)
  if (to < 0 || to >= steps.indexOf(session.step))
    throw new Error('Si può solo tornare a un passo precedente.')
  if (session.execution.startedAt || session.tasks.some((t) => t.status !== 'todo'))
    throw new Error('L’esecuzione è già iniziata: non si torna indietro.')
  const again = steps.slice(to)
  const docs = { ...session.docs }
  if (again.includes('plan')) delete docs.PLAN
  if (again.includes('todo')) delete docs.TODO
  // tornando al Contesto il file si riscrive: quello vecchio non vale più
  const rewrite = step === 'context'
  return {
    ...session,
    step,
    phase: 'idle',
    docs,
    contextAt: rewrite ? null : session.contextAt,
    contextDoc: rewrite ? '' : session.contextDoc,
    context: step === 'requirements' ? { read: [], omitted: [] } : session.context,
    tasks: again.includes('todo') ? [] : session.tasks,
    survey:
      session.survey && again.includes('survey') ? { ...session.survey, approved: false } : session.survey,
  }
}
