import type { PackageScript } from '@shared/git-packages'
import { isScriptName } from '@shared/git-packages'
import { Play, X } from 'lucide-react'
import { TerminalPane } from '../../components/TerminalPane'
import { askConfirm, btnSecondary, Empty } from '../../components/ui'
import { createTerminalController, type TerminalController } from '../../lib/terminal-session'

/** Un terminale per repo: lo script resta in esecuzione anche cambiando scheda o sezione. */
const terminals = new Map<string, TerminalController>()
const names = new Map<string, string>()
const terminalOf = (repoId: string, repoName: string): TerminalController => {
  names.set(repoId, repoName)
  const found =
    terminals.get(repoId) ??
    createTerminalController({
      info: {
        place: { view: 'git', repoId },
        label: (script) => ({ title: `Script ${script}`, detail: names.get(repoId) ?? '' }),
      },
    })
  terminals.set(repoId, found)
  return found
}

/** Gli script del package.json e il terminale in cui girano. */
export function PackageScripts({
  repoId,
  repoName,
  pm,
  scripts,
}: {
  repoId: string
  repoName: string
  pm: string
  scripts: PackageScript[]
}) {
  const terminal = terminalOf(repoId, repoName)
  const { status, cwd: current, error } = terminal.useState()

  const confirmEnd = async (action: string) =>
    status !== 'running' ||
    (await askConfirm({
      title: `${action} «${current}»?`,
      text: 'Lo script in esecuzione verrà interrotto.',
      confirmLabel: action,
      danger: true,
    }))

  const run = async (name: string) => {
    if (!(await confirmEnd('Interrompere'))) return
    await terminal.launch(name, (size) => window.desktop.git.packages.script(repoId, name, size))
  }

  if (scripts.length === 0) return <Empty>Nessuno script nel package.json.</Empty>
  return (
    <div className="flex flex-col gap-3">
      <ul aria-label="Script" className="divide-y divide-slate-800 border border-slate-800">
        {scripts.map((s) => (
          <li key={s.name} className="flex items-center gap-3 px-3 py-2 text-sm">
            <span className="w-44 shrink-0 truncate font-mono text-slate-200" title={s.name}>
              {s.name}
            </span>
            <span className="min-w-0 flex-1 truncate font-mono text-slate-500 text-xs" title={s.command}>
              {s.command}
            </span>
            <button
              type="button"
              className={btnSecondary}
              aria-label={`Esegui ${s.name}`}
              title={
                isScriptName(s.name)
                  ? `${pm} run ${s.name}`
                  : 'Il nome contiene caratteri che non posso passare al terminale'
              }
              disabled={!isScriptName(s.name) || status === 'starting'}
              onClick={() => void run(s.name)}
            >
              <Play size={13} /> Esegui
            </button>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span role="status" className="min-w-0 truncate text-slate-400">
          {status === 'idle'
            ? 'Nessuno script avviato.'
            : `${pm} run ${current}${status === 'exited' ? ' — terminato' : ''}`}
        </span>
        <button
          type="button"
          className={btnSecondary}
          disabled={status === 'idle'}
          onClick={() => void confirmEnd('Chiudere').then((ok) => ok && terminal.close())}
        >
          <X size={14} /> Chiudi terminale
        </button>
      </div>
      {error && (
        <p role="alert" className="text-amber-300 text-sm">
          {error}
        </p>
      )}
      <div className="flex h-96 flex-col">
        <TerminalPane terminal={terminal} empty="L’output dello script compare qui." />
      </div>
    </div>
  )
}
