import { useSetAtom } from 'jotai'
import { GitBranch } from 'lucide-react'
import { btnSecondary } from '../../components/ui'
import { useRequestWorkFolder } from '../../components/useRequestWorkFolder'
import { viewAtom } from '../../store/atoms'

/** «Apri repo» dalla vista Progetti: la repo diventa la cartella di lavoro, dopo conferma se ce n'è già una. */
export function OpenProjectRepo({ dir }: { dir: string }) {
  const setView = useSetAtom(viewAtom)
  const requestWorkFolder = useRequestWorkFolder()
  return (
    <button
      type="button"
      className={btnSecondary}
      onClick={async () => {
        if (await requestWorkFolder(dir)) setView('git')
      }}
    >
      <GitBranch size={14} /> Apri repo
    </button>
  )
}
