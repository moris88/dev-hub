// Strumenti → AWS e Regex: generazione con l'AI da una breve descrizione dell'utente.

import type { AiEngine } from '@shared/ai-engine'
import {
  parseToolsAi,
  TOOLS_AI_PROMPT_MAX,
  TOOLS_AI_SYSTEM,
  TOOLS_AI_TOOL,
  type ToolsAiKind,
  type ToolsAiResult,
} from '@shared/tools-ai'
import { callToolWith } from './ai-engine-call'

export async function runToolsAi(
  kind: unknown,
  prompt: unknown,
  engine: AiEngine = 'api',
): Promise<ToolsAiResult> {
  if (kind !== 'aws' && kind !== 'regex') throw new Error('Strumento non valido.')
  const request = typeof prompt === 'string' ? prompt.trim().slice(0, TOOLS_AI_PROMPT_MAX) : ''
  if (!request) throw new Error('Descrivi cosa ti serve.')
  const k: ToolsAiKind = kind
  const { input } = await callToolWith(engine, TOOLS_AI_SYSTEM[k], request, TOOLS_AI_TOOL[k], 1024)
  return parseToolsAi(k, input)
}
