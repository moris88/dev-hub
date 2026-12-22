/** Passo Contesto: l'app legge il progetto e scrive CONTEXT.md, che le fasi AI successive leggono. */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { CONTEXT_SYSTEM, CONTEXT_TOOL, contextPrompt, parseContext } from '@shared/planning/context'
import { CONTEXT_FILE } from '@shared/planning/paths'
import type { PlanningSession } from '@shared/planning/types'
import { explain } from '../ai'
import { callToolWith } from '../ai-engine-call'
import { change, planFolder, requireSession, touchesBlockedRepo, workFolder } from './session'
import { listTree, readFiles, rulesFor } from './workspace'

/** File di configurazione alla radice: dicono stack, comandi e regole del progetto. */
const CONFIG_FILES = [
  'README.md',
  'CLAUDE.md',
  'package.json',
  'tsconfig.json',
  'pnpm-workspace.yaml',
  '.nvmrc',
  'pyproject.toml',
  'requirements.txt',
  'Cargo.toml',
  'go.mod',
  'pom.xml',
  'Dockerfile',
  'compose.yaml',
  'vercel.json',
]

/** Legge il progetto, fa scrivere CONTEXT.md all'AI e lo salva nella cartella del planning. */
export async function writeContext(input: unknown, id: unknown): Promise<PlanningSession> {
  const folder = await workFolder(input)
  const session = await requireSession(folder, id)
  if (session.step !== 'context') throw new Error('Il contesto si prepara nel suo passo.')
  if (!session.dir) throw new Error('Questo planning è stato creato prima delle cartelle dedicate.')
  if (await touchesBlockedRepo(folder))
    throw new Error(
      'Questa cartella tocca una repo «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.',
    )
  const rules = await rulesFor(folder)
  const tree = await listTree(folder, rules)
  const allowed = new Set(tree)
  const { files } = await readFiles(
    folder,
    CONFIG_FILES.filter((f) => allowed.has(f)),
    allowed,
    rules,
  )
  let content: string
  try {
    const { input: raw } = await callToolWith(
      CONTEXT_SYSTEM,
      contextPrompt(session, tree, files),
      CONTEXT_TOOL,
      8000,
      'planning',
    )
    content = parseContext(raw)
  } catch (e) {
    throw explain(e)
  }
  const base = (await planFolder(folder, session.dir, true)) as string
  await fs.writeFile(path.join(base, CONTEXT_FILE), content, 'utf-8')
  return change(folder, id, (s) => ({ ...s, contextAt: new Date().toISOString(), contextDoc: content }))
}
