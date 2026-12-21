import { promises as fs } from 'node:fs'
import path from 'node:path'
import { copyName, ideEntryName, isInsideRel, parentRel } from '@shared/ide'
import { shell } from 'electron'
import { resolveInside } from './ide'

/** Rinomina una voce nella sua cartella; ritorna il nuovo percorso relativo. Non sovrascrive nulla. */
export async function ideRename(root: unknown, rel: unknown, name: unknown): Promise<string> {
  const src = await resolveInside(root, rel)
  if (!src.rel) throw new Error('La radice del progetto non si rinomina.')
  if (!src.stat) throw new Error('La voce non esiste più.')
  const entry = ideEntryName(name)
  const newRel = parentRel(src.rel) ? `${parentRel(src.rel)}/${entry}` : entry
  if (newRel === src.rel) return newRel
  const target = await resolveInside(root, newRel)
  // Su Windows e macOS «a.ts» → «A.ts» è lo stesso file: è un cambio di maiuscole, non un duplicato.
  if (target.stat && newRel.toLowerCase() !== src.rel.toLowerCase())
    throw new Error(`«${entry}» esiste già in questa cartella.`)
  await fs.rename(src.full, target.full)
  return newRel
}

/** Copia un file o una cartella dentro `toDirRel` (`''` = radice); ritorna il percorso della copia. */
export async function ideCopy(root: unknown, fromRel: unknown, toDirRel: unknown): Promise<string> {
  const src = await resolveInside(root, fromRel)
  if (!src.rel || !src.stat) throw new Error('La voce da copiare non esiste più.')
  const dest = await resolveInside(root, toDirRel)
  if (!dest.stat?.isDirectory()) throw new Error('La cartella di destinazione non esiste più.')
  if (src.stat.isDirectory() && isInsideRel(dest.rel, src.rel))
    throw new Error('Una cartella non si copia dentro se stessa.')
  const base = src.rel.split('/').pop() ?? src.rel
  const taken = new Set((await fs.readdir(dest.full)).map((n) => n.toLowerCase()))
  const name = copyName(base, src.stat.isDirectory(), taken)
  await fs.cp(src.full, path.join(dest.full, name), {
    recursive: true,
    errorOnExist: true,
    force: false,
    // Niente link simbolici nella copia: potrebbero puntare fuori dalla cartella del progetto.
    filter: async (from) => {
      if ((await fs.lstat(from)).isSymbolicLink())
        throw new Error('La cartella contiene link simbolici: non si copia.')
      return true
    },
  })
  return dest.rel ? `${dest.rel}/${name}` : name
}

/** Elimina definitivamente un file, senza cestino. Le cartelle non si eliminano da qui. */
export async function ideDelete(root: unknown, rel: unknown): Promise<void> {
  const { rel: clean, full, stat } = await resolveInside(root, rel)
  if (!clean) throw new Error('La radice del progetto non si elimina.')
  if (!stat) throw new Error('La voce non esiste più.')
  if (!stat.isFile()) throw new Error('Si possono eliminare solo file.')
  await fs.rm(full)
}

/** Sposta una voce nel cestino del sistema (si ripristina da lì). */
export async function ideTrash(root: unknown, rel: unknown): Promise<void> {
  const { rel: clean, full, stat } = await resolveInside(root, rel)
  if (!clean) throw new Error('La radice del progetto non si elimina.')
  if (!stat) throw new Error('La voce non esiste più.')
  try {
    await shell.trashItem(full)
  } catch {
    throw new Error('Impossibile spostare la voce nel cestino di questo sistema.')
  }
}
