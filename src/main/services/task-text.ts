import {
  buildTaskTextPrompt,
  parseTaskText,
  parseTaskTextInput,
  TASK_TEXT_SYSTEM,
  TASK_TEXT_TOOL,
} from '@shared/task-text'
import { callToolWith } from './ai-engine-call'

/** Riscrittura di titolo, descrizione o sottotask del task: il renderer manda solo il modulo, nessun dato dal disco. */
export async function rewriteTaskText(raw: unknown): Promise<string> {
  const input = parseTaskTextInput(raw)
  const { input: out } = await callToolWith(
    TASK_TEXT_SYSTEM,
    buildTaskTextPrompt(input),
    TASK_TEXT_TOOL,
    2048,
  )
  return parseTaskText(input.kind, out)
}
