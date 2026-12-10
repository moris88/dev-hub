import os from 'node:os'
import {
  IDE_AI_SYSTEM,
  IDE_EDIT_SCHEMA,
  type IdeEdit,
  ideAiPrompt,
  parseIdeAiRequest,
  parseIdeEdit,
} from '@shared/ide-ai'
import { mergeSystem } from '@shared/system-prompt'
import { callTool } from './ai'
import { recordUsage } from './ai-usage'
import { getStorage } from './app-config'
import { ideRead } from './ide'
import { claudeBinary, runClaude } from './planning/claude-exec'

let running: AbortController | null = null

/** Argomenti di Claude Code: nessuno strumento, così non legge né scrive file; il risultato arriva come JSON. */
function claudeArgs(system: string): string[] {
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
    JSON.stringify(IDE_EDIT_SCHEMA),
  ]
}

async function withClaude(prompt: string, signal: AbortSignal): Promise<unknown> {
  const bin = await claudeBinary()
  if (!bin)
    throw new Error('Claude Code non risulta installato come eseguibile nativo («claude.exe»): usa l’API.')
  const userSystem = (await getStorage().readSettings()).ai.systemPrompt
  const merged = mergeSystem(userSystem, IDE_AI_SYSTEM)
  const system = typeof merged === 'string' ? merged : IDE_AI_SYSTEM
  // Cartella temporanea: Claude Code non carica CLAUDE.md o impostazioni del progetto.
  const outcome = await runClaude(bin, os.tmpdir(), claudeArgs(system), prompt, signal, () => undefined)
  if (outcome.usage) recordUsage('ide', outcome.model || 'claude-code', outcome.usage)
  if (!outcome.ok) throw new Error(`Claude Code: ${outcome.error || 'nessun risultato.'}`)
  return outcome.output
}

/** Propone la modifica del file aperto: non scrive nulla, il renderer mostra il diff e decide. */
export async function ideAiEdit(raw: unknown): Promise<IdeEdit> {
  const req = parseIdeAiRequest(raw)
  // Il file deve esistere dentro la cartella aperta (stessi controlli dell'apertura nell'IDE).
  await ideRead(req.root, req.path)
  if (running) throw new Error('C’è già una modifica con AI in corso.')
  running = new AbortController()
  const prompt = ideAiPrompt(req.path, req.content, req.request)
  try {
    const output =
      req.engine === 'claude-code'
        ? await withClaude(prompt, running.signal)
        : (
            await callTool(
              IDE_AI_SYSTEM,
              prompt,
              {
                name: 'submit_ide_edit',
                description: 'Restituisce il file completo modificato e un riepilogo.',
                input_schema: IDE_EDIT_SCHEMA,
              },
              Math.min(64_000, Math.ceil(req.content.length / 2.5) + 4_000),
            )
          ).input
    return parseIdeEdit(output, req.content)
  } finally {
    running = null
  }
}

export function ideAiCancel(): void {
  running?.abort()
}
