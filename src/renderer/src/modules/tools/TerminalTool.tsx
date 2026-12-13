import type { TerminalShell, TerminalShellId } from '@shared/terminal'
import { useAtom } from 'jotai'
import { FolderOpen, Play, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { TerminalPane } from '../../components/TerminalPane'
import { askConfirm, btnPrimary, btnSecondary, field, fieldFixed, useToast } from '../../components/ui'
import { createTerminalController } from '../../lib/terminal-session'
import { pendingTerminalDirAtom } from '../../store/atoms'

const terminal = createTerminalController({
  info: {
    place: { view: 'terminal' },
    label: (cwd) => ({ title: 'Terminale', detail: cwd || 'cartella utente' }),
  },
})

/** Cartella del terminale: anche «Apri terminale» dell'IDE la imposta prima di aprire lo strumento. */
export const FOLDER_KEY = 'devhub.terminal.dir'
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
  const [folder, setFolder] = useState(() => read(FOLDER_KEY))
  const autoStarted = useRef(false)
  // Cartella arrivata dal Worktree o dall'IDE: si imposta, il terminale non parte da solo.
  const [wantedDir, setWantedDir] = useAtom(pendingTerminalDirAtom)
  useEffect(() => {
    if (wantedDir === null) return
    setWantedDir(null)
    setFolder(wantedDir)
    write(FOLDER_KEY, wantedDir)
  }, [wantedDir, setWantedDir])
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

  // entrando la prima volta il terminale parte da solo; se è già aperto si ritrova com'era
  useEffect(() => {
    if (!shell || autoStarted.current) return
    autoStarted.current = true
    if (status === 'idle') void terminal.start(shell, folder.trim())
  }, [shell, status, folder])

  const changeFolder = (value: string) => {
    setFolder(value)
    write(FOLDER_KEY, value)
  }

  const confirmEnd = async (action: string) =>
    status !== 'running' ||
    (await askConfirm({
      title: `${action} il terminale?`,
      text: 'I comandi in esecuzione verranno interrotti.',
      confirmLabel: action,
      danger: true,
    }))

  const pick = async () => {
    try {
      const chosen = await window.desktop.terminal.pickFolder()
      if (!chosen) return
      changeFolder(chosen)
      // la cartella scelta vale subito: la shell riparte da lì
      if (shell && (await confirmEnd('Riavviare'))) await terminal.start(shell, chosen)
    } catch {
      toast('error', 'Non riesco ad aprire la scelta della cartella.')
    }
  }

  const start = async () => {
    if (shell && (await confirmEnd('Riavviare'))) await terminal.start(shell, folder.trim())
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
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
        <input
          aria-label="Cartella di partenza"
          className={`${field} min-w-48 flex-1 font-mono`}
          placeholder="Cartella di partenza (vuota = cartella utente)"
          spellCheck={false}
          value={folder}
          onChange={(e) => changeFolder(e.target.value)}
        />
        <button type="button" className={btnSecondary} onClick={() => void pick()}>
          <FolderOpen size={15} /> Scegli cartella…
        </button>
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
      </div>
      {error && (
        <p role="alert" className="text-amber-300 text-sm">
          {error}
        </p>
      )}
      <TerminalPane terminal={terminal} empty="Nessun terminale aperto." />
    </div>
  )
}
