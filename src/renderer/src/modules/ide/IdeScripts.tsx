import { isScriptName, type PackageScript } from '@shared/git-packages'
import { ChevronDown, ChevronRight, Play, Plus, RefreshCw, SquareTerminal } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { TerminalTabBody, TerminalTabStrip } from '../../components/TerminalTabs'
import { iconBtn, useToast } from '../../components/ui'
import { createTerminalGroup } from '../../lib/terminal-group'
import { usePersistedFlag } from '../../lib/usePersistedFlag'

/** I terminali dell'IDE: ogni script ha una scheda sua, e si possono aprire shell nella cartella. */
export const ideTerminals = createTerminalGroup({ place: { view: 'ide' } })

const folderNameOf = (root: string) => root.split(/[\\/]/).pop() ?? root

/** Pannello «Script npm» sotto l'albero dei file, come in VS Code. */
export function IdeScriptList({ root }: { root: string }) {
  const [pm, setPm] = useState('')
  const [scripts, setScripts] = useState<PackageScript[]>([])
  const [open, setOpen] = usePersistedFlag('devhub.ide.panel.scripts', true)
  const { tabs } = ideTerminals.useState()
  const toast = useToast()

  const load = useCallback(() => {
    window.desktop.ide
      .scripts(root)
      .then((r) => {
        setPm(r.pm)
        setScripts(r.scripts)
      })
      .catch(() => setScripts([]))
  }, [root])
  useEffect(load, [load])

  // Ogni esecuzione apre una scheda nuova: più script possono girare insieme.
  const run = (name: string) => {
    const tab = ideTerminals.add(`Script ${name}`, folderNameOf(root))
    tab.terminal
      .launch(name, (size) => window.desktop.ide.script(root, name, size))
      .catch(() => toast('error', 'Non riesco ad avviare lo script.'))
  }

  if (scripts.length === 0) return null
  return (
    <div className="flex max-h-[45%] flex-col border-slate-800 border-t">
      <div className="flex items-center gap-1 px-2 py-1">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-1 font-semibold text-slate-400 text-xs uppercase tracking-wide"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />} Script {pm && `(${pm})`}
        </button>
        <button
          type="button"
          className={iconBtn}
          title="Ricarica gli script"
          aria-label="Ricarica gli script"
          onClick={load}
        >
          <RefreshCw size={13} />
        </button>
      </div>
      {open && (
        <ul aria-label="Script del package.json" className="min-h-0 overflow-auto pb-1">
          {scripts.map((s) => {
            const running = tabs.some((t) => t.title === `Script ${s.name}`)
            return (
              <li
                key={s.name}
                className="group flex items-center gap-1 px-2 hover:bg-slate-800/60"
                title={s.command}
              >
                <SquareTerminal size={13} className={running ? 'text-emerald-400' : 'text-slate-500'} />
                <span className="min-w-0 flex-1 truncate py-1 font-mono text-slate-300 text-xs">
                  {s.name}
                </span>
                <button
                  type="button"
                  className={`${iconBtn} opacity-60 group-hover:opacity-100`}
                  aria-label={`Esegui ${s.name} in un nuovo terminale`}
                  title={isScriptName(s.name) ? `${pm} run ${s.name}` : 'Nome non eseguibile dal terminale'}
                  disabled={!isScriptName(s.name)}
                  onClick={() => run(s.name)}
                >
                  <Play size={13} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Terminali in basso nell'editor, visibili quando ce n'è almeno uno aperto. */
export function IdeTerminalPanel({ root }: { root: string }) {
  const { tabs } = ideTerminals.useState()
  const [open, setOpen] = usePersistedFlag('devhub.ide.panel.terminal', true)
  const toast = useToast()

  // Una shell nuova nella cartella dell'IDE, con la prima shell disponibile.
  const openShell = () => {
    void window.desktop.terminal
      .shells()
      .then((list) => {
        const shell = list[0]
        if (!shell) return toast('error', 'Nessuna shell disponibile su questo computer.')
        void ideTerminals.add('Shell', folderNameOf(root)).terminal.start(shell.id, root)
      })
      .catch(() => toast('error', 'Non riesco a leggere le shell disponibili.'))
  }

  // Una sola barra: apri/chiudi, schede e «+». Il terminale compare sotto solo se è aperto e c'è una scheda.
  const showBody = open && tabs.length > 0
  return (
    <div className="flex shrink-0 flex-col border-slate-800 border-t">
      <div className="flex h-8 items-center gap-2 border-slate-800 border-b bg-panel px-2">
        <button
          type="button"
          className="flex shrink-0 items-center gap-1 text-slate-400 text-xs uppercase tracking-wide hover:text-white"
          aria-expanded={showBody}
          title={open ? 'Nascondi i terminali' : 'Mostra i terminali'}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          Terminali
        </button>
        <div className="min-w-0 flex-1">
          <TerminalTabStrip group={ideTerminals} />
        </div>
        <button
          type="button"
          className={iconBtn}
          aria-label="Nuova shell"
          title="Nuova shell nella cartella dell'IDE"
          onClick={openShell}
        >
          <Plus size={14} />
        </button>
      </div>
      {showBody && (
        <div className="flex h-56 min-h-0 flex-col">
          <TerminalTabBody group={ideTerminals} emptyText="L’output degli script compare qui." />
        </div>
      )}
    </div>
  )
}
