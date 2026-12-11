import { type AiEngine, parseAiEngine } from '@shared/ai-engine'
import { callToolWith } from '../ai-engine-call'

/** Motore delle funzioni AI del Planning (non dell'esecuzione dei task): in memoria, inviato dal renderer. */
let engine: AiEngine = 'api'

export const setPlanningEngine = (value: unknown): void => {
  engine = parseAiEngine(value)
}
export const planningEngine = (): AiEngine => engine

/** `callTool` con il motore del Planning; il consumo va sempre sotto «planning». */
export const planningCallTool = (
  system: string | undefined,
  prompt: Parameters<typeof callToolWith>[2],
  tool: Parameters<typeof callToolWith>[3],
  maxTokens: number,
) => callToolWith(engine, system, prompt, tool, maxTokens, 'planning')
