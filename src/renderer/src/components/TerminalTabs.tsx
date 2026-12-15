import { Plus, SquareTerminal, X } from 'lucide-react'
import type { TerminalGroup, TerminalTab } from '../lib/terminal-group'
import type { TerminalController } from '../lib/terminal-session'
import { TerminalPane } from './TerminalPane'
import { askConfirm, btnSecondary } from './ui'

/** Una scheda per terminale del gruppo, con chiusura: si può mettere in qualunque barra. */
export function TerminalTabStrip({ group }: { group: TerminalGroup }) {
  const { tabs, activeId } = group.useState()
  return (
    <div
      role="tablist"
      aria-label="Terminali aperti"
      className="flex min-w-0 items-center gap-1 overflow-x-auto"
    >
      {tabs.map((tab) => (
        <TabChip
          key={tab.id}
          tab={tab}
          selected={tab.id === activeId}
          onSelect={() => group.select(tab.id)}
          onClose={() => group.remove(tab.id)}
        />
      ))}
    </div>
  )
}

/** Il terminale attivo, con l'eventuale errore di avvio. */
export function TerminalTabBody({ group, emptyText }: { group: TerminalGroup; emptyText: string }) {
  const { tabs, activeId } = group.useState()
  const active = tabs.find((t) => t.id === activeId) ?? null
  if (!active) return <p className="p-4 text-slate-500 text-sm">{emptyText}</p>
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TabError terminal={active.terminal} />
      <TerminalPane key={active.id} terminal={active.terminal} empty={emptyText} />
    </div>
  )
}

/** Schede, terminale attivo e pulsante per aprirne un altro: per le sezioni con una pagina propria. */
export function TerminalTabs({
  group,
  newLabel,
  emptyText,
  onNew,
}: {
  group: TerminalGroup
  newLabel: string
  emptyText: string
  onNew: () => void
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center gap-2">
        <TerminalTabStrip group={group} />
        <button type="button" className={`${btnSecondary} shrink-0`} onClick={onNew}>
          <Plus size={14} /> {newLabel}
        </button>
      </div>
      <TerminalTabBody group={group} emptyText={emptyText} />
    </div>
  )
}

function TabError({ terminal }: { terminal: TerminalController }) {
  const { error } = terminal.useState()
  return error ? (
    <p role="alert" className="px-3 py-1 text-amber-300 text-sm">
      {error}
    </p>
  ) : null
}

function TabChip({
  tab,
  selected,
  onSelect,
  onClose,
}: {
  tab: TerminalTab
  selected: boolean
  onSelect: () => void
  onClose: () => void
}) {
  const { status, cwd } = tab.terminal.useState()
  const running = status === 'running' || status === 'starting'

  const close = async () => {
    if (running) {
      const ok = await askConfirm({
        title: `Chiudere «${tab.title}»?`,
        text: 'Il processo in esecuzione verrà interrotto.',
        confirmLabel: 'Chiudere',
        danger: true,
      })
      if (!ok) return
    }
    onClose()
  }

  return (
    <div
      className={`flex max-w-56 shrink-0 items-center gap-1 border px-3 py-2.5 text-xs ${selected ? 'border-emerald-400/60 bg-slate-800 text-white' : 'border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'}`}
    >
      <button
        type="button"
        role="tab"
        aria-selected={selected}
        title={cwd || tab.title}
        onClick={onSelect}
        className="flex min-w-0 items-center gap-1.5 text-left"
      >
        <SquareTerminal
          size={14}
          className={running ? 'shrink-0 text-emerald-400' : 'shrink-0 text-slate-500'}
        />
        <span className="truncate">{tab.title}</span>
        {status === 'exited' && <span className="shrink-0 text-slate-500">terminato</span>}
      </button>
      <button
        type="button"
        className="press text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-40"
        aria-label={`Chiudi ${tab.title}`}
        onClick={() => void close()}
      >
        <X size={14} />
      </button>
    </div>
  )
}
