/** Esecuzione dei task di TODO.md, uno alla volta e in ordine. */
import { randomUUID } from 'node:crypto'
import { validateBranchName } from '@shared/git-branch'
import {
  appendBugs,
  applyEdits,
  type Bug,
  parseTaskResult,
  sameTasks,
  setTaskMark,
  streamPreview,
  type TaskResult,
  writeRefusal,
} from '@shared/planning/changes'
import { claudePrompt } from '@shared/planning/claude-exec'
import { type PackageRequest, packageJsonRefusal, scriptSignatures } from '@shared/planning/commands'
import { parseTodo } from '@shared/planning/docs'
import { docRel } from '@shared/planning/paths'
import {
  type PromptFile,
  selectPrompt,
  TASK_SELECT_SYSTEM,
  TASK_SYSTEM,
  taskPrompt,
  taskText,
} from '@shared/planning/prompts'
import type {
  ApprovedScript,
  CheckResult,
  CheckRun,
  ExecutionInfo,
  InstallResult,
  PlanningProgress,
  PlanningSession,
  RestoreResult,
  ScriptsInfo,
  TaskDiff,
  TaskOutcome,
  TaskStatus,
} from '@shared/planning/types'
import { mergeSystem } from '@shared/system-prompt'
import { client, explain } from '../ai'
import { callToolWith } from '../ai-engine-call'
import { defaultEngine } from '../ai-engine-default'
import { recordUsage } from '../ai-usage'
import { runGit } from '../git-run'
import { refuseSecrets, SELECT_TOOL, strings, unlessAborted } from './agent'
import { ClaudeBlocked, claudeExecState, claudeWork } from './claude-exec'
import { installArgs, isWorkspaceRoot, readProject, runChecks, runInstall } from './commands'
import { readRootDoc, writeRootDoc } from './documents'
import { applyWrites, dropWrites, readTarget, revertWrites, savedWrites, toDiff, type Write } from './files'
import { beginRun } from './runs'
import { change, isGitFolder, requireSession, touchesBlockedRepo, workFolder } from './session'
import { type AiRules, hasSecret, listTree, readFiles, rulesFor } from './workspace'

const TASK_TOKENS = 16_000
const TRUNCATED = '\n[… file troncato]'
/** Documenti del planning: le loro modifiche non contano come lavoro non committato. */
const PLANNING_FILES = /^(\.devhub\/|planning\/|(PLAN|TODO|BUGS|CLAUDE|README|ENDING|TESTING)\.md$)/i

/** Il task non si può portare a termine: finisce in BUGS.md e l'esecuzione si ferma. */
class Blocked extends Error {}
/** Qualcuno ha toccato un file durante l'esecuzione: non è un bug, si riprova a mano. */
class Changed extends Error {}

const TASK_TOOL = {
  name: 'submit_task_changes',
  description: 'Consegna le modifiche ai file per il task.',
  input_schema: {
    type: 'object' as const,
    properties: {
      files: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Percorso relativo alla cartella di lavoro, con «/»' },
            action: { type: 'string', enum: ['create', 'edit', 'write', 'delete'] },
            content: { type: 'string', description: 'Contenuto completo, per create e write' },
            edits: {
              type: 'array',
              items: {
                type: 'object',
                properties: { find: { type: 'string' }, replace: { type: 'string' } },
                required: ['find', 'replace'],
              },
            },
          },
          required: ['path', 'action'],
        },
      },
      summary: { type: 'string', description: 'Cosa è stato fatto, in una o due frasi' },
      manual: { type: 'string', description: 'Passi che restano all’utente; vuoto se non ce ne sono' },
      needsFiles: { type: 'array', items: { type: 'string' } },
      packages: {
        type: 'array',
        description: 'Pacchetti npm da installare (li conferma l’utente)',
        items: {
          type: 'object',
          properties: { name: { type: 'string' }, version: { type: 'string' }, dev: { type: 'boolean' } },
          required: ['name'],
        },
      },
      bugs: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            description: { type: 'string' },
            file: { type: 'string' },
            severity: { type: 'string', enum: ['bloccante', 'alta', 'media', 'bassa'] },
          },
          required: ['description', 'severity'],
        },
      },
    },
    required: ['files', 'summary'],
  },
}

async function currentSession(folder: string, id: unknown): Promise<PlanningSession> {
  const session = await requireSession(folder, id)
  if (session.step !== 'execution') throw new Error('Il planning non è nel passo di esecuzione.')
  return session
}

const git = (folder: string, args: string[]) => runGit(folder, args, { timeoutMs: 20_000 })

async function currentBranch(folder: string): Promise<string> {
  const r = await git(folder, ['symbolic-ref', '--short', '-q', 'HEAD'])
  return r.code === 0 ? r.stdout.trim() : ''
}

async function dirtyFiles(folder: string): Promise<string[]> {
  const prefix = (await git(folder, ['rev-parse', '--show-prefix'])).stdout.trim()
  const r = await git(folder, ['status', '--porcelain', '-z', '--untracked-files=all', '--', '.'])
  if (r.code !== 0) throw new Error('Non riesco a leggere lo stato di git in questa cartella.')
  const parts = r.stdout.split('\0')
  const out: string[] = []
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i] as string
    if (!entry) continue
    // nelle rinomine la voce successiva è il nome di partenza
    if (/[RC]/.test(entry.slice(0, 2))) i++
    const file = entry.slice(3)
    const local = file.startsWith(prefix) ? file.slice(prefix.length) : file
    if (!PLANNING_FILES.test(local)) out.push(local)
  }
  return out
}

function slug(text: string): string {
  const out = text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '')
  return out || 'lavoro'
}

export async function executionInfo(input: unknown, id: unknown): Promise<ExecutionInfo> {
  const folder = await workFolder(input)
  const session = await currentSession(folder, id)
  const isGit = await isGitFolder(folder)
  return {
    isGit,
    branch: isGit ? await currentBranch(folder) : '',
    suggestedBranch: `planning/${slug(session.requirements.functional.split('\n')[0] ?? '')}`,
    dirty: isGit && !session.execution.startedAt ? (await dirtyFiles(folder)).slice(0, 100) : [],
    claude: await claudeExecState(),
  }
}

/** Controlla la cartella, crea il ramo se richiesto e segna l'avvio. */
export async function startExecution(input: unknown, id: unknown, branch: unknown): Promise<PlanningSession> {
  const folder = await workFolder(input)
  const { done } = beginRun(randomUUID(), folder, String(id), true)
  try {
    const session = await currentSession(folder, id)
    if (session.execution.startedAt) return session
    let name = ''
    let base: string | null = null
    // Claude Code scrive i file: serve una cartella git per controllare cosa cambia.
    if (defaultEngine() === 'claude-code') {
      if (!(await isGitFolder(folder)))
        throw new Error(
          'Claude Code si può usare solo in una cartella con git: serve per controllare cosa ha cambiato.',
        )
      if (!(await claudeExecState()).installed)
        throw new Error('Claude Code non risulta installato come eseguibile nativo («claude.exe»).')
    }
    if (await isGitFolder(folder)) {
      const dirty = await dirtyFiles(folder)
      if (dirty.length)
        throw new Error(
          `Ci sono modifiche non committate (${dirty.slice(0, 3).join(', ')}${dirty.length > 3 ? '…' : ''}): fai un commit o uno stash prima di avviare.`,
        )
      const head = await git(folder, ['rev-parse', '--verify', '-q', 'HEAD'])
      base = head.code === 0 ? head.stdout.trim() : null
      const wanted = typeof branch === 'string' ? branch.trim() : ''
      if (wanted) {
        const problem = validateBranchName(wanted)
        if (problem) throw new Error(problem)
        const r = await git(folder, ['switch', '-c', wanted])
        if (r.code !== 0)
          throw new Error(
            /already exists/.test(r.stderr)
              ? `Il ramo «${wanted}» esiste già: scegli un altro nome.`
              : `Non riesco a creare il ramo: ${r.stderr.trim().slice(0, 200)}`,
          )
      }
      name = await currentBranch(folder)
    }
    return await change(folder, id, (s) => ({
      ...s,
      execution: { startedAt: new Date().toISOString() },
      git: { branch: name || null, baseCommit: base },
    }))
  } finally {
    done()
  }
}

export async function setPauseEachTask(input: unknown, id: unknown, value: unknown) {
  return change(await workFolder(input), id, (s) => ({
    ...s,
    settings: { ...s.settings, pauseEachTask: value === true },
  }))
}

/** Stato del task nella sessione e casella corrispondente in TODO.md. */
async function setTask(
  folder: string,
  id: unknown,
  index: number,
  status: TaskStatus,
  patch: { result?: string; files?: string[]; checks?: CheckResult[] } = {},
): Promise<PlanningSession> {
  const session = await change(folder, id, (s) => ({
    ...s,
    tasks: s.tasks.map((t, i) => (i === index ? { ...t, ...patch, status } : t)),
  }))
  const todo = await readRootDoc(folder, 'TODO', session.dir)
  if (todo !== null && sameTasks(todo, session.tasks))
    await writeRootDoc(folder, 'TODO', setTaskMark(todo, index, status), null, session.dir)
  return session
}

export async function addBugs(folder: string, id: unknown, bugs: Bug[]): Promise<void> {
  if (!bugs.length) return
  const { dir } = await requireSession(folder, id)
  const before = (await readRootDoc(folder, 'BUGS', dir)) ?? ''
  await writeRootDoc(folder, 'BUGS', appendBugs(before, bugs), null, dir)
}

export async function readBugs(input: unknown, id: unknown): Promise<string> {
  const folder = await workFolder(input)
  const { dir } = await requireSession(folder, id)
  return (await readRootDoc(folder, 'BUGS', dir)) ?? ''
}

async function askChanges(
  prompt: string,
  signal: AbortSignal,
  send: (preview: { file: string; code: string }) => void,
): Promise<unknown> {
  if (defaultEngine() !== 'api') {
    // LM Studio: nessuno streaming dei parametri, il task arriva tutto alla fine.
    const out = await unlessAborted(
      callToolWith(TASK_SYSTEM, prompt, TASK_TOOL, TASK_TOKENS, undefined, signal),
      signal,
    )
    return out.input
  }
  const { anthropic, model, userSystem } = await client()
  try {
    const stream = anthropic.messages.stream(
      {
        model,
        max_tokens: TASK_TOKENS,
        system: mergeSystem(userSystem, TASK_SYSTEM),
        tools: [TASK_TOOL],
        tool_choice: { type: 'tool', name: TASK_TOOL.name },
        messages: [{ role: 'user', content: prompt }],
      },
      { signal },
    )
    let raw = ''
    let sent = 0
    stream.on('inputJson', (delta) => {
      raw += delta
      if (Date.now() - sent < 120) return
      sent = Date.now()
      send(streamPreview(raw))
    })
    const message = await stream.finalMessage()
    recordUsage('planning', model, message.usage)
    if (raw) send(streamPreview(raw))
    if (message.stop_reason === 'max_tokens')
      throw new Blocked('La risposta è stata troncata: il task è troppo grande, dividilo in TODO.md.')
    const block = message.content.find((b) => b.type === 'tool_use')
    if (block?.type !== 'tool_use') throw new Error('L’AI non ha restituito un risultato: riprova.')
    return block.input
  } catch (error) {
    if (signal.aborted) throw new Error('Esecuzione interrotta.')
    if (error instanceof Blocked) throw error
    throw explain(error)
  }
}

const unix = (text: string) => text.replace(/\r\n?/g, '\n')

/** Trasforma le modifiche proposte in contenuti da scrivere, controllando ogni file. */
async function prepare(
  folder: string,
  result: TaskResult,
  files: PromptFile[],
  rules: AiRules,
): Promise<Write[]> {
  const sent = new Map(files.map((f) => [f.path, unix(f.content)]))
  const writes: Write[] = []
  for (const c of result.files) {
    const refusal = writeRefusal(c.path, rules.aiExclude)
    if (refusal) throw new Error(`Non posso modificare «${c.path}»: ${refusal}.`)
    const before = await readTarget(folder, c.path)
    const manifest = /(^|\/)package\.json$/i.test(c.path)
    const accept = (old: string | null, next: string) => {
      const refusal = manifest ? packageJsonRefusal(old, next) : null
      if (refusal) throw new Error(`In «${c.path}» ${refusal}`)
    }
    if (before === null) {
      if (c.action === 'edit' || c.action === 'delete') throw new Error(`«${c.path}» non esiste.`)
      accept(null, unix(c.content))
      writes.push({ path: c.path, before, after: Buffer.from(unix(c.content), 'utf-8') })
      continue
    }
    if (c.action === 'create') throw new Error(`«${c.path}» esiste già: usa «edit» o «write».`)
    const read = sent.get(c.path)
    if (read === undefined)
      throw new Error(`«${c.path}» non è tra i file che hai ricevuto: chiedilo con «needsFiles».`)
    const raw = before.toString('utf-8')
    if (raw.includes('�') || raw.includes('\0')) throw new Error(`«${c.path}» non è un testo UTF-8.`)
    const bom = raw.startsWith('﻿') ? '﻿' : ''
    const text = unix(raw.slice(bom.length))
    const cut = read.endsWith(TRUNCATED)
    if (cut ? !text.startsWith(read.slice(0, -TRUNCATED.length)) : text !== read)
      throw new Changed(`«${c.path}» è cambiato durante l’esecuzione.`)
    if (cut && c.action !== 'edit')
      throw new Error(`Di «${c.path}» hai ricevuto solo una parte: si può modificare solo con «edit».`)
    if (c.action === 'delete') {
      if (manifest) throw new Error(`«${c.path}» non si cancella.`)
      writes.push({ path: c.path, before, after: null })
      continue
    }
    const next = c.action === 'edit' ? applyEdits(c.path, text, c.edits) : unix(c.content)
    accept(text, next)
    const after = Buffer.from(bom + (raw.includes('\r\n') ? next.replace(/\n/g, '\r\n') : next), 'utf-8')
    if (!after.equals(before)) writes.push({ path: c.path, before, after })
  }
  return writes
}

const withoutSecrets = (text: string, rules: AiRules): string =>
  text
    .split('\n')
    .map((line) => (hasSecret('uscita', line, rules) ? '[riga omessa: possibile segreto]' : line))
    .join('\n')

type Send = (type: PlanningProgress['type'], text: string, file?: string) => void

/** Un task: sceglie i file, chiede le modifiche, le controlla (con un secondo tentativo) e le prepara. */
async function work(
  folder: string,
  session: PlanningSession,
  index: number,
  signal: AbortSignal,
  send: Send,
  /** Correzione dopo un controllo fallito: l'uscita del comando e i file da rileggere. */
  fix?: { failure: string; include: string[] },
): Promise<{ result: TaskResult; writes: Write[] }> {
  const rules = await rulesFor(folder)
  const plan = session.scenario === 'bugfix' ? '' : ((await readRootDoc(folder, 'PLAN', session.dir)) ?? '')
  const task = session.tasks[index] as PlanningSession['tasks'][number]
  refuseSecrets(
    [
      ['Requisiti', Object.values(session.requirements).join('\n')],
      ['Risposte ai dubbi', session.clarifications.map((q) => q.answer).join('\n')],
      ['PLAN.md', plan],
      ['TODO.md', `${task.title}\n${task.note}`],
    ],
    rules,
  )
  if (defaultEngine() === 'claude-code') {
    const failure = fix ? withoutSecrets(fix.failure, rules) : undefined
    try {
      return await claudeWork(
        folder,
        claudePrompt(taskText(session, index), failure, docRel(session.dir, 'PLAN')),
        rules,
        signal,
        send,
      )
    } catch (error) {
      if (error instanceof ClaudeBlocked) throw new Blocked(error.message)
      throw error
    }
  }
  send('status', 'Leggo la cartella…')
  const tree = await listTree(folder, rules)
  const allowed = new Set(tree)
  let wanted: string[] = []
  if (tree.length) {
    send('status', 'Scelgo i file da leggere…')
    const prompt = `${selectPrompt(session, tree, [])}\n\n${taskText(session, index)}`
    const { input } = await unlessAborted(
      callToolWith(TASK_SELECT_SYSTEM, prompt, SELECT_TOOL, 2000, undefined, signal),
      signal,
    )
    wanted = strings((input as { paths?: unknown })?.paths).slice(0, 20)
  }
  if (fix) wanted = [...new Set([...fix.include, ...wanted])]
  const failure = fix && withoutSecrets(fix.failure, rules)
  let retried = false
  let extended = false
  let error: string | undefined
  for (;;) {
    // CLAUDE.md va per ultimo se i limiti stringono: prima i file del task
    const { files } = await readFiles(folder, [...wanted, 'CLAUDE.md'], allowed, rules)
    if (signal.aborted) throw new Error('Esecuzione interrotta.')
    send('status', error ? 'Correggo le modifiche…' : 'Scrivo il codice…')
    const prompt = taskPrompt({
      session,
      index,
      tree,
      files: files.map((f) => ({ ...f, content: unix(f.content) })),
      plan,
      error,
      failure,
    })
    const raw = await askChanges(prompt, signal, (p) => send('code', p.code, p.file))
    try {
      const result = parseTaskResult(raw)
      const missing = result.needsFiles.filter((f) => allowed.has(f) && !wanted.includes(f))
      if (!result.files.length && missing.length && !extended) {
        extended = true
        // i file richiesti vanno per primi: i limiti di lettura non devono escluderli
        wanted = [...missing, ...wanted]
        continue
      }
      if (!result.files.length && result.needsFiles.length && !result.manual)
        throw new Blocked(`Mancano file che non posso leggere: ${result.needsFiles.join(', ')}.`)
      return { result, writes: await prepare(folder, result, files, rules) }
    } catch (e) {
      if (e instanceof Blocked || e instanceof Changed) throw e
      const message = e instanceof Error ? e.message : String(e)
      if (retried) throw new Blocked(`Le modifiche proposte non si possono applicare. ${message}`)
      retried = true
      error = message
    }
  }
}

async function assertBranch(folder: string, session: PlanningSession): Promise<void> {
  if (!session.execution.startedAt) throw new Error('Prima avvia l’esecuzione.')
  if (session.git.branch && (await currentBranch(folder)) !== session.git.branch)
    throw new Error(`L’esecuzione è sul ramo «${session.git.branch}»: torna lì prima di continuare.`)
}

async function assertAiAllowed(folder: string): Promise<void> {
  if (await touchesBlockedRepo(folder))
    throw new Error(
      'Questa cartella tocca una repo «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.',
    )
}

/** Mette in attesa di conferma i pacchetti chiesti da un task; restituisce quelli nuovi. */
async function requestPackages(folder: string, id: unknown, requests: PackageRequest[]): Promise<string[]> {
  if (!requests.length) return []
  const added: string[] = []
  await change(folder, id, (s) => {
    const installs = [...s.installs]
    let last = Math.max(0, ...installs.map((i) => Number(i.id.slice(1)) || 0))
    for (const r of requests) {
      if (installs.some((i) => i.name === r.name && i.status !== 'rejected')) continue
      installs.push({ id: `i${++last}`, ...r, status: 'pending' })
      added.push(r.name)
    }
    return { ...s, installs }
  })
  return added
}

const failed = (checks: CheckResult[]) => checks.find((c) => !c.ok)

const outputTo = (emit: (p: PlanningProgress) => void, runId: string) => (command: string, tail: string) => {
  if (!tail) emit({ runId, type: 'status', text: `Eseguo ${command}…` })
  emit({ runId, type: 'code', text: tail, file: command })
}

/** Dopo le scritture: pacchetti da confermare, altrimenti i controlli approvati. */
async function afterWrites(
  folder: string,
  id: unknown,
  index: number,
  outcome: TaskOutcome,
  packages: string[],
  signal: AbortSignal,
  output: (command: string, tail: string) => void,
): Promise<TaskOutcome> {
  if (packages.length)
    return { ...outcome, status: 'installs', message: `Pacchetti da confermare: ${packages.join(', ')}.` }
  const task = outcome.session.tasks[index]
  const approved = outcome.session.settings.checks
  if (!task?.files.length || !approved.length) return outcome
  const checks = await runChecks(folder, approved, signal, output)
  const session = await setTask(folder, id, index, task.status, { checks })
  const bad = failed(checks)
  if (!bad) return { ...outcome, session }
  await addBugs(folder, id, [
    {
      description: `Controllo «${bad.name}» fallito dopo il task «${task.title}»`,
      file: '',
      severity: 'alta',
    },
  ])
  return { session, status: 'checks', message: `Il controllo «${bad.name}» è fallito.` }
}

const summary = (result: TaskResult) =>
  [result.summary, result.manual && `Da fare a mano: ${result.manual}`].filter(Boolean).join('\n')

/** Esegue il prossimo task da fare. */
export async function runTask(
  input: unknown,
  id: unknown,
  runId: unknown,
  emit: (progress: PlanningProgress) => void,
): Promise<TaskOutcome> {
  const folder = await workFolder(input)
  const run = String(runId ?? '').slice(0, 64)
  const { abort, done } = beginRun(run, folder, String(id), true)
  try {
    await assertAiAllowed(folder)
    const session = await currentSession(folder, id)
    await assertBranch(folder, session)
    if (session.tasks.some((t) => t.status === 'running'))
      throw new Error('C’è un task rimasto a metà: decidi prima cosa farne.')
    const index = session.tasks.findIndex((t) => t.status === 'todo')
    const task = session.tasks[index]
    if (!task) throw new Error('Non ci sono altri task da fare.')
    const todo = await readRootDoc(folder, 'TODO', session.dir)
    if (todo === null || !sameTasks(todo, session.tasks))
      throw new Error('TODO.md è cambiato o non c’è più: usa «Rileggi i task da TODO.md».')

    await dropWrites(folder, session.id, task.id)
    if (/\(manuale\)/i.test(task.title)) {
      const text = task.note || 'Da fare a mano.'
      const next = await setTask(folder, id, index, 'manual', { result: text, files: [], checks: [] })
      return { session: next, status: 'manual', message: text }
    }

    const started = await setTask(folder, id, index, 'running', { result: '', files: [], checks: [] })
    let outcome: TaskOutcome
    let packages: string[]
    try {
      const { result, writes } = await work(folder, started, index, abort.signal, (type, text, file) =>
        emit({ runId: run, type, text, file }),
      )
      if (abort.signal.aborted) throw new Error('Esecuzione interrotta.')
      // la sessione dev'essere ancora questa prima di toccare i file
      await currentSession(folder, id)
      emit({ runId: run, type: 'status', text: 'Scrivo i file…' })
      await applyWrites(folder, session.id, task.id, writes, [], defaultEngine() === 'claude-code')
      await addBugs(folder, id, result.bugs)
      packages = await requestPackages(folder, id, result.packages)
      const status = result.manual ? 'manual' : 'done'
      const message = summary(result)
      const next = await setTask(folder, id, index, status, {
        result: message,
        files: writes.map((w) => w.path),
      })
      outcome = { session: next, status, message }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      // se qualcosa può essere già stato scritto il task resta «a metà»: decide l'utente
      if ((await savedWrites(folder, session.id, task.id)).length) throw error
      const next = await setTask(folder, id, index, 'todo', { result: message })
      if (!(error instanceof Blocked)) throw error
      await addBugs(folder, id, [
        { description: `Task «${task.title}» bloccato: ${message}`, file: '', severity: 'bloccante' },
      ])
      return { session: next, status: 'blocked', message }
    }
    return await afterWrites(folder, id, index, outcome, packages, abort.signal, outputTo(emit, run))
  } finally {
    done()
  }
}

/** L'ultimo task affrontato: l'unico che si può annullare, ricontrollare o correggere. */
function lastTask(session: PlanningSession, taskId: unknown) {
  const found = findTask(session, taskId)
  if (found.task.status === 'todo' || session.tasks.slice(found.index + 1).some((t) => t.status !== 'todo'))
    throw new Error('Si può agire solo sull’ultimo task affrontato.')
  return found
}

export async function scriptsInfo(input: unknown, id: unknown): Promise<ScriptsInfo> {
  const folder = await workFolder(input)
  const session = await currentSession(folder, id)
  const project = await readProject(folder)
  if (!project) return { pm: '', scripts: [], installCommands: {} }
  const root = await isWorkspaceRoot(folder, project)
  return {
    pm: project.pm.pm,
    scripts: scriptSignatures(project.pkg).map((s) => {
      const approval = session.settings.checks.find((c) => c.name === s.name)
      return {
        ...s,
        approved: approval?.signature === s.signature,
        changed: !!approval && approval.signature !== s.signature,
      }
    }),
    installCommands: Object.fromEntries(
      session.installs
        .filter((i) => i.status === 'pending')
        .map((i) => [i.id, `${project.pm.pm} ${installArgs(project.pm, i, root).join(' ')}`]),
    ),
  }
}

/** Approva gli script scelti: solo con il comando che l'utente ha effettivamente visto. */
export async function setChecks(input: unknown, id: unknown, raw: unknown): Promise<PlanningSession> {
  const folder = await workFolder(input)
  await currentSession(folder, id)
  const project = await readProject(folder)
  const current = project ? scriptSignatures(project.pkg) : []
  const chosen: ApprovedScript[] = (Array.isArray(raw) ? raw : []).slice(0, 10).map((c) => {
    const found = current.find((s) => s.name === c?.name)
    if (!found || found.signature !== c?.signature)
      throw new Error('Il package.json è cambiato: ricontrolla gli script prima di approvarli.')
    return found
  })
  return change(folder, id, (s) => ({ ...s, settings: { ...s.settings, checks: chosen } }))
}

/** Rilancia i controlli approvati, per un task (che ne conserva l'esito) o solo per provarli. */
export async function checkNow(
  input: unknown,
  id: unknown,
  taskId: unknown,
  runId: unknown,
  emit: (progress: PlanningProgress) => void,
): Promise<CheckRun> {
  const folder = await workFolder(input)
  const run = String(runId ?? '').slice(0, 64)
  const { abort, done } = beginRun(run, folder, String(id), true)
  try {
    const session = await currentSession(folder, id)
    if (!session.settings.checks.length) throw new Error('Non hai approvato nessuno script.')
    const found = taskId ? lastTask(session, taskId) : null
    if (found) await assertBranch(folder, session)
    const checks = await runChecks(folder, session.settings.checks, abort.signal, outputTo(emit, run))
    return {
      session: found ? await setTask(folder, id, found.index, found.task.status, { checks }) : session,
      checks,
    }
  } finally {
    done()
  }
}

/** Chiede all'AI di correggere il task il cui controllo è fallito. */
export async function fixTask(
  input: unknown,
  id: unknown,
  taskId: unknown,
  runId: unknown,
  emit: (progress: PlanningProgress) => void,
): Promise<TaskOutcome> {
  const folder = await workFolder(input)
  const run = String(runId ?? '').slice(0, 64)
  const { abort, done } = beginRun(run, folder, String(id), true)
  try {
    await assertAiAllowed(folder)
    const session = await currentSession(folder, id)
    await assertBranch(folder, session)
    const { index, task } = lastTask(session, taskId)
    const bad = failed(task.checks)
    if (!bad || task.status === 'running') throw new Error('Per questo task non ci sono controlli falliti.')
    const previous = await savedWrites(folder, session.id, task.id)
    const started = await setTask(folder, id, index, 'running')
    let writing = false
    let outcome: TaskOutcome
    let packages: string[]
    try {
      const { result, writes } = await work(
        folder,
        started,
        index,
        abort.signal,
        (type, text, file) => emit({ runId: run, type, text, file }),
        { failure: `Comando: ${bad.name}\n${bad.output}`, include: task.files },
      )
      if (abort.signal.aborted) throw new Error('Esecuzione interrotta.')
      await currentSession(folder, id)
      writing = writes.length > 0
      await applyWrites(folder, session.id, task.id, writes, previous, defaultEngine() === 'claude-code')
      await addBugs(folder, id, result.bugs)
      packages = await requestPackages(folder, id, result.packages)
      const status = result.manual ? 'manual' : task.status
      const message = `${task.result}\nCorrezione: ${summary(result)}`.trim()
      const files = (await savedWrites(folder, session.id, task.id)).map((w) => w.path)
      // senza nuove modifiche l'esito del controllo resta quello di prima
      const next = await setTask(folder, id, index, status, {
        result: message,
        files,
        checks: writes.length ? [] : task.checks,
      })
      outcome = { session: next, status: status === 'manual' ? 'manual' : 'done', message: summary(result) }
      if (!writes.length && !packages.length) return outcome
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (writing) throw error
      const next = await setTask(folder, id, index, task.status)
      if (!(error instanceof Blocked)) throw error
      return { session: next, status: 'blocked', message }
    }
    return await afterWrites(folder, id, index, outcome, packages, abort.signal, outputTo(emit, run))
  } finally {
    done()
  }
}

/** Installa un pacchetto confermato dall'utente. */
export async function install(
  input: unknown,
  id: unknown,
  installId: unknown,
  runId: unknown,
  emit: (progress: PlanningProgress) => void,
): Promise<InstallResult> {
  const folder = await workFolder(input)
  const run = String(runId ?? '').slice(0, 64)
  const { abort, done } = beginRun(run, folder, String(id), true)
  try {
    const session = await currentSession(folder, id)
    await assertBranch(folder, session)
    const request = session.installs.find((i) => i.id === installId && i.status === 'pending')
    if (!request) throw new Error('Questa installazione non è più in attesa.')
    const out = await runInstall(folder, request, abort.signal, outputTo(emit, run))
    if (!out.ok) {
      await addBugs(folder, id, [
        { description: `Installazione di «${request.name}» fallita`, file: 'package.json', severity: 'alta' },
      ])
      return { session, ok: false, message: out.output }
    }
    const next = await change(folder, id, (s) => ({
      ...s,
      installs: s.installs.map((i) => (i.id === request.id ? { ...i, status: 'installed' as const } : i)),
    }))
    return { session: next, ok: true, message: `Installato ${request.name}.` }
  } finally {
    done()
  }
}

export async function rejectInstall(input: unknown, id: unknown, installId: unknown) {
  const folder = await workFolder(input)
  await currentSession(folder, id)
  return change(folder, id, (s) => ({
    ...s,
    installs: s.installs.map((i) =>
      i.id === installId && i.status === 'pending' ? { ...i, status: 'rejected' as const } : i,
    ),
  }))
}

function findTask(session: PlanningSession, taskId: unknown) {
  const index = session.tasks.findIndex((t) => t.id === taskId)
  const task = session.tasks[index]
  if (!task) throw new Error('Task non trovato.')
  return { index, task }
}

/** Decisioni dell'utente: «done» = fatto (o tengo le modifiche), «skip» = lo faccio io. */
export async function markTask(input: unknown, id: unknown, taskId: unknown, action: unknown) {
  const folder = await workFolder(input)
  const { done } = beginRun(randomUUID(), folder, String(id), true)
  try {
    const session = await currentSession(folder, id)
    const { index, task } = findTask(session, taskId)
    if (action === 'done' && (task.status === 'manual' || task.status === 'running'))
      return await setTask(folder, id, index, 'done', {
        files: (await savedWrites(folder, session.id, task.id)).map((w) => w.path),
      })
    if (action === 'skip' && task.status === 'todo' && session.execution.startedAt)
      return await setTask(folder, id, index, 'manual', { result: 'Lasciato all’utente.' })
    throw new Error('Azione non disponibile per questo task.')
  } finally {
    done()
  }
}

/** Annulla un task: solo l'ultimo affrontato, perché i successivi partono da quello che ha scritto. */
export async function restoreTask(
  input: unknown,
  id: unknown,
  taskId: unknown,
  force: unknown,
): Promise<RestoreResult> {
  const folder = await workFolder(input)
  const { done } = beginRun(randomUUID(), folder, String(id), true)
  try {
    const session = await currentSession(folder, id)
    const { index, task } = lastTask(session, taskId)
    const writes = await savedWrites(folder, session.id, task.id)
    const conflicts = await revertWrites(folder, writes, force === true)
    if (conflicts.length) return { session, conflicts }
    await dropWrites(folder, session.id, task.id)
    return {
      session: await setTask(folder, id, index, 'todo', { result: '', files: [], checks: [] }),
      conflicts: [],
    }
  } finally {
    done()
  }
}

export async function taskDiff(input: unknown, id: unknown, taskId: unknown): Promise<TaskDiff[]> {
  const folder = await workFolder(input)
  const session = await currentSession(folder, id)
  const { task } = findTask(session, taskId)
  return (await savedWrites(folder, session.id, task.id)).map(toDiff)
}

/** Dopo modifiche a mano a TODO.md: la lista dei task torna quella del file. */
export async function reloadTasks(input: unknown, id: unknown): Promise<PlanningSession> {
  const folder = await workFolder(input)
  const { done } = beginRun(randomUUID(), folder, String(id), true)
  try {
    const session = await currentSession(folder, id)
    const todo = await readRootDoc(folder, 'TODO', session.dir)
    const found = todo === null ? [] : parseTodo(todo)
    if (!found.length) throw new Error('In TODO.md non ci sono task nel formato «- [ ] titolo».')
    return await change(folder, id, (s) => {
      if (s.tasks.some((t) => t.status === 'running'))
        throw new Error('C’è un task rimasto a metà: decidi prima cosa farne.')
      const known = [...s.tasks]
      // gli id nuovi non devono riusare le copie salvate di altri task
      let last = Math.max(0, ...s.tasks.map((t) => Number(t.id.replace(/\D/g, '')) || 0))
      return {
        ...s,
        tasks: found.map((t) => {
          const i = known.findIndex((k) => k.title === t.title)
          const old = i < 0 ? undefined : known.splice(i, 1)[0]
          return {
            ...t,
            id: old?.id ?? `t${++last}`,
            status: t.status === 'running' ? ('todo' as const) : t.status,
            files: old?.files ?? [],
            result: old?.result ?? '',
          }
        }),
      }
    })
  } finally {
    done()
  }
}
