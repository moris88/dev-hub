import type { Diagram } from '@shared/diagram'
import { atom, useSetAtom } from 'jotai'
import { useEffect } from 'react'

/** Tutti i diagrammi (anche nel Cestino); null finché non sono stati letti dal disco. */
export const diagramsAtom = atom<Diagram[] | null>(null)

const upsert = (list: Diagram[] | null, d: Diagram): Diagram[] => {
  const rest = (list ?? []).filter((x) => x.id !== d.id)
  return [d, ...rest].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

/** Salva un diagramma e aggiorna l'elenco condiviso (editor, Cestino, sidebar). */
export async function persistDiagram(
  d: Diagram,
  setAll: (fn: (prev: Diagram[] | null) => Diagram[]) => void,
): Promise<Diagram> {
  const saved = await window.desktop.diagrams.save(d)
  setAll((prev) => upsert(prev, saved))
  return saved
}

/** Sposta nel Cestino (o ripristina) un diagramma. */
export async function setDiagramTrashed(
  d: Diagram,
  trashed: boolean,
  setAll: (fn: (prev: Diagram[] | null) => Diagram[]) => void,
): Promise<Diagram> {
  return persistDiagram({ ...d, deletedAt: trashed ? new Date().toISOString() : null }, setAll)
}

/** Elimina definitivamente un diagramma. */
export async function purgeDiagram(
  id: string,
  setAll: (fn: (prev: Diagram[] | null) => Diagram[]) => void,
): Promise<void> {
  await window.desktop.diagrams.remove(id)
  setAll((prev) => (prev ?? []).filter((x) => x.id !== id))
}

/** Carica i diagrammi all'avvio dell'app, così il Cestino li conosce anche senza aprire la sezione. */
export function DiagramsSync(): null {
  const setAll = useSetAtom(diagramsAtom)
  useEffect(() => {
    void window.desktop.diagrams
      .list()
      .then((list) => setAll(list))
      .catch(() => setAll([]))
  }, [setAll])
  return null
}
