import { useSetAtom } from 'jotai'
import { TerminalSquare } from 'lucide-react'
import { btnSecondary } from '../../components/ui'
import { pendingTerminalDirAtom, viewAtom } from '../../store/atoms'

/** Apre la sezione Terminale con la cartella dell'IDE come cartella di partenza (senza avviarlo da solo). */
export function OpenInTerminal({ dir }: { dir: string }) {
  const setView = useSetAtom(viewAtom)
  const setTerminalDir = useSetAtom(pendingTerminalDirAtom)
  return (
    <button
      type="button"
      className={btnSecondary}
      onClick={() => {
        setTerminalDir(dir)
        setView('terminal')
      }}
    >
      <TerminalSquare size={14} /> Apri terminale
    </button>
  )
}
