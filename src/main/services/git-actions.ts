import { promises as fs } from 'node:fs'
import path from 'node:path'
import { isWorkflowName, MAX_WORKFLOW_BYTES, WORKFLOW_DIR } from '@shared/git-actions'
import { repoPath } from './git'
import { readPlainFile, writePlainFile } from './git-env'

/**
 * La cartella dei workflow. Ogni tratto esistente deve essere una cartella vera: un link simbolico
 * porterebbe a leggere o scrivere fuori dalla repo. Con `create` i tratti mancanti vengono creati.
 */
async function workflowDir(id: string, create = false): Promise<string | null> {
  let dir = await fs.realpath(await repoPath(id))
  for (const part of WORKFLOW_DIR.split('/')) {
    dir = path.join(dir, part)
    let stat = await fs.lstat(dir).catch(() => null)
    if (!stat) {
      if (!create) return null
      await fs.mkdir(dir)
      stat = await fs.lstat(dir)
    }
    if (!stat.isDirectory()) throw new Error(`«${part}» non è una cartella normale (forse un link).`)
  }
  return dir
}

function fileName(raw: unknown): string {
  if (!isWorkflowName(raw)) throw new Error('Il nome deve essere semplice e finire con .yml o .yaml.')
  return raw
}

export async function workflowFiles(id: string): Promise<string[]> {
  const dir = await workflowDir(id)
  if (!dir) return []
  const entries = await fs.readdir(dir, { withFileTypes: true })
  return entries
    .filter((e) => e.isFile() && isWorkflowName(e.name))
    .map((e) => e.name)
    .sort()
}

export async function workflowRead(id: string, raw: unknown): Promise<string | null> {
  const name = fileName(raw)
  const dir = await workflowDir(id)
  if (!dir) return null
  const content = await readPlainFile(dir, name, MAX_WORKFLOW_BYTES)
  return content === null ? null : content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
}

export async function workflowSave(id: string, raw: unknown, content: unknown, expected: unknown) {
  const name = fileName(raw)
  const dir = (await workflowDir(id, true)) as string
  await writePlainFile(dir, name, content, expected, MAX_WORKFLOW_BYTES)
}
