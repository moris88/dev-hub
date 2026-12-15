import type { DocFolder } from '@shared/types'
import { useAtom, useSetAtom } from 'jotai'
import { useCallback } from 'react'
import { docFoldersAtom, docsAtom } from './atoms'

/** Cartelle dei documenti: solo organizzazione visiva. Eliminarne una non tocca i documenti, che restano senza cartella. */
export function useDocFolders() {
  const [folders, setFolders] = useAtom(docFoldersAtom)
  const setDocs = useSetAtom(docsAtom)

  const save = useCallback(
    async (folder: DocFolder): Promise<DocFolder> => {
      const saved = await window.desktop.documents.folderSave(folder)
      setFolders((all) =>
        all.some((f) => f.id === saved.id)
          ? all.map((f) => (f.id === saved.id ? saved : f))
          : [...all, saved].sort((a, b) => a.name.localeCompare(b.name, 'it')),
      )
      return saved
    },
    [setFolders],
  )

  const remove = useCallback(
    async (id: string) => {
      await window.desktop.documents.folderRemove(id)
      setFolders((all) => all.filter((f) => f.id !== id))
      setDocs((all) => all.map((d) => (d.folderId === id ? { ...d, folderId: null } : d)))
    },
    [setFolders, setDocs],
  )

  return { folders, save, remove }
}
