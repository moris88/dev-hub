import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { DocFile } from '@shared/ipc'
import { app } from 'electron'

/** Cartella docs: accanto al progetto in sviluppo, tra le risorse nell'app installata. */
export function docsDir(): string {
  return app.isPackaged ? path.join(process.resourcesPath, 'docs') : path.join(app.getAppPath(), 'docs')
}

/** Legge tutti i file .md della cartella docs (ordinati per nome). Cartella assente = elenco vuoto. */
export async function listDocs(dir = docsDir()): Promise<DocFile[]> {
  let names: string[]
  try {
    names = await readdir(dir)
  } catch {
    return []
  }
  const files = names.filter((n) => /\.md$/i.test(n)).sort((a, b) => a.localeCompare(b, 'it'))
  return Promise.all(
    files.map(async (name) => ({ name, content: await readFile(path.join(dir, name), 'utf8') })),
  )
}
