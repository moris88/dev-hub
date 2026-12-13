import { useSetAtom } from 'jotai'
import { Terminal } from 'lucide-react'
import { btnSecondary } from '../../components/ui'
import { viewAtom } from '../../store/atoms'
import { workFolderAtom } from '../../store/workFolder'

/** Apre la sezione Claude sulla cartella, che diventa quella di lavoro. Claude Code si avvia con «Avvia». */
export function OpenInClaude({ dir }: { dir: string }) {
  const setView = useSetAtom(viewAtom)
  const setWorkFolder = useSetAtom(workFolderAtom)
  return (
    <button
      type="button"
      className={btnSecondary}
      onClick={() => {
        setWorkFolder(dir)
        setView('claude')
      }}
    >
      <Terminal size={14} /> Apri in Claude
    </button>
  )
}
