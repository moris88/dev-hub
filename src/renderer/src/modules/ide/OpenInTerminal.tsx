import { useSetAtom } from 'jotai'
import { TerminalSquare } from 'lucide-react'
import { btnSecondary } from '../../components/ui'
import { viewAtom } from '../../store/atoms'
import { workFolderAtom } from '../../store/workFolder'

/** Apre la sezione Terminale con la cartella come cartella di lavoro (senza avviarlo da solo). */
export function OpenInTerminal({ dir }: { dir: string }) {
  const setView = useSetAtom(viewAtom)
  const setWorkFolder = useSetAtom(workFolderAtom)
  return (
    <button
      type="button"
      className={btnSecondary}
      onClick={() => {
        setWorkFolder(dir)
        setView('terminal')
      }}
    >
      <TerminalSquare size={14} /> Apri terminale
    </button>
  )
}
