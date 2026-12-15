import { X } from 'lucide-react'
import { TerminalTabBody, TerminalTabStrip } from '../../components/TerminalTabs'
import { askConfirm, iconBtn, type useToast } from '../../components/ui'
import { createTerminalGroup } from '../../lib/terminal-group'

/** Le istanze di Claude Code aperte dal pannello dell'IDE (una scheda ciascuna). */
export const ideClaudeTerminals = createTerminalGroup({
  place: { view: 'ide' },
  shiftEnterNewline: true,
})

const folderNameOf = (root: string) => root.split(/[\\/]/).pop() ?? root

/** Avvia una nuova istanza di Claude Code nella cartella del progetto. Chiamata solo dal clic. */
export function startIdeClaude(root: string, toast: ReturnType<typeof useToast>): void {
  void window.desktop.claudeCode
    .state()
    .then((state) => {
      if (!state.installed) {
        toast('error', 'Claude Code non è installato: il comando «claude» non si trova.')
        return
      }
      const n = ideClaudeTerminals.count() + 1
      void ideClaudeTerminals.add(`Claude ${n}`, folderNameOf(root)).terminal.start('claude', root)
    })
    .catch(() => toast('error', 'Non riesco a verificare Claude Code.'))
}

/** Pannello a destra dell'IDE con le istanze di Claude Code. Non avvia nulla da solo. */
export function IdeClaudePanel({ onClose }: { onClose: () => void }) {
  // La X chiude il pannello e le istanze di Claude Code, con conferma se qualcuna è ancora in corso.
  const close = async () => {
    if (ideClaudeTerminals.count() > 0) {
      const ok = await askConfirm({
        title: 'Chiudere Claude Code?',
        text: 'Chiudendo il pannello si fermano tutte le istanze di Claude Code aperte.',
        confirmLabel: 'Chiudi',
        danger: true,
      })
      if (!ok) return
    }
    ideClaudeTerminals.closeAll()
    onClose()
  }
  return (
    <aside
      aria-label="Claude Code"
      className="flex w-md max-w-[45%] shrink-0 flex-col border-slate-800 border-l"
    >
      <div className="flex h-8 items-center gap-2 border-slate-800 border-b bg-panel px-2">
        <div className="min-w-0 flex-1">
          <TerminalTabStrip group={ideClaudeTerminals} />
        </div>
        <button
          type="button"
          className={iconBtn}
          aria-label="Chiudi il pannello Claude"
          title="Chiudi il pannello Claude"
          onClick={() => void close()}
        >
          <X size={14} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        <TerminalTabBody group={ideClaudeTerminals} emptyText="Nessuna istanza di Claude Code." />
      </div>
    </aside>
  )
}
