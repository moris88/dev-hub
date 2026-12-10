import { type AiEngine, parseAiEngine } from '@shared/ai-engine'
import type { callTool } from './ai'
import { callToolWith } from './ai-engine-call'

/** Motore scelto nella sezione Git (il renderer lo ricorda per computer e lo comunica all'avvio). */
let engine: AiEngine = 'api'
export const setGitAiEngine = (value: unknown): void => {
  engine = parseAiEngine(value)
}
export const gitAiEngine = (): AiEngine => engine

/** Come `callTool`, ma con il motore scelto in Git. */
export const gitCallTool = (
  ...args: Parameters<typeof callTool>
): Promise<{ input: unknown; model: string }> => callToolWith(engine, ...args)
