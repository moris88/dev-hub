import type { TerminalShell, TerminalShellId } from '@shared/terminal'
import { useAtomValue } from 'jotai'
import { SquareTerminal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ActiveFolder } from '../../components/ActiveFolder'
import { TerminalTabs } from '../../components/TerminalTabs'
import { PageHeader, useToast } from '../../components/ui'
import { createTerminalGroup } from '../../lib/terminal-group'
import { workFolderAtom } from '../../store/workFolder'
import { FolderMenus } from '../ide/FolderMenus'

/** I terminali della sezione: restano aperti cambiando sezione. */
const terminals = createTerminalGroup({ place: { view: 'terminal' } })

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

/** Strumenti → Terminale: più shell del computer dentro l'app, ognuna in una sua scheda. */
export function TerminalTool() {
  const toast = useToast()
  const [shells, setShells] = useState<TerminalShell[]>([])
  const [shell, setShell] = useState<TerminalShellId | ''>('')
  // La cartella di partenza è la cartella di lavoro della barra laterale.
  const folder = useAtomValue(workFolderAtom)
  const { tabs } = terminals.useState()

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

  const openNew = () => {
    if (!shell) return
    void terminals
      .add(`Terminale ${tabs.length + 1}`, folder || 'cartella utente')
      .terminal.start(shell, folder)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-6 py-5">
      <PageHeader
        title="Terminale"
        text="Le shell del computer dentro Dev Hub: ogni terminale è indipendente e resta aperto anche cambiando sezione."
      >
        <FolderMenus
          dir={folder}
          current="terminal"
          altro={
            shells.length > 0
              ? [
                  {
                    title: 'Shell',
                    items: shells.map((s) => ({
                      label: s.label,
                      icon: SquareTerminal,
                      selected: s.id === shell,
                      onSelect: () => {
                        setShell(s.id)
                        write(SHELL_KEY, s.id)
                      },
                    })),
                  },
                ]
              : []
          }
        />
      </PageHeader>
      <ActiveFolder folder={folder} empty="cartella utente" />
      <TerminalTabs
        group={terminals}
        newLabel="Nuovo terminale"
        emptyText="Nessun terminale aperto: premi «Nuovo terminale»."
        onNew={openNew}
      />
    </div>
  )
}
