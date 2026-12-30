import { callToolWith, textWith } from '../ai-engine-call'
import { defaultEngine } from '../ai-engine-default'
/** Le chiamate a Claude del Planning: scelta dei file, sopralluogo e scrittura dei documenti. */

import { applyEdits } from '@shared/planning/changes'
import { docProblems, dropAnswered, freshTodo, remember, withSection } from '@shared/planning/docs'
import { MAX_DOC_CHARS, stepLabel } from '@shared/planning/machine'
import {
  BUGFIX_SURVEY_SYSTEM,
  changeList,
  cleanDoc,
  docSystem,
  outcomeText,
  SELECT_SYSTEM,
  SURVEY_SYSTEM,
  selectPrompt,
  UPDATE_SYSTEM,
  updatePrompt,
  workPrompt,
} from '@shared/planning/prompts'
import type {
  GenerateKind,
  GenerateResult,
  PlanningProgress,
  PlanningSession,
  Survey,
} from '@shared/planning/types'
import { mergeSystem } from '@shared/system-prompt'
import { client, explain } from '../ai'
import { recordUsage } from '../ai-usage'
import { fingerprint, readRootDoc, withDraft } from './documents'
import { changedFiles } from './files'
import { announceDone, announceError } from './notify'
import { beginRun } from './runs'
import { change, requireSession, touchesBlockedRepo, workFolder } from './session'
import { type AiRules, hasSecret, listTree, readFiles, rulesFor } from './workspace'

const MAX_INSTRUCTION = 4000
const MAX_SELECTED = 25
const DOC_TOKENS = 8000
const KINDS: GenerateKind[] = ['survey', 'PLAN', 'TODO', 'ENDING', 'TESTING', 'CLAUDE', 'README']

const UPDATE_TOOL = {
  name: 'submit_doc_update',
  description: 'Consegna le modifiche al file di documentazione.',
  input_schema: {
    type: 'object' as const,
    properties: {
      edits: {
        type: 'array',
        items: {
          type: 'object',
          properties: { find: { type: 'string' }, replace: { type: 'string' } },
          required: ['find', 'replace'],
        },
      },
      append: { type: 'string', description: 'Testo nuovo da aggiungere in fondo; vuoto se non serve' },
    },
    required: ['edits'],
  },
}

const list = (description: string) => ({ type: 'array', items: { type: 'string' }, description })

export const SELECT_TOOL = {
  name: 'select_planning_files',
  description: 'Indica i file da leggere.',
  input_schema: {
    type: 'object' as const,
    properties: { paths: list(`Percorsi presi dall’elenco, al massimo ${MAX_SELECTED}`) },
    required: ['paths'],
  },
}

const SURVEY_TOOL = {
  name: 'submit_survey',
  description: 'Consegna l’esito del sopralluogo.',
  input_schema: {
    type: 'object' as const,
    properties: {
      feasibility: { type: 'string', description: 'Giudizio di fattibilità o diagnosi, in Markdown breve' },
      strengths: list('Punti di forza del codice esistente'),
      risks: list('Rischi, criticità e possibili regressioni'),
      impacts: list('Parti del progetto toccate'),
    },
    required: ['feasibility', 'strengths', 'risks', 'impacts'],
  },
}

export const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, 40) : []

function parseSurvey(raw: unknown): Survey {
  const o = (raw ?? {}) as Record<string, unknown>
  const feasibility = typeof o.feasibility === 'string' ? o.feasibility.trim() : ''
  if (!feasibility) throw new Error('L’AI non ha restituito il sopralluogo: riprova.')
  return {
    feasibility,
    strengths: strings(o.strengths),
    risks: strings(o.risks),
    impacts: strings(o.impacts),
    approved: false,
  }
}

function allowedStep(session: PlanningSession, kind: GenerateKind): void {
  const steps = {
    survey: ['survey'],
    PLAN: ['plan'],
    TODO: ['todo'],
    ENDING: ['closing'],
    TESTING: ['closing'],
    CLAUDE: ['survey', 'closing'],
    README: ['survey', 'closing'],
  }[kind]
  if (!steps.includes(session.step))
    throw new Error(`Non disponibile nel passo «${stepLabel(session.step, session.scenario)}».`)
  if (session.step === 'closing' && (kind === 'CLAUDE' || kind === 'README') && !session.closing.validatedAt)
    throw new Error('Prima conferma che i test sono andati bene.')
}

/** Ciò che ha scritto l'utente (o che torna all'AI) non deve contenere segreti. */
export function refuseSecrets(parts: [string, string][], rules: AiRules): void {
  const bad = parts.find(([name, text]) => hasSecret(name, text, rules))
  if (bad) throw new Error(`In «${bad[0]}» c’è un possibile segreto: toglilo prima di inviare all’AI.`)
}

/** La chiamata con strumento non si può annullare: su «Interrompi» si smette di aspettarla. */
export function unlessAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(new Error('Scrittura interrotta.'))
    if (signal.aborted) stop()
    else signal.addEventListener('abort', stop, { once: true })
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop))
  })
}

/** La proposta per un file esistente: sostituzioni mirate, così il resto non si perde. */
async function proposeUpdate(
  input: Omit<Parameters<typeof updatePrompt>[0], 'error'>,
  signal: AbortSignal,
): Promise<string | null> {
  const before = input.current.content
  let error = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    const { input: raw } = await unlessAborted(
      callToolWith(UPDATE_SYSTEM, updatePrompt({ ...input, error }), UPDATE_TOOL, DOC_TOKENS, 'planning'),
      signal,
    )
    const o = (raw ?? {}) as { edits?: unknown; append?: unknown }
    try {
      if (!Array.isArray(o.edits)) throw new Error('Manca l’elenco «edits».')
      const edits = o.edits.map((e) => {
        if (typeof e?.find !== 'string' || !e.find || typeof e.replace !== 'string')
          throw new Error('Ogni sostituzione vuole «find» e «replace».')
        return { find: e.find as string, replace: e.replace as string }
      })
      let out = applyEdits(input.current.path, before, edits)
      const append = typeof o.append === 'string' ? o.append.trim() : ''
      if (append) out = `${out.trimEnd()}\n\n${append}\n`
      if (out.length > MAX_DOC_CHARS) throw new Error('Il file diventerebbe troppo lungo.')
      return out === before ? null : out
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    }
  }
  throw new Error(`L’AI non è riuscita a proporre l’aggiornamento: ${error}`)
}

async function streamDoc(
  system: string,
  prompt: string,
  signal: AbortSignal,
  onText: (delta: string) => void,
): Promise<{ text: string; truncated: boolean }> {
  if (defaultEngine() !== 'api') {
    // Claude Code e LM Studio qui non trasmettono il testo a pezzi: arriva tutto alla fine.
    const out = await unlessAborted(textWith('planning', system, prompt, DOC_TOKENS, signal), signal)
    if (!out.text.trim()) throw new Error('Il modello non ha restituito alcuna risposta: riprova.')
    onText(out.text)
    return { text: cleanDoc(out.text), truncated: false }
  }
  const { anthropic, model, userSystem } = await client()
  try {
    const stream = anthropic.messages.stream(
      {
        model,
        max_tokens: DOC_TOKENS,
        system: mergeSystem(userSystem, system),
        messages: [{ role: 'user', content: prompt }],
      },
      { signal },
    )
    stream.on('text', onText)
    const message = await stream.finalMessage()
    recordUsage('planning', model, message.usage)
    const text = message.content.map((b) => (b.type === 'text' ? b.text : '')).join('')
    if (!text.trim()) throw new Error('Il modello non ha restituito alcuna risposta: riprova.')
    return { text: cleanDoc(text), truncated: message.stop_reason === 'max_tokens' }
  } catch (error) {
    if (signal.aborted) throw new Error('Scrittura interrotta.')
    throw explain(error)
  }
}

export async function generate(
  input: unknown,
  id: unknown,
  raw: unknown,
  send: (progress: PlanningProgress) => void,
): Promise<GenerateResult> {
  const o = (raw ?? {}) as Record<string, unknown>
  const kind = o.kind as GenerateKind
  if (!KINDS.includes(kind)) throw new Error('Richiesta non valida.')
  const runId = String(o.runId ?? '').slice(0, 64)
  const instruction = typeof o.instruction === 'string' ? o.instruction.slice(0, MAX_INSTRUCTION) : ''
  const folder = await workFolder(input)
  const { abort, done } = beginRun(runId, folder, String(id), false)
  const status = (text: string) => send({ runId, type: 'status', text })
  const stopIfAsked = () => {
    if (abort.signal.aborted) throw new Error('Scrittura interrotta.')
  }
  try {
    if (await touchesBlockedRepo(folder))
      throw new Error(
        'Questa cartella tocca una repo «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.',
      )
    const session = await requireSession(folder, id)
    allowedStep(session, kind)
    const rules = await rulesFor(folder)
    const previous = kind === 'survey' ? '' : (session.drafts[kind] ?? '')
    refuseSecrets(
      [
        ['Requisiti', Object.values(session.requirements).join('\n')],
        ['Richiesta di modifica', instruction],
        [
          'Risposte ai dubbi',
          [...session.questions, ...session.clarifications].map((q) => q.answer).join('\n'),
        ],
        ['Bozza', previous],
        ['Esito dei task', session.step === 'closing' ? session.tasks.map((t) => t.result).join('\n') : ''],
      ],
      rules,
    )

    status('Leggo la cartella…')
    const tree = await listTree(folder, rules)
    const allowed = new Set(tree)
    const closing = session.step === 'closing'
    const changes = closing ? await changedFiles(folder, session) : []
    // il file da aggiornare in chiusura; se non c'è si scrive da zero come negli altri passi
    const updating = closing && (kind === 'CLAUDE' || kind === 'README') ? kind : null
    const current = updating ? await readRootDoc(folder, updating, session.dir) : null
    if (current !== null) {
      if (current.length > MAX_DOC_CHARS)
        throw new Error(`${updating}.md è troppo lungo per aggiornarlo qui.`)
      refuseSecrets([[`${updating}.md`, current]], rules)
    }
    const contextDocs = ['CLAUDE.md', 'README.md'].filter((n) => current === null || n !== `${updating}.md`)
    if (session.scenario === 'bugfix') contextDocs.push('BUGS.md', 'REVIEW.md')
    const docs = await readFiles(folder, contextDocs, allowed, rules)

    // il TODO parte dal PLAN.md su disco, con le eventuali modifiche fatte a mano
    let source: { path: string; content: string } | undefined
    const wantsPlan = kind === 'TODO' || kind === 'ENDING' || kind === 'TESTING'
    if (wantsPlan && session.scenario !== 'bugfix') {
      const plan = await readRootDoc(folder, 'PLAN', session.dir)
      if (plan === null && kind === 'TODO')
        throw new Error('PLAN.md non c’è più: torna al passo del piano e approvalo.')
      if (plan !== null) {
        refuseSecrets([['PLAN.md', plan]], rules)
        source = { path: 'PLAN.md', content: plan }
      }
    }

    const fresh = kind === 'survey' || kind === 'CLAUDE' || kind === 'README' || !session.context.read.length
    // in chiusura si leggono i file toccati dall'esecuzione: non serve sceglierli
    let paths = closing
      ? changes.filter((c) => c.action !== 'deleted').map((c) => c.path)
      : session.context.read
    if (!closing && kind !== 'TODO' && fresh && tree.length) {
      status('Scelgo i file da leggere…')
      const { input: chosen } = await unlessAborted(
        callToolWith(SELECT_SYSTEM, selectPrompt(session, tree, docs.files), SELECT_TOOL, 2000, 'planning'),
        abort.signal,
      )
      paths = strings((chosen as { paths?: unknown })?.paths).slice(0, MAX_SELECTED)
      stopIfAsked()
    }
    const known = new Set(docs.files.map((f) => f.path))
    const picked = await readFiles(
      folder,
      paths.filter((p) => !known.has(p)),
      allowed,
      rules,
    )
    const files = [...docs.files, ...picked.files]
    const context = { read: files.map((f) => f.path), omitted: [...docs.omitted, ...picked.omitted] }
    const prompt = workPrompt({
      session,
      tree,
      files,
      source,
      previous,
      instruction,
      outcome: closing ? outcomeText(session, changes) : undefined,
    })

    const warnings: string[] = []
    let edit: (s: PlanningSession) => PlanningSession
    if (updating && current !== null) {
      status(`Preparo l’aggiornamento di ${updating}.md…`)
      const file = { path: `${updating}.md`, content: current.replace(/\r\n?/g, '\n') }
      const next = await proposeUpdate({ session, changes, files, current: file, instruction }, abort.signal)
      if (next === null) warnings.push(`${updating}.md non ha bisogno di modifiche.`)
      edit = (s) => {
        const { [updating]: _, ...drafts } = s.drafts
        const { [updating]: __, ...base } = s.closing.base
        const { [updating]: ___, ...docs } = s.closing.docs
        if (next === null)
          return { ...s, drafts, closing: { ...s.closing, base, docs: { ...docs, [updating]: 'unchanged' } } }
        return {
          ...s,
          drafts: { ...drafts, [updating]: next },
          closing: { ...s.closing, docs, base: { ...base, [updating]: fingerprint(current) } },
        }
      }
    } else if (kind === 'survey') {
      status(session.scenario === 'bugfix' ? 'Cerco le cause…' : 'Valuto fattibilità e rischi…')
      const system = session.scenario === 'bugfix' ? BUGFIX_SURVEY_SYSTEM : SURVEY_SYSTEM
      const { input: result } = await unlessAborted(
        callToolWith(system, prompt, SURVEY_TOOL, 4000, 'planning'),
        abort.signal,
      )
      const survey = parseSurvey(result)
      edit = (s) => ({ ...s, survey, context })
    } else {
      status(`Scrivo ${kind}.md…`)
      const out = await streamDoc(docSystem(kind), prompt, abort.signal, (delta) =>
        send({ runId, type: 'text', text: delta }),
      )
      const content =
        kind === 'TODO'
          ? freshTodo(out.text)
          : kind === 'PLAN'
            ? dropAnswered(out.text, remember(session.clarifications, session.questions))
            : kind === 'ENDING'
              ? withSection(out.text, 'File creati e modificati', changeList(changes))
              : out.text
      if (out.truncated) warnings.push('La risposta è stata troncata: controlla la fine del documento.')
      warnings.push(...docProblems(kind, content))
      // le bozze di CLAUDE/README non cambiano l'elenco dei file del sopralluogo
      const side = kind !== 'PLAN' && kind !== 'TODO'
      edit = (s) => {
        const next = { ...withDraft(s, kind, content), context: side ? s.context : context }
        if (!closing || (kind !== 'CLAUDE' && kind !== 'README')) return next
        const { [kind]: _, ...base } = s.closing.base
        const { [kind]: __, ...docs } = s.closing.docs
        return { ...next, closing: { ...s.closing, base, docs } }
      }
    }
    stopIfAsked()
    const next = await change(folder, id, (s) => {
      allowedStep(s, kind)
      const out = edit(s)
      return instruction.trim()
        ? {
            ...out,
            messages: [
              ...out.messages,
              { step: s.step, role: 'user' as const, text: instruction.trim(), at: new Date().toISOString() },
            ].slice(-50),
          }
        : out
    })
    announceDone(next, `${kind} pronto da rivedere.`)
    return { session: next, warnings }
  } catch (error) {
    // l'interruzione la chiede l'utente: non è un errore da segnalare
    if (!abort.signal.aborted) announceError(null, error instanceof Error ? error.message : String(error))
    throw error
  } finally {
    done()
  }
}
