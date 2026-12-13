import os from 'node:os'
import {
  IDE_AI_SYSTEM,
  IDE_EDIT_SCHEMA,
  type IdeAiRequest,
  type IdeEdit,
  ideAiPrompt,
  parseIdeAiRequest,
  parseIdeEdit,
} from '@shared/ide-ai'
import { IDE_REVIEW_SCHEMA, IDE_REVIEW_SYSTEM, type IdeReview, parseIdeReview } from '@shared/ide-review'
import { mergeSystem } from '@shared/system-prompt'
import { callToolWith } from './ai-engine-call'
import { defaultEngine } from './ai-engine-default'
import { recordUsage } from './ai-usage'
import { getStorage } from './app-config'
import { ideRead } from './ide'
import { claudeBinary, runClaude } from './planning/claude-exec'

let running: AbortController | null = null

/** Uno strumento AI dell'IDE: modifica del file o revisione. */
type IdeTool = {
  system: string
  name: string
  description: string
  schema: typeof IDE_EDIT_SCHEMA | typeof IDE_REVIEW_SCHEMA
}

const EDIT_TOOL: IdeTool = {
  system: IDE_AI_SYSTEM,
  name: 'submit_ide_edit',
  description: 'Restituisce il file completo modificato e un riepilogo.',
  schema: IDE_EDIT_SCHEMA,
}

const REVIEW_TOOL: IdeTool = {
  system: IDE_REVIEW_SYSTEM,
  name: 'submit_ide_review',
  description: 'Restituisce il riepilogo e i problemi trovati nel file.',
  schema: IDE_REVIEW_SCHEMA,
}

/** Argomenti di Claude Code: nessuno strumento, così non legge né scrive file; il risultato arriva come JSON. */
function claudeArgs(system: string, schema: IdeTool['schema']): string[] {
  return [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    '--tools',
    '',
    '--setting-sources',
    '',
    '--strict-mcp-config',
    '--no-session-persistence',
    '--system-prompt',
    system,
    '--json-schema',
    JSON.stringify(schema),
  ]
}

async function withClaude(prompt: string, signal: AbortSignal, tool: IdeTool): Promise<unknown> {
  const bin = await claudeBinary()
  if (!bin)
    throw new Error('Claude Code non risulta installato come eseguibile nativo («claude.exe»): usa l’API.')
  const userSystem = (await getStorage().readSettings()).ai.systemPrompt
  const merged = mergeSystem(userSystem, tool.system)
  const system = typeof merged === 'string' ? merged : tool.system
  // Cartella temporanea: Claude Code non carica CLAUDE.md o impostazioni del progetto.
  const outcome = await runClaude(
    bin,
    os.tmpdir(),
    claudeArgs(system, tool.schema),
    prompt,
    signal,
    () => undefined,
  )
  if (outcome.usage) recordUsage('ide', outcome.model || 'claude-code', outcome.usage)
  if (!outcome.ok) throw new Error(`Claude Code: ${outcome.error || 'nessun risultato.'}`)
  return outcome.output
}

/** Esegue uno strumento AI sul file: non scrive nulla, il renderer decide cosa farne. */
async function runIde(raw: unknown, tool: IdeTool): Promise<{ req: IdeAiRequest; output: unknown }> {
  const req = parseIdeAiRequest(raw)
  // Il file deve esistere dentro la cartella aperta (stessi controlli dell'apertura nell'IDE).
  await ideRead(req.root, req.path)
  if (running) throw new Error('C’è già una richiesta AI in corso.')
  running = new AbortController()
  const prompt = ideAiPrompt(req.path, req.content, req.request)
  try {
    const maxTokens = Math.min(64_000, Math.ceil(req.content.length / 2.5) + 4_000)
    const output =
      defaultEngine() === 'claude-code'
        ? await withClaude(prompt, running.signal, tool)
        : (
            await callToolWith(
              tool.system,
              prompt,
              {
                name: tool.name,
                description: tool.description,
                input_schema: tool.schema,
              },
              maxTokens,
            )
          ).input
    return { req, output }
  } finally {
    running = null
  }
}

/** Propone la modifica del file aperto: il renderer mostra il diff e decide. */
export async function ideAiEdit(raw: unknown): Promise<IdeEdit> {
  const { req, output } = await runIde(raw, EDIT_TOOL)
  return parseIdeEdit(output, req.content)
}

/** Revisione del file aperto: scrittura, ottimizzazione, bug e sicurezza. Nulla viene modificato. */
export async function ideAiReview(raw: unknown): Promise<IdeReview> {
  const { output } = await runIde(raw, REVIEW_TOOL)
  return parseIdeReview(output)
}

export function ideAiCancel(): void {
  running?.abort()
}
