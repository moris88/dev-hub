import { promises as fs } from 'node:fs'
import { createPrivacySession } from '@shared/email/redact'
import type { GitRepo } from '@shared/git'
import { checkWorkflow, isWorkflowName, MAX_WORKFLOW_BYTES, parseLog, parseRunId } from '@shared/git-actions'
import {
  buildDiagnosisPrompt,
  buildWorkflowPrompt,
  DIAGNOSIS_SYSTEM,
  type Diagnosis,
  type ExplainPreview,
  type JobDiagnosisRecord,
  logExcerpt,
  MAX_AI_REQUEST,
  maskSecrets,
  normalizeDiagnosisRecord,
  parseDiagnosis,
  parseWorkflowAnswer,
  WORKFLOW_SYSTEM,
  type WorkflowDraft,
} from '@shared/git-actions-ai'
import { summarizePackageJson } from '@shared/git-claude'
import { excludeReason } from '@shared/git-diff'
import { callToolWith } from './ai-engine-call'
import { getStorage } from './app-config'
import { findRepo, repoPath } from './git'
import { workflowRead } from './git-actions'
import { readPlainFile } from './git-env'
import { githubContext } from './git-github'
import { runGit } from './git-run'
import * as api from './github'

const TREE_MAX = 200
/** Il lockfile alla radice serve solo di nome: dice quale gestore di pacchetti usare. */
const ROOT_LOCK = /^(pnpm-lock\.yaml|package-lock\.json|yarn\.lock)$/
const str = (description: string) => ({ type: 'string', description })

const WORKFLOW_TOOL = {
  name: 'submit_workflow',
  description: 'Consegna il workflow intero.',
  input_schema: {
    type: 'object' as const,
    properties: {
      content: str('File YAML completo, senza recinti di codice'),
      notes: str('Segreti da creare, assunzioni o cose da verificare; vuoto se non servono'),
    },
    required: ['content', 'notes'],
  },
}

const DIAGNOSIS_TOOL = {
  name: 'submit_job_diagnosis',
  description: 'Consegna la diagnosi del job.',
  input_schema: {
    type: 'object' as const,
    properties: {
      summary: str('Una o due frasi: cosa è andato storto'),
      cause: str('La causa, citando le righe del log che la mostrano'),
      fix: str('Passi concreti per risolvere, con l’eventuale modifica al workflow o al codice'),
    },
    required: ['summary', 'cause', 'fix'],
  },
}

function assertAi(repo: GitRepo): void {
  if (repo.aiBlocked)
    throw new Error('Questa repo è segnata come «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.')
}

const hasSecret = (text: string) => maskSecrets(text.split('\n')).omitted > 0

/** Nomi dei file e package.json ridotto: niente contenuti del codice. */
async function projectContext(repo: GitRepo): Promise<{ tree: string[]; packageJson: string }> {
  const root = await fs.realpath(await repoPath(repo.id))
  const ls = await runGit(root, ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    timeoutMs: 20_000,
  })
  const tree = (ls.code === 0 ? ls.stdout.split('\0').filter(Boolean) : [])
    .filter((p) => !excludeReason(p, repo.aiExclude ?? []) || ROOT_LOCK.test(p))
    .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b))
    .slice(0, TREE_MAX)
  let packageJson = ''
  if (tree.includes('package.json')) {
    const text = await readPlainFile(root, 'package.json', 512 * 1024).catch(() => null)
    if (text) {
      const summary = summarizePackageJson(text)
      if (!hasSecret(summary)) packageJson = summary.slice(0, 6000)
    }
  }
  return { tree, packageJson }
}

/** Scrive o modifica un workflow. Non salva niente: il testo torna all'editor. */
export async function workflowGenerate(id: string, raw: unknown): Promise<WorkflowDraft> {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const request = typeof o.request === 'string' ? o.request.trim().slice(0, MAX_AI_REQUEST) : ''
  if (!request) throw new Error('Descrivi cosa deve fare il workflow.')
  if (!isWorkflowName(o.file)) throw new Error('Il nome deve essere semplice e finire con .yml o .yaml.')
  const existing = typeof o.existing === 'string' ? o.existing : ''
  if (existing.length > MAX_WORKFLOW_BYTES / 8) throw new Error('Il workflow è troppo lungo per l’AI.')
  const repo = await findRepo(id)
  assertAi(repo)
  if (hasSecret(existing) || hasSecret(request))
    throw new Error(
      // biome-ignore lint/suspicious/noTemplateCurlyInString: è la sintassi di GitHub Actions
      'Nel testo c’è un possibile segreto: sostituiscilo con ${{ secrets.NOME }} prima di inviarlo.',
    )
  const settings = await getStorage().readSettings()
  const prompt = buildWorkflowPrompt({
    request,
    file: o.file,
    existing,
    ...(await projectContext(repo)),
    language: settings.git.commitLanguage,
  })
  const ask = async (text: string) => {
    const { input } = await callToolWith(WORKFLOW_SYSTEM, text, WORKFLOW_TOOL, 6000)
    const out = parseWorkflowAnswer(input)
    if (!out.content) throw new Error('L’AI non ha restituito il workflow: riprova.')
    return { ...out, issues: checkWorkflow(out.content) }
  }
  const first = await ask(prompt)
  const errors = first.issues.filter((i) => i.severity === 'error')
  if (!errors.length) return first
  // un solo secondo tentativo, dicendo cosa non va
  return ask(
    `${prompt}\n\nIl tentativo precedente non è valido:\n${errors.map((e) => `- ${e.message}`).join('\n')}\n<workflow>\n${first.content}</workflow>\nCorreggilo.`,
  )
}

async function buildExplain(id: string, raw: unknown) {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const runId = parseRunId(o.runId)
  const jobId = parseRunId(o.jobId)
  const { repo, gh } = await githubContext(id)
  assertAi(repo)
  const job = (await api.listJobs(gh, runId)).find((j) => j.id === jobId)
  if (!job) throw new Error('Job non trovato: aggiorna l’elenco.')
  const log = await api.jobLog(gh, jobId)
  const excerpt = maskSecrets(logExcerpt(parseLog(log.text, log.cut).lines))
  let workflow = ''
  if (isWorkflowName(o.workflowFile)) {
    const text = await workflowRead(id, o.workflowFile).catch(() => null)
    if (text && text.length <= 20_000 && !hasSecret(text)) workflow = text
  }
  const privacy = createPrivacySession()
  const payload = privacy.redact(
    buildDiagnosisPrompt({
      job: job.name,
      conclusion: job.conclusion,
      steps: job.steps,
      workflow,
      log: excerpt.lines,
    }),
  )
  const preview: ExplainPreview = {
    payload,
    logLines: excerpt.lines.length,
    omitted: excerpt.omitted,
    workflowIncluded: !!workflow,
  }
  return { preview, privacy, target: { runId, jobId, jobName: job.name } }
}

/** Cosa partirebbe verso l'AI, senza chiamarla. */
export async function explainPreview(id: string, raw: unknown): Promise<ExplainPreview> {
  return (await buildExplain(id, raw)).preview
}

export async function explainJob(id: string, raw: unknown): Promise<Diagnosis> {
  const { preview, privacy, target } = await buildExplain(id, raw)
  const { input } = await callToolWith(DIAGNOSIS_SYSTEM, preview.payload, DIAGNOSIS_TOOL, 3000)
  const d = parseDiagnosis(input)
  if (!d.summary && !d.cause) throw new Error('L’AI non ha restituito una diagnosi: riprova.')
  const diagnosis: Diagnosis = {
    summary: privacy.restore(d.summary),
    cause: privacy.restore(d.cause),
    fix: privacy.restore(d.fix),
  }
  // salvata per rivederla: sostituisce la diagnosi precedente dello stesso job
  await getStorage().saveJobDiagnosis(
    normalizeDiagnosisRecord({ ...diagnosis, ...target, repoId: id, createdAt: new Date().toISOString() }),
  )
  return diagnosis
}

/** La diagnosi già salvata per il job, senza richiamare l'AI; null se non c'è o è di un'altra repo. */
export async function savedDiagnosis(id: string, rawJobId: unknown): Promise<JobDiagnosisRecord | null> {
  const found = await getStorage().getJobDiagnosis(parseRunId(rawJobId))
  return found && found.repoId === id ? found : null
}
