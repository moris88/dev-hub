import { parseAiEngine } from '@shared/ai-engine'
import {
  buildTaskEstimatePrompt,
  parseTaskEstimate,
  parseTaskEstimateInput,
  TASK_ESTIMATE_SYSTEM,
  TASK_ESTIMATE_TOOL,
  type TaskEstimateResult,
} from '@shared/task-estimate'
import { callToolWith } from './ai-engine-call'
import { getStorage } from './app-config'

/** Stima del task: il main rilegge progetto e stima collegata dal disco; il renderer manda solo il modulo. */
export async function estimateTask(raw: unknown, engineRaw: unknown): Promise<TaskEstimateResult> {
  const input = parseTaskEstimateInput(raw)
  const storage = getStorage()
  const [projects, estimates] = await Promise.all([
    input.projectId ? storage.readCollection('projects') : Promise.resolve([]),
    input.estimateId ? storage.readCollection('estimates') : Promise.resolve([]),
  ])
  const project = projects.find((p) => p.id === input.projectId && !p.deletedAt) ?? null
  const estimate = estimates.find((e) => e.id === input.estimateId && !e.deletedAt) ?? null
  const { input: out } = await callToolWith(
    parseAiEngine(engineRaw),
    TASK_ESTIMATE_SYSTEM,
    buildTaskEstimatePrompt(input, project, estimate),
    TASK_ESTIMATE_TOOL,
    1024,
  )
  return parseTaskEstimate(out)
}
