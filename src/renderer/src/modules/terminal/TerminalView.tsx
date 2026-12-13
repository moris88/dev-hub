import { TerminalTool } from '../tools/TerminalTool'

/** Sezione Terminale: la shell del computer dentro Dev Hub, con la cartella scelta nel Worktree o nell'IDE. */
export function TerminalView() {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <TerminalTool />
    </div>
  )
}
