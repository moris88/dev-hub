import { type AiEngine, parseAiEngine } from '@shared/ai-engine'
import { createPrivacySession, type RedactionSummary } from '@shared/email/redact'
import { excludeReason, scanSecrets, splitDiff } from '@shared/git-diff'
import {
  CHECK_TOOL,
  checkUserPrompt,
  DRAFT_TOOL,
  generateUserPrompt,
  IMPROVE_TOOL,
  improveUserPrompt,
  PROMPT_CHECK_SYSTEM,
  PROMPT_GEN_SYSTEM,
  PROMPT_IMPROVE_SYSTEM,
  PROMPT_QUESTIONS_SYSTEM,
  PROMPT_REGENERATE_SYSTEM,
  PROMPT_RUN_MAX_TOKENS,
  type PromptCheckResult,
  type PromptContextResult,
  type PromptContextSource,
  type PromptRunResult,
  type PromptStep,
  parseCheck,
  parseDraft,
  parseImproved,
  parseQuestions,
  QUESTIONS_TOOL,
  regenerateUserPrompt,
} from '@shared/prompt-ai'
import { isPromptKind, PROMPT_TEXT_MAX } from '@shared/prompts'
import { mergeSystem } from '@shared/system-prompt'
import type { PromptKind } from '@shared/types'
import { client, explain } from './ai'
import { callToolWith, textWith } from './ai-engine-call'
import { recordUsage } from './ai-usage'
import { getStorage } from './app-config'
import { runGitOk } from './git-run'

const GOAL_MAX = 4000
const ANSWER_MAX = 1000
const CONTEXT_MAX_CHARS = 20_000
const DIFF_CONTEXT_CHARS = 20_000

const obj = (raw: unknown): Record<string, unknown> =>
  raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}

function kindOf(raw: unknown): PromptKind {
  if (!isPromptKind(raw)) throw new Error('Tipo di prompt non valido.')
  return raw
}

function goalOf(raw: unknown): string {
  const goal = typeof raw === 'string' ? raw.trim() : ''
  if (!goal) throw new Error('Descrivi cosa vuoi ottenere dal prompt.')
  if (goal.length > GOAL_MAX) throw new Error(`Descrizione troppo lunga (massimo ${GOAL_MAX} caratteri).`)
  return goal
}

function textOf(raw: unknown, label: string, max: number): string {
  const text = typeof raw === 'string' ? raw : ''
  if (!text.trim()) throw new Error(`${label} è vuoto.`)
  if (text.length > max) throw new Error(`${label} è troppo lungo (massimo ${max} caratteri).`)
  return text
}

/** Dal tipo e dall'obiettivo: fino a tre domande, oppure direttamente il prompt se bastano. */
export async function promptGenerate(raw: unknown): Promise<PromptStep> {
  const kind = kindOf(obj(raw).kind)
  const goal = goalOf(obj(raw).goal)
  const engine = parseAiEngine(obj(raw).engine)
  const { input } = await callToolWith(
    engine,
    PROMPT_QUESTIONS_SYSTEM,
    generateUserPrompt({ kind, goal }),
    QUESTIONS_TOOL,
    1024,
  )
  const questions = parseQuestions(input)
  if (questions.length > 0) return { kind: 'questions', questions }
  return draft(kind, goal, [], engine)
}

/** Con le risposte alle domande, il prompt finale. */
export async function promptAnswer(raw: unknown): Promise<PromptStep> {
  const o = obj(raw)
  const kind = kindOf(o.kind)
  const goal = goalOf(o.goal)
  const questions = Array.isArray(o.questions) ? o.questions : []
  const answers = Array.isArray(o.answers) ? o.answers : []
  if (questions.length > 3 || questions.length !== answers.length)
    throw new Error('Domande e risposte non corrispondono.')
  const pairs = questions.map((q, i) => {
    const question = typeof q === 'string' ? q.trim().slice(0, 300) : ''
    const answer = typeof answers[i] === 'string' ? (answers[i] as string).trim() : ''
    if (answer.length > ANSWER_MAX)
      throw new Error(`Risposta troppo lunga (massimo ${ANSWER_MAX} caratteri).`)
    return { question, answer }
  })
  return draft(
    kind,
    goal,
    pairs.filter((p) => p.answer),
    parseAiEngine(o.engine),
  )
}

async function draft(
  kind: PromptKind,
  goal: string,
  answers: { question: string; answer: string }[],
  engine: AiEngine,
): Promise<PromptStep> {
  const { input } = await callToolWith(
    engine,
    PROMPT_GEN_SYSTEM,
    generateUserPrompt({ kind, goal, answers }),
    DRAFT_TOOL,
    PROMPT_RUN_MAX_TOKENS,
  )
  return { kind: 'draft', ...parseDraft(input) }
}

/** Migliora il testo secondo un'indicazione: restituisce la nuova versione, da applicare o scartare nel renderer. */
export async function promptImprove(raw: unknown): Promise<{ text: string; variables: string[] }> {
  const o = obj(raw)
  const text = textOf(o.text, 'Il prompt', PROMPT_TEXT_MAX)
  const feedback = typeof o.feedback === 'string' ? o.feedback.trim() : ''
  if (!feedback) throw new Error('Scrivi cosa cambiare nel prompt.')
  if (feedback.length > ANSWER_MAX)
    throw new Error(`Indicazione troppo lunga (massimo ${ANSWER_MAX} caratteri).`)
  const { input } = await callToolWith(
    parseAiEngine(o.engine),
    PROMPT_IMPROVE_SYSTEM,
    improveUserPrompt({ text, feedback }),
    IMPROVE_TOOL,
    PROMPT_RUN_MAX_TOKENS,
  )
  return parseImproved(input)
}

/** Controllo con AI: voto, giudizio e consigli; non cambia il prompt. */
export async function promptCheck(raw: unknown): Promise<PromptCheckResult> {
  const o = obj(raw)
  const text = textOf(o.text, 'Il prompt', PROMPT_TEXT_MAX)
  const { input } = await callToolWith(
    parseAiEngine(o.engine),
    PROMPT_CHECK_SYSTEM,
    checkUserPrompt({ kind: kindOf(o.kind), text }),
    CHECK_TOOL,
    2048,
  )
  return parseCheck(input)
}

/** Riscrive il prompt da capo (applicando gli eventuali consigli del controllo): proposta da applicare o scartare. */
export async function promptRegenerate(raw: unknown): Promise<{ text: string; variables: string[] }> {
  const o = obj(raw)
  const text = textOf(o.text, 'Il prompt', PROMPT_TEXT_MAX)
  const advice = (Array.isArray(o.advice) ? o.advice : [])
    .filter((a): a is string => typeof a === 'string' && a.trim() !== '')
    .map((a) => a.trim().slice(0, 800))
    .slice(0, 8)
  const { input } = await callToolWith(
    parseAiEngine(o.engine),
    PROMPT_REGENERATE_SYSTEM,
    regenerateUserPrompt({ kind: kindOf(o.kind), text, advice }),
    IMPROVE_TOOL,
    PROMPT_RUN_MAX_TOKENS,
  )
  return parseImproved(input)
}

/** Prova sul posto: il prompt compilato va al modello scelto nelle impostazioni (non si salva nulla). */
export async function promptRun(raw: unknown): Promise<PromptRunResult> {
  const text = textOf(obj(raw).text, 'Il prompt compilato', PROMPT_TEXT_MAX)
  const engine = parseAiEngine(obj(raw).engine)
  if (engine === 'claude-code') {
    const out = await textWith(engine, 'prompt', '', text, PROMPT_RUN_MAX_TOKENS)
    if (!out.text) throw new Error('Il modello non ha restituito alcuna risposta: riprova.')
    return { text: out.text, model: 'Claude Code', inputTokens: 0, outputTokens: 0 }
  }
  const { anthropic, model, userSystem } = await client()
  const system = mergeSystem(userSystem, undefined)
  try {
    const message = await anthropic.messages.create({
      model,
      max_tokens: PROMPT_RUN_MAX_TOKENS,
      ...(system ? { system } : {}),
      messages: [{ role: 'user', content: text }],
    })
    recordUsage('prompt', model, message.usage)
    if (message.stop_reason === 'max_tokens')
      throw new Error(
        'Risposta troncata: il prompt chiede una risposta più lunga del limite. Non è stato salvato nulla.',
      )
    const out = message.content
      .map((b) => (b.type === 'text' ? b.text : ''))
      .join('\n')
      .trim()
    if (!out) throw new Error('Il modello non ha restituito alcuna risposta: riprova.')
    return {
      text: out,
      model,
      inputTokens: message.usage.input_tokens,
      outputTokens: message.usage.output_tokens,
    }
  } catch (error) {
    throw explain(error)
  }
}

/** Testo da inserire in una variabile: oscurato come le email; i diff passano dai filtri di Git. */
export async function promptContext(raw: unknown): Promise<PromptContextResult> {
  const o = obj(raw)
  const source = o.source as PromptContextSource
  if (!['task', 'document', 'note', 'diff'].includes(source))
    throw new Error('Origine del contesto non valida.')
  const session = createPrivacySession()
  const excluded: string[] = []
  let text: string
  let truncated = false
  if (source === 'diff') {
    const repoId = typeof o.repoId === 'string' ? o.repoId : ''
    const repo = (await getStorage().listGitRepos()).find((r) => r.id === repoId)
    if (!repo) throw new Error('Repo non trovata.')
    if (repo.aiBlocked)
      throw new Error(
        'Questa repo è segnata come «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.',
      )
    const patch = await runGitOk(repo.path, ['diff', 'HEAD', '--no-color', '--no-ext-diff', '-U3']).then(
      (r) => r.stdout,
      () => {
        throw new Error('Nessun commit nella repo: non c’è un diff da mostrare.')
      },
    )
    const kept: string[] = []
    for (const file of splitDiff(patch)) {
      const reason = excludeReason(file.path, repo.aiExclude ?? [])
      if (reason) {
        excluded.push(`${file.path}: ${reason}`)
        continue
      }
      if (scanSecrets(file).length > 0) {
        excluded.push(`${file.path}: possibile segreto`)
        continue
      }
      kept.push(file.patch)
    }
    const joined = kept.join('\n')
    truncated = joined.length > DIFF_CONTEXT_CHARS
    text = joined.slice(0, DIFF_CONTEXT_CHARS)
  } else {
    text = typeof o.text === 'string' ? o.text : ''
    if (!text.trim()) throw new Error('Non c’è nulla da inserire.')
    truncated = text.length > CONTEXT_MAX_CHARS
    text = text.slice(0, CONTEXT_MAX_CHARS)
  }
  const redacted = session.redact(text)
  return { text: redacted, excluded, redactions: session.summary() as RedactionSummary, truncated }
}
