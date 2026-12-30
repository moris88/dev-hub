import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { GitRepo } from '@shared/git'
import { COMMIT_TYPES, validateConventional } from '@shared/git-commit'
import {
  buildCommitPrompt,
  COMMIT_MAX_TOKENS,
  COMMIT_SYSTEM,
  type CommitAiPreview,
  type CommitSuggestion,
  composeMessage,
  inferCommitStyle,
  parseSplit,
} from '@shared/git-commit-prompt'
import { commitAiExclude, estimateTokens, type PreparedDiff, prepareDiff, toSummary } from '@shared/git-diff'
import { localDiffBudget } from '@shared/lmstudio'
import { callToolWith } from './ai-engine-call'
import { defaultEngine } from './ai-engine-default'
import { aiLog } from './ai-log'
import { getStorage } from './app-config'
import { runGit, runGitOk } from './git-run'
import { localContextTokens } from './lmstudio'

const str = (description: string) => ({ type: 'string', description })

const COMMIT_TOOL = {
  name: 'submit_commit_message',
  description: 'Consegna il messaggio di commit per le modifiche in stage.',
  input_schema: {
    type: 'object' as const,
    properties: {
      type: {
        type: 'string',
        enum: [...COMMIT_TYPES],
        description: 'Tipo Conventional Commits',
      },
      scope: {
        type: ['string', 'null'],
        description: 'Ambito breve (es. git, ui), null se non serve',
      },
      subject: str(
        'Descrizione della prima riga, senza tipo né ambito, senza punto finale, al massimo 60 caratteri',
      ),
      body: str('Corpo opzionale (perché della modifica), vuoto se non serve'),
      breaking: {
        type: 'boolean',
        description: 'Vero solo se è una modifica incompatibile',
      },
      notes: str(
        'Osservazioni brevi per chi committa (cose poco chiare, test mancanti); vuoto se non servono',
      ),
      split: {
        type: 'array',
        description:
          'Commit atomici suggeriti se le modifiche mescolano argomenti indipendenti; altrimenti vuoto',
        items: {
          type: 'object',
          properties: {
            files: {
              type: 'array',
              items: { type: 'string' },
              description: 'Percorsi del gruppo, come nell’elenco',
            },
            message: str('Messaggio completo (prima riga in Conventional Commits)'),
            reason: str('Perché va separato'),
          },
          required: ['files', 'message', 'reason'],
        },
      },
    },
    required: ['type', 'scope', 'subject', 'body', 'breaking', 'notes', 'split'],
  },
}

const MAX_PATCH_BYTES = 8 * 1024 * 1024
const RULE_FILES = ['CONTRIBUTING.md', 'CLAUDE.md', '.github/CONTRIBUTING.md']
const COMMITLINT_FILES = [
  'commitlint.config.js',
  'commitlint.config.cjs',
  'commitlint.config.mjs',
  'commitlint.config.ts',
  '.commitlintrc',
  '.commitlintrc.json',
  '.commitlintrc.yml',
  '.commitlintrc.yaml',
]

async function readText(file: string, max: number): Promise<string | null> {
  try {
    const stat = await fs.stat(file)
    if (!stat.isFile() || stat.size > 512 * 1024) return null
    return (await fs.readFile(file, 'utf-8')).slice(0, max)
  } catch {
    return null
  }
}

/** Regole sui commit scritte nella repo (solo le righe che parlano di commit) e note dell'utente. */
export async function collectRules(repo: GitRepo): Promise<{ rules: string[]; from: string[] }> {
  const rules: string[] = []
  const from: string[] = []
  if (repo.commitInstructions.trim())
    rules.push(`Istruzioni dell'utente per questa repo:\n${repo.commitInstructions.trim()}`)
  for (const name of COMMITLINT_FILES) {
    const text = await readText(path.join(repo.path, name), 1500)
    if (text) {
      rules.push(`Configurazione commitlint (${name}):\n${text}`)
      from.push(name)
      break
    }
  }
  for (const name of RULE_FILES) {
    const text = await readText(path.join(repo.path, name), 60_000)
    if (!text) continue
    const lines = text
      .split('\n')
      .filter((l) => /commit|conventional|messagg/i.test(l))
      .slice(0, 20)
    if (lines.length) {
      rules.push(`Dal file ${name} della repo (righe sui commit):\n${lines.join('\n').slice(0, 1500)}`)
      from.push(name)
    }
  }
  return { rules, from }
}

export async function recentMessages(cwd: string): Promise<string[]> {
  const result = await runGit(cwd, ['log', '-n', '30', '--no-merges', '--format=%B%x1e'], {
    timeoutMs: 15_000,
  })
  if (result.code !== 0) return []
  return result.stdout
    .split('\x1e')
    .map((m) => m.trim())
    .filter(Boolean)
}

/** Margine per il secondo tentativo (con l'elenco dei problemi) e per gli scarti del conteggio. */
const FIT_MARGIN_TOKENS = 400
/** Sotto questa dimensione il diff non ha più senso: meglio chiedere di aumentare il contesto. */
const MIN_DIFF_TOKENS = 500

/**
 * Prepara il diff per il commit. Con un motore locale misura il prompt reale (istruzioni, regole, stile e
 * diff) più la risposta, e riduce il diff finché tutto sta nel contesto: anteprima e invio usano lo stesso numero.
 */
async function prepare(repo: GitRepo, excludePaths: string[]): Promise<PreparedDiff> {
  if (repo.aiBlocked)
    throw new Error('Questa repo è segnata come «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.')
  const result = await runGitOk(
    repo.path,
    ['diff', '--cached', '-U3', '--no-color', '--no-ext-diff', '--no-textconv', '--submodule=short'],
    { timeoutMs: 30_000, maxOutput: MAX_PATCH_BYTES },
  )
  if (!result.stdout.trim()) throw new Error('Nessun file in stage: scegli cosa includere nel commit.')
  const context = await localContextTokens()
  let budget = context ? localDiffBudget(context) : undefined
  for (let attempt = 0; ; attempt++) {
    const prepared = prepareDiff(result.stdout, {
      aiExclude: repo.aiExclude,
      secretAllow: repo.secretAllow,
      excludePaths,
      extraExclude: commitAiExclude,
      maxTokens: budget,
    })
    if (prepared.included.length === 0)
      throw new Error(
        'Nessun file di codice in stage da inviare all’AI: il messaggio si genera dai file di codice (es. js, ts, html, py, java); gli altri file non vengono mai inviati.',
      )
    if (!context || budget === undefined) return prepared
    const { input } = await promptInput(repo, prepared)
    const total =
      estimateTokens(COMMIT_SYSTEM) +
      estimateTokens(buildCommitPrompt(input)) +
      COMMIT_MAX_TOKENS +
      FIT_MARGIN_TOKENS
    aiLog(
      'commit',
      `contesto ${context} token, prompt circa ${total - COMMIT_MAX_TOKENS - FIT_MARGIN_TOKENS} token con ${prepared.included.length} file (tentativo ${attempt + 1})`,
    )
    if (total <= context) return prepared
    const next = budget - (total - context) - 50
    if (attempt >= 5 || next < MIN_DIFF_TOKENS)
      throw new Error(
        `Il contesto del modello locale (${context} token) non basta per questo commit: aumentalo in Impostazioni → Intelligenza artificiale o escludi dei file.`,
      )
    budget = next
  }
}

/** Riepilogo di ciò che verrebbe inviato all'AI, senza inviare nulla. */
/** Ingresso per il prompt: lingua, stile, regole e file inviati (stessi dati per anteprima e invio). */
async function promptInput(repo: GitRepo, prepared: PreparedDiff) {
  const settings = await getStorage().readSettings()
  const style = inferCommitStyle(await recentMessages(repo.path))
  const { rules, from } = await collectRules(repo)
  return {
    input: {
      language: settings.git.commitLanguage,
      conventional: true,
      style,
      rules,
      files: prepared.included,
      omitted: prepared.excluded.map((e) => e.path),
      diff: prepared.text,
    },
    rulesFrom: from,
  }
}

/** Anteprima di ciò che parte: file, token stimati in ingresso e in risposta, contesto del motore locale. */
export async function previewCommitAi(repo: GitRepo, excludePaths: string[]): Promise<CommitAiPreview> {
  const prepared = await prepare(repo, excludePaths)
  const { input, rulesFrom } = await promptInput(repo, prepared)
  return {
    ...toSummary(prepared),
    rulesFrom,
    promptTokens: estimateTokens(COMMIT_SYSTEM) + estimateTokens(buildCommitPrompt(input)),
    outputTokens: COMMIT_MAX_TOKENS,
    engine: defaultEngine(),
    contextTokens: await localContextTokens(),
  }
}

/** Chiede all'AI un messaggio per le modifiche in stage; se non è conforme riprova una volta. */
export async function suggestCommitMessage(repo: GitRepo, excludePaths: string[]): Promise<CommitSuggestion> {
  const prepared = await prepare(repo, excludePaths)
  if (prepared.secrets.length)
    throw new Error(
      `Possibili segreti in: ${[...new Set(prepared.secrets.map((s) => s.path))].join(', ')}. Escludili dall’invio per continuare.`,
    )
  const { input } = await promptInput(repo, prepared)
  const ask = async (problems?: string[]) => {
    const { input: raw } = await callToolWith(
      COMMIT_SYSTEM,
      buildCommitPrompt({ ...input, problems }),
      COMMIT_TOOL,
      COMMIT_MAX_TOKENS,
    )
    return { raw, message: composeMessage(raw, true) }
  }
  aiLog('commit', `richiesta inviata al motore ${defaultEngine()}`)
  let { raw, message } = await ask()
  let check = validateConventional(message)
  aiLog(
    'commit',
    check.ok
      ? 'messaggio conforme'
      : `messaggio non conforme: ${check.problems.length} problemi, nuovo tentativo`,
  )
  if (!check.ok) {
    const retry = await ask(check.problems)
    raw = retry.raw
    message = retry.message
    check = validateConventional(message)
  }
  if (!message.trim()) throw new Error('L’AI non ha proposto un messaggio: riprova.')
  const known = new Set(prepared.included.map((f) => f.path))
  const split = parseSplit(raw, true)
    .map((g) => ({ ...g, files: g.files.filter((f) => known.has(f)) }))
    .filter((g) => g.files.length > 0)
  const notes =
    typeof (raw as { notes?: unknown })?.notes === 'string' ? (raw as { notes: string }).notes.trim() : ''
  return {
    message,
    notes,
    split: split.length >= 2 ? split : [],
    warnings: check.ok ? [] : check.problems,
    sent: { files: prepared.included.length, tokens: prepared.tokens },
  }
}
