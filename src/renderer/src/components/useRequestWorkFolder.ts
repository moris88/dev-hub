import { folderName, sameFolder } from '@shared/work-folder'
import { useAtomValue, useSetAtom } from 'jotai'
import { useCallback } from 'react'
import { workFolderAtom } from '../store/workFolder'
import { askConfirm } from './ui'

/**
 * Imposta la cartella di lavoro chiedendo conferma se ce n'è già una diversa.
 * Resta `false` se l'utente annulla (o chiude con la X).
 */
export function useRequestWorkFolder() {
  const current = useAtomValue(workFolderAtom)
  const setWorkFolder = useSetAtom(workFolderAtom)
  return useCallback(
    async (dir: string): Promise<boolean> => {
      if (sameFolder(current, dir)) return true
      if (
        current &&
        !(await askConfirm({
          title: 'Sostituire la cartella di lavoro?',
          text: `Ora è «${folderName(current)}». Diventa «${folderName(dir)}»: IDE, Claude, Terminale, Git e Planning lavoreranno lì.`,
          confirmLabel: 'Sostituisci',
          danger: true,
        }))
      )
        return false
      setWorkFolder(dir)
      return true
    },
    [current, setWorkFolder],
  )
}
