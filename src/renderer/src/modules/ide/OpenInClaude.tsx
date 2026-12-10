import { useSetAtom } from 'jotai'
import { Terminal } from 'lucide-react'
import { btnSecondary } from '../../components/ui'
import { pendingClaudeDirAtom, viewAtom } from '../../store/atoms'

/** Apre la sezione Claude sulla stessa cartella dell'IDE (come «Apri in Claude» di Git). */
export function OpenInClaude({ dir }: { dir: string }) {
  const setView = useSetAtom(viewAtom)
  const setClaudeDir = useSetAtom(pendingClaudeDirAtom)
  return (
    <button
      type="button"
      className={btnSecondary}
      onClick={() => {
        setClaudeDir(dir)
        setView('claude')
      }}
    >
      <Terminal size={14} /> Apri in Claude
    </button>
  )
}
