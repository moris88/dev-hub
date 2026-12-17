import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { GitRepo } from '@shared/git'
import { COMMIT_TYPES, validateConventional } from '@shared/git-commit'
import {
  buildCommitPrompt,
  COMMIT_SYSTEM,
  type CommitAiPreview,
  type CommitSuggestion,
  composeMessage,
  inferCommitStyle,
  parseSplit,
} from '@shared/git-commit-prompt'
import { commitAiExclude, type PreparedDiff, prepareDiff, toSummary } from '@shared/git-diff'
import { callToolWith } from './ai-engine-call'
import { getStorage } from './app-config'
import { runGit, runGitOk } from './git-run'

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

async function prepare(repo: GitRepo, excludePaths: string[]): Promise<PreparedDiff> {
  if (repo.aiBlocked)
    throw new Error('Questa repo è segnata come «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.')
  const result = await runGitOk(
    repo.path,
    ['diff', '--cached', '-U3', '--no-color', '--no-ext-diff', '--no-textconv', '--submodule=short'],
    { timeoutMs: 30_000, maxOutput: MAX_PATCH_BYTES },
  )
  if (!result.stdout.trim()) throw new Error('Nessun file in stage: scegli cosa includere nel commit.')
  const prepared = prepareDiff(result.stdout, {
    aiExclude: repo.aiExclude,
    secretAllow: repo.secretAllow,
    excludePaths,
    extraExclude: commitAiExclude,
  })
  if (prepared.included.length === 0)
    throw new Error(
      'Nessun file di codice in stage da inviare all’AI: il messaggio si genera dai file di codice (es. js, ts, html, py, java); gli altri file non vengono mai inviati.',
    )
  return prepared
}

/** Riepilogo di ciò che verrebbe inviato all'AI, senza inviare nulla. */
export async function previewCommitAi(repo: GitRepo, excludePaths: string[]): Promise<CommitAiPreview> {
  const prepared = await prepare(repo, excludePaths)
  const { from } = await collectRules(repo)
  return { ...toSummary(prepared), rulesFrom: from }
}

/** Chiede all'AI un messaggio per le modifiche in stage; se non è conforme riprova una volta. */
export async function suggestCommitMessage(repo: GitRepo, excludePaths: string[]): Promise<CommitSuggestion> {
  const prepared = await prepare(repo, excludePaths)
  if (prepared.secrets.length)
    throw new Error(
      `Possibili segreti in: ${[...new Set(prepared.secrets.map((s) => s.path))].join(', ')}. Escludili dall’invio per continuare.`,
    )
  const settings = await getStorage().readSettings()
  const style = inferCommitStyle(await recentMessages(repo.path))
  const { rules } = await collectRules(repo)
  const input = {
    language: settings.git.commitLanguage,
    conventional: true,
    style,
    rules,
    files: prepared.included,
    omitted: prepared.excluded.map((e) => e.path),
    diff: prepared.text,
  }
  const ask = async (problems?: string[]) => {
    const { input: raw } = await callToolWith(
      COMMIT_SYSTEM,
      buildCommitPrompt({ ...input, problems }),
      COMMIT_TOOL,
      3_000,
    )
    return { raw, message: composeMessage(raw, true) }
  }
  let { raw, message } = await ask()
  let check = validateConventional(message)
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
