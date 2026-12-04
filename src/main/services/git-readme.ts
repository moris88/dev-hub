import { promises as fs } from 'node:fs'
import path from 'node:path'
import { isMarkdownName, MAX_README_BYTES, pickReadme, type RepoReadme } from '@shared/git'
import { repoFolder } from './git'

/** Legge il README della radice della repo (solo lettura, con tetto di dimensione); null se non c'è. */
export async function readReadme(id: string): Promise<RepoReadme | null> {
  const root = await fs.realpath(await repoFolder(id))
  const name = pickReadme(await fs.readdir(root))
  if (!name) return null
  // un README che è un link fuori dalla repo non si legge
  const real = await fs.realpath(path.join(root, name)).catch(() => null)
  if (!real || (real !== root && !real.startsWith(root + path.sep))) return null
  const handle = await fs.open(real, 'r')
  try {
    const stat = await handle.stat()
    if (!stat.isFile()) return null
    const size = Math.min(stat.size, MAX_README_BYTES)
    const buffer = Buffer.alloc(size)
    const { bytesRead } = await handle.read(buffer, 0, size, 0)
    return {
      name,
      content: buffer.subarray(0, bytesRead).toString('utf-8').replace(/^﻿/, ''),
      truncated: stat.size > MAX_README_BYTES,
      markdown: isMarkdownName(name),
    }
  } finally {
    await handle.close()
  }
}
