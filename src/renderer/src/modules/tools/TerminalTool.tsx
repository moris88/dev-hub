import type { TerminalShell, TerminalShellId } from '@shared/terminal'
import { useAtomValue } from 'jotai'
import { Play, RotateCcw, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ActiveFolder } from '../../components/ActiveFolder'
import { TerminalPane } from '../../components/TerminalPane'
import { askConfirm, btnPrimary, btnSecondary, fieldFixed, PageHeader, useToast } from '../../components/ui'
import { createTerminalController } from '../../lib/terminal-session'
import { workFolderAtom } from '../../store/workFolder'

const terminal = createTerminalController({
  info: {
    place: { view: 'terminal' },
    label: (cwd) => ({ title: 'Terminale', detail: cwd || 'cartella utente' }),
  },
})

const SHELL_KEY = 'devhub.terminal.shell'

const read = (key: string): string => {
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    // senza memoria locale la scelta vale per questa sessione
  }
}

/** Strumenti → Terminale: la shell del computer dentro l'app. */
export function TerminalTool() {
  const toast = useToast()
  const { status, error } = terminal.useState()
  const [shells, setShells] = useState<TerminalShell[]>([])
  const [shell, setShell] = useState<TerminalShellId | ''>('')
  // La cartella di partenza è la cartella di lavoro della barra laterale.
  const folder = useAtomValue(workFolderAtom)
  const open = status !== 'idle'

  useEffect(() => {
    let alive = true
    void window.desktop.terminal
      .shells()
      .then((list) => {
        if (!alive) return
        setShells(list)
        const saved = read(SHELL_KEY)
        setShell((list.find((s) => s.id === saved) ?? list[0])?.id ?? '')
      })
      .catch(() => toast('error', 'Non riesco a leggere le shell disponibili.'))
    return () => {
      alive = false
    }
  }, [toast])

  const confirmEnd = async (action: string) =>
    status !== 'running' ||
    (await askConfirm({
      title: `${action} il terminale?`,
      text: 'I comandi in esecuzione verranno interrotti.',
      confirmLabel: action,
      danger: true,
    }))

  const start = async () => {
    if (shell && (await confirmEnd('Riavviare'))) await terminal.start(shell, folder)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-6 py-5">
      <PageHeader
        title="Terminale"
        text="La shell del computer dentro Dev Hub: resta aperta anche cambiando sezione."
      >
        <select
          aria-label="Shell"
          className={fieldFixed}
          value={shell}
          onChange={(e) => {
            setShell(e.target.value as TerminalShellId)
            write(SHELL_KEY, e.target.value)
          }}
        >
          {shells.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={btnPrimary}
          disabled={!shell || status === 'starting'}
          onClick={() => void start()}
        >
          {open ? <RotateCcw size={15} /> : <Play size={15} />} {open ? 'Riavvia' : 'Avvia terminale'}
        </button>
        <button
          type="button"
          className={btnSecondary}
          disabled={!open}
          onClick={() => void confirmEnd('Chiudere').then((ok) => ok && terminal.close())}
        >
          <X size={15} /> Chiudi
        </button>
      </PageHeader>
      <ActiveFolder folder={folder} empty="cartella utente" />
      {error && (
        <p role="alert" className="text-amber-300 text-sm">
          {error}
        </p>
      )}
      <TerminalPane terminal={terminal} empty="Nessun terminale aperto." />
    </div>
  )
}
