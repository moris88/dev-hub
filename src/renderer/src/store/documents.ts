import type { Doc } from '@shared/types'
import { useAtom } from 'jotai'
import { useCallback } from 'react'
import { docsAtom } from './atoms'

/** I documenti si salvano subito su disco (un file ciascuno), come le note. */
export function useDocs() {
  const [docs, setDocs] = useAtom(docsAtom)

  const save = useCallback(
    async (doc: Doc): Promise<Doc> => {
      const saved = await window.desktop.documents.save(doc)
      setDocs((all) =>
        all.some((d) => d.id === saved.id)
          ? all.map((d) => (d.id === saved.id ? saved : d))
          : [saved, ...all],
      )
      return saved
    },
    [setDocs],
  )

  /** Sposta nel cestino (il file resta, con `deletedAt`). */
  const trash = useCallback((doc: Doc) => save({ ...doc, deletedAt: new Date().toISOString() }), [save])
  const restore = useCallback((doc: Doc) => save({ ...doc, deletedAt: null }), [save])

  /** Eliminazione definitiva: da usare solo dal cestino. */
  const remove = useCallback(
    async (id: string) => {
      await window.desktop.documents.remove(id)
      // Le immagini del documento stanno in attachments/<id>/: vanno via con lui.
      void window.desktop.attachments.removeTask(id).catch(() => undefined)
      setDocs((all) => all.filter((d) => d.id !== id))
    },
    [setDocs],
  )

  return {
    docs: docs.filter((d) => !d.deletedAt),
    trashed: docs.filter((d) => d.deletedAt),
    save,
    trash,
    restore,
    remove,
  }
}
