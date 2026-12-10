import os from 'node:os'
import { type AiEngine, promptText } from '@shared/ai-engine'
import { featureFromTool } from '@shared/ai-usage'
import { mergeSystem } from '@shared/system-prompt'
import { callTool } from './ai'
import { recordUsage } from './ai-usage'
import { getStorage } from './app-config'
import { claudeBinary, runClaude } from './planning/claude-exec'

type Tool = Parameters<typeof callTool>[2]

/**
 * `callTool` con il motore scelto. Claude Code gira in una cartella temporanea senza strumenti né
 * impostazioni del progetto: riceve solo il testo e risponde col JSON dello schema del tool.
 */
export async function callToolWith(
  engine: AiEngine,
  system: string | undefined,
  prompt: Parameters<typeof callTool>[1],
  tool: Tool,
  maxTokens: number,
): Promise<{ input: unknown; model: string }> {
  if (engine === 'api') return callTool(system, prompt, tool, maxTokens)
  const bin = await claudeBinary()
  if (!bin)
    throw new Error('Claude Code non risulta installato come eseguibile nativo («claude.exe»): scegli l’API.')
  const userSystem = (await getStorage().readSettings()).ai.systemPrompt
  const merged = mergeSystem(userSystem, system)
  const fullSystem = typeof merged === 'string' ? merged : (system ?? '')
  const args = [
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
    ...(fullSystem ? ['--system-prompt', fullSystem] : []),
    '--json-schema',
    JSON.stringify(tool.input_schema),
  ]
  const text = `${tool.description}\n\n${promptText(prompt)}`
  const outcome = await runClaude(bin, os.tmpdir(), args, text, new AbortController().signal, () => undefined)
  if (outcome.usage) recordUsage(featureFromTool(tool.name), outcome.model || 'claude-code', outcome.usage)
  if (!outcome.ok) throw new Error(`Claude Code: ${outcome.error || 'nessun risultato.'}`)
  return { input: outcome.output, model: outcome.model || 'claude-code' }
}
