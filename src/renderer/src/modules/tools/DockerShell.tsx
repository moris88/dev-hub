import { SquareTerminal, X } from 'lucide-react'
import { useEffect } from 'react'
import { TerminalPane } from '../../components/TerminalPane'
import { iconBtn } from '../../components/ui'
import { createTerminalController } from '../../lib/terminal-session'

let current = ''
/** Un solo terminale per i container: resta aperto anche cambiando sezione, compare tra i terminali aperti. */
const terminal = createTerminalController({
  info: {
    place: { view: 'tools', tool: 'docker' },
    label: () => ({ title: 'Shell del container', detail: current }),
  },
})

/** Shell `sh` dentro il container scelto (docker exec -it), nel terminale integrato. */
export function DockerShell({ container, onClose }: { container: string; onClose: () => void }) {
  const { status } = terminal.useState()

  // biome-ignore lint/correctness/useExhaustiveDependencies: si rilancia solo cambiando container, non a ogni stato
  useEffect(() => {
    if (current === container && (status === 'running' || status === 'starting')) return
    current = container
    void terminal.launch(container, (size) => window.desktop.docker.exec(container, size))
  }, [container])

  return (
    <section aria-label="Shell del container" className="space-y-2 border border-slate-800 p-3">
      <div className="flex items-center gap-2 text-sm">
        <SquareTerminal size={15} className="text-slate-400" />
        <span className="flex-1">
          Shell in <b>{container}</b>{' '}
          <span className="text-slate-500 text-xs">
            (sh; scrivi «bash» se l’immagine lo ha, «exit» per uscire)
          </span>
        </span>
        <button
          type="button"
          className={iconBtn}
          aria-label="Chiudi la shell"
          onClick={() => {
            terminal.close()
            current = ''
            onClose()
          }}
        >
          <X size={15} />
        </button>
      </div>
      <div className="flex h-80 flex-col">
        <TerminalPane terminal={terminal} empty="La shell del container compare qui." />
      </div>
    </section>
  )
}
