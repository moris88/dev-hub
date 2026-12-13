import { promises as fs } from 'node:fs'
import path from 'node:path'
import { explainGitError } from '@shared/git-parse'
import {
  looksLikePatch,
  MAX_PATCH_BYTES,
  type PatchFile,
  type PatchPreview,
  parseApplyNumstat,
} from '@shared/git-patch'
import { repoPath, safeRelativePath } from './git'
import { runGit, runGitOk } from './git-run'

export interface PickedPatch {
  name: string
  text: string
}

/** Legge il file di patch scelto: deve essere un file normale, non troppo grande, e sembrare un diff. */
export async function readPatchFile(file: string): Promise<PickedPatch> {
  const stat = await fs.lstat(file)
  if (!stat.isFile()) throw new Error('Scegli un file normale (non una cartella o un link).')
  if (stat.size > MAX_PATCH_BYTES) throw new Error('Il file di patch è troppo grande (oltre 2 MB).')
  const text = await fs.readFile(file, 'utf-8')
  if (!looksLikePatch(text)) throw new Error('Il file non sembra un file di patch (diff).')
  return { name: path.basename(file), text }
}

function patchText(raw: unknown): string {
  if (typeof raw !== 'string' || !raw) throw new Error('Nessuna patch da applicare.')
  if (Buffer.byteLength(raw, 'utf-8') > MAX_PATCH_BYTES)
    throw new Error('La patch è troppo grande (oltre 2 MB).')
  if (!looksLikePatch(raw)) throw new Error('Il testo non sembra una patch.')
  return raw
}

const applyArgs = (stage: boolean, extra: string[]): string[] => [
  'apply',
  ...(stage ? ['--index'] : []),
  ...extra,
]

/**
 * Anteprima: quali file la patch cambia e se si applica alla repo così com'è. Non tocca nulla.
 * Ogni percorso della patch deve restare dentro la repo: altrimenti l'anteprima fallisce.
 */
export async function patchPreview(id: string, raw: unknown, stage: unknown): Promise<PatchPreview> {
  const text = patchText(raw)
  const cwd = await repoPath(id)
  const numstat = await runGit(cwd, ['apply', '--numstat'], { input: text, timeoutMs: 60_000 })
  if (numstat.code !== 0)
    return { files: [], applies: false, problem: explainGitError(numstat.stderr || numstat.stdout) }
  const files: PatchFile[] = parseApplyNumstat(numstat.stdout)
  for (const file of files) safeRelativePath(file.path)
  const check = await runGit(cwd, applyArgs(stage === true, ['--check']), { input: text, timeoutMs: 60_000 })
  const applies = check.code === 0
  return { files, applies, problem: applies ? '' : explainGitError(check.stderr || check.stdout) }
}

/** Applica la patch alla repo (con `--index` anche in stage). Rifiuta se l'anteprima non si applica. */
export async function patchApply(id: string, raw: unknown, stage: unknown): Promise<PatchFile[]> {
  const preview = await patchPreview(id, raw, stage)
  if (!preview.applies) throw new Error(preview.problem || 'La patch non si applica alla repo.')
  const cwd = await repoPath(id)
  await runGitOk(cwd, applyArgs(stage === true, []), {
    exclusive: true,
    timeoutMs: 120_000,
    input: patchText(raw),
  })
  return preview.files
}
