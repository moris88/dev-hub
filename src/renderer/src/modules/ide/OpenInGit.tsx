import { useSetAtom } from 'jotai'
import { GitBranch } from 'lucide-react'
import { btnSecondary } from '../../components/ui'
import { viewAtom } from '../../store/atoms'
import { workFolderAtom } from '../../store/workFolder'

/** Apre la sezione Git sulla repo che contiene la cartella: la cartella diventa quella di lavoro. */
export function OpenInGit({ dir, label = 'Apri in Git' }: { dir: string; label?: string }) {
  const setView = useSetAtom(viewAtom)
  const setWorkFolder = useSetAtom(workFolderAtom)
  return (
    <button
      type="button"
      className={btnSecondary}
      onClick={() => {
        setWorkFolder(dir)
        setView('git')
      }}
    >
      <GitBranch size={14} /> {label}
    </button>
  )
}
