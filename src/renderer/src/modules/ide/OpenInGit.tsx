import { useSetAtom } from 'jotai'
import { GitBranch } from 'lucide-react'
import { btnSecondary } from '../../components/ui'
import { pendingGitDirAtom, viewAtom } from '../../store/atoms'

/** Apre la sezione Git sulla repo che contiene la cartella (come «Apri nell'IDE» di Git). */
export function OpenInGit({ dir, label = 'Apri in Git' }: { dir: string; label?: string }) {
  const setView = useSetAtom(viewAtom)
  const setGitDir = useSetAtom(pendingGitDirAtom)
  return (
    <button
      type="button"
      className={btnSecondary}
      onClick={() => {
        setGitDir(dir)
        setView('git')
      }}
    >
      <GitBranch size={14} /> {label}
    </button>
  )
}
