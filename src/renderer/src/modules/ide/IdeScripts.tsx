import { isScriptName, type PackageScript } from '@shared/git-packages'
import { ChevronDown, ChevronRight, Play, RefreshCw, SquareTerminal, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { TerminalPane } from '../../components/TerminalPane'
import { askConfirm, iconBtn } from '../../components/ui'
import { createTerminalController } from '../../lib/terminal-session'
import { usePersistedFlag } from '../../lib/usePersistedFlag'

/** Un solo terminale per gli script dell'IDE: resta vivo cambiando sezione. */
let folderName = ''
export const ideTerminal = createTerminalController({
  info: {
    place: { view: 'ide' },
    label: (script) => ({ title: `Script ${script}`, detail: folderName }),
  },
})

const confirmEnd = async (action: string, current: string, running: boolean) =>
  !running ||
  (await askConfirm({
    title: `${action} «${current}»?`,
    text: 'Lo script in esecuzione verrà interrotto.',
    confirmLabel: action,
    danger: true,
  }))

/** Pannello «Script npm» sotto l'albero dei file, come in VS Code. */
export function IdeScriptList({ root }: { root: string }) {
  const [pm, setPm] = useState('')
  const [scripts, setScripts] = useState<PackageScript[]>([])
  const [open, setOpen] = usePersistedFlag('devhub.ide.panel.scripts', true)
  const { status, cwd: current } = ideTerminal.useState()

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

  const run = async (name: string) => {
    if (status === 'running' && !(await confirmEnd('Interrompere', current, true))) return
    folderName = root.split(/[\\/]/).pop() ?? root
    await ideTerminal.launch(name, (size) => window.desktop.ide.script(root, name, size))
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
            const active = status === 'running' && current === s.name
            return (
              <li
                key={s.name}
                className="group flex items-center gap-1 px-2 hover:bg-slate-800/60"
                title={s.command}
              >
                <SquareTerminal size={13} className={active ? 'text-emerald-400' : 'text-slate-500'} />
                <span className="min-w-0 flex-1 truncate py-1 font-mono text-slate-300 text-xs">
                  {s.name}
                </span>
                <button
                  type="button"
                  className={`${iconBtn} opacity-60 group-hover:opacity-100`}
                  aria-label={`Esegui ${s.name}`}
                  title={isScriptName(s.name) ? `${pm} run ${s.name}` : 'Nome non eseguibile dal terminale'}
                  disabled={!isScriptName(s.name) || status === 'starting'}
                  onClick={() => void run(s.name)}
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

/** Terminale in basso nell'editor, visibile solo dopo aver avviato uno script. */
export function IdeTerminalPanel() {
  const { status, cwd: current, error } = ideTerminal.useState()
  const [open, setOpen] = usePersistedFlag('devhub.ide.panel.terminal', true)
  // Riaprendo, xterm va ridimensionato sul riquadro tornato visibile.
  useEffect(() => {
    if (open) requestAnimationFrame(() => ideTerminal.fit())
  }, [open])
  if (status === 'idle') return null
  return (
    <div className={`flex shrink-0 flex-col border-slate-800 border-t ${open ? 'h-64' : ''}`}>
      <div className="flex items-center gap-2 px-3 py-1 text-xs">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-2 text-left text-slate-400 hover:text-white"
          aria-expanded={open}
          title={open ? 'Nascondi il terminale' : 'Mostra il terminale'}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <SquareTerminal size={13} className={status === 'running' ? 'text-emerald-400' : ''} />
          <span role="status" className="min-w-0 truncate">
            Terminale · {current}
            {status === 'exited' ? ' — terminato' : status === 'running' ? ' — in esecuzione' : ''}
          </span>
        </button>
        {error && <span className="text-amber-300">{error}</span>}
        <button
          type="button"
          className={iconBtn}
          aria-label="Chiudi terminale"
          title="Chiudi terminale"
          onClick={() =>
            void confirmEnd('Chiudere', current, status === 'running').then((ok) => ok && ideTerminal.close())
          }
        >
          <X size={14} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col" hidden={!open}>
        <TerminalPane terminal={ideTerminal} empty="L’output dello script compare qui." />
      </div>
    </div>
  )
}
