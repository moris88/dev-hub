import type { PackageScript } from '@shared/git-packages'
import { isScriptName } from '@shared/git-packages'
import { Play, X } from 'lucide-react'
import { useState } from 'react'
import { TerminalPane } from '../../components/TerminalPane'
import { askConfirm, btnSecondary, Empty, ListRow, listBox } from '../../components/ui'
import type { TerminalController } from '../../lib/terminal-session'
import { createTerminalController } from '../../lib/terminal-session'
import { ScriptArgsModal } from './ScriptArgsModal'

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
        label: (script) => ({
          title: `Script ${script}`,
          detail: names.get(repoId) ?? '',
        }),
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
  /** Script in attesa degli argomenti nel popup (null = nessun popup). */
  const [pending, setPending] = useState<string | null>(null)

  const confirmEnd = async (action: string) =>
    status !== 'running' ||
    (await askConfirm({
      title: `${action} «${current}»?`,
      text: 'Lo script in esecuzione verrà interrotto.',
      confirmLabel: action,
      danger: true,
    }))

  const run = async (name: string, args: string) => {
    if (!(await confirmEnd('Interrompere'))) return
    await terminal.launch(name, (size) => window.desktop.git.packages.script(repoId, name, args, size))
  }

  if (scripts.length === 0) return <Empty>Nessuno script nel package.json.</Empty>
  return (
    <div className="flex flex-col gap-3">
      {pending && (
        <ScriptArgsModal
          command={`${pm} run ${pending}`}
          onCancel={() => setPending(null)}
          onRun={(args) => {
            const name = pending
            setPending(null)
            void run(name, args)
          }}
        />
      )}
      <ul aria-label="Script" className={listBox}>
        {scripts.map((s) => (
          <ListRow
            key={s.name}
            title={<span className="font-mono">{s.name}</span>}
            subtitle={<span className="font-mono">{s.command}</span>}
            actions={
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
                onClick={() => setPending(s.name)}
              >
                <Play size={13} /> Esegui
              </button>
            }
          />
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
