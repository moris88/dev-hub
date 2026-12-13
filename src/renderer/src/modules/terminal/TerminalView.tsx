import { PageHeader } from '../../components/ui'
import { TerminalTool } from '../tools/TerminalTool'

/** Sezione Terminale: la shell del computer dentro Dev Hub, con la cartella scelta nel Worktree o nell'IDE. */
export function TerminalView() {
  return (
    <div className="flex h-full min-h-0 flex-col px-6 py-5">
      <PageHeader
        title="Terminale"
        text="La shell del computer dentro Dev Hub: resta aperta anche cambiando sezione."
      />
      <div className="flex min-h-0 flex-1 flex-col pt-4">
        <TerminalTool />
      </div>
    </div>
  )
}
