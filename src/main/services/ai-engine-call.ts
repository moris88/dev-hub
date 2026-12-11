import os from 'node:os'
import { type AiEngine, promptText } from '@shared/ai-engine'
import { featureFromTool } from '@shared/ai-usage'
import { mergeSystem } from '@shared/system-prompt'
import { callTool, client, explain } from './ai'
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
  /** Funzione nel consumo; se manca si ricava dal nome del tool. */
  feature?: string,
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
  if (outcome.usage)
    recordUsage(feature ?? featureFromTool(tool.name), outcome.model || 'claude-code', outcome.usage)
  if (!outcome.ok) throw new Error(`Claude Code: ${outcome.error || 'nessun risultato.'}`)
  return { input: outcome.output, model: outcome.model || 'claude-code' }
}

export interface TextTurn {
  role: 'user' | 'assistant'
  content: string
}

const TEXT_TOOL = {
  name: 'submit_text',
  description:
    'Scrivi la risposta richiesta seguendo le istruzioni. Restituisci solo il testo finale nel campo text.',
  input_schema: {
    type: 'object' as const,
    properties: { text: { type: 'string', description: 'Il testo della risposta.' } },
    required: ['text'],
  },
}

/**
 * Risposta di testo libero con il motore scelto. API: streaming con il system dell'utente unito;
 * Claude Code: la conversazione diventa un testo e la risposta arriva nel campo `text` di un tool.
 */
export async function textWith(
  engine: AiEngine,
  feature: string,
  system: string,
  turns: string | TextTurn[],
  maxTokens: number,
): Promise<{ text: string; truncated: boolean }> {
  const list = typeof turns === 'string' ? [{ role: 'user' as const, content: turns }] : turns
  if (engine === 'claude-code') {
    const prompt =
      list.length === 1
        ? (list[0]?.content ?? '')
        : `${list.map((t) => `${t.role === 'user' ? 'UTENTE' : 'ASSISTENTE'}: ${t.content}`).join('\n\n')}\n\nRispondi all'ultimo messaggio dell'utente.`
    const { input } = await callToolWith(engine, system, prompt, TEXT_TOOL, maxTokens, feature)
    const text = (input as { text?: unknown } | null)?.text
    return { text: typeof text === 'string' ? text.trim() : '', truncated: false }
  }
  const { anthropic, model, userSystem } = await client()
  try {
    const response = await anthropic.messages
      .stream({ model, max_tokens: maxTokens, system: mergeSystem(userSystem, system), messages: list })
      .finalMessage()
    recordUsage(feature, model, response.usage)
    const text = response.content
      .flatMap((b) => (b.type === 'text' ? [b.text] : []))
      .join('\n')
      .trim()
    return { text, truncated: response.stop_reason === 'max_tokens' }
  } catch (error) {
    throw explain(error)
  }
}
