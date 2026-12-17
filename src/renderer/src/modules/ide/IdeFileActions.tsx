import { shortcutLabel } from '@shared/shortcuts'
import { Braces, Bug, Ellipsis, Save, Search, Sparkles, Terminal, Undo2 } from 'lucide-react'
import { MenuButton, type MenuEntry } from '../../components/MenuButton'
import { btnPrimary } from '../../components/ui'
import { useShortcuts } from '../../lib/useShortcuts'

/**
 * Azioni sul file aperto, nella riga delle schede dopo «Chiudi tutte le schede».
 * Le azioni stanno sempre in un menu «⋯» a tendina, come «Apri in…» di Git. Salva resta visibile.
 */
export function IdeFileActions({
  dirty,
  saving,
  debuggable,
  onFind,
  onDebugger,
  onLog,
  onAi,
  onClaude,
  claudeOpen,
  onReload,
  onSave,
}: {
  dirty: boolean
  saving: boolean
  /** I pulsanti di debug compaiono solo sui file JavaScript/TypeScript. */
  debuggable: boolean
  onFind: () => void
  onDebugger: () => void
  /** Inserisce `console.log('[DEBUG]')` alla riga del cursore. */
  onLog: () => void
  onAi: () => void
  /** Apre il pannello di Claude Code a destra, nella cartella del progetto. */
  onClaude: () => void
  /** Col pannello di Claude già aperto la voce si nasconde. */
  claudeOpen: boolean
  onReload: () => void
  onSave: () => void
}) {
  const shortcuts = useShortcuts()
  // Una sola lista: la usano sia i pulsanti larghi sia il menu stretto.
  const entries: MenuEntry[] = [
    {
      label: `Cerca nel file (${shortcutLabel(shortcuts.find)})`,
      icon: Search,
      hint: 'Cerca un testo nel file aperto e sostituiscilo',
      onSelect: onFind,
    },
    ...(debuggable
      ? [
          {
            label: 'Inserisce «debugger»',
            icon: Bug,
            hint: 'Alla riga del cursore: il frontend si ferma lì con gli strumenti di sviluppo aperti',
            onSelect: onDebugger,
          },
          {
            label: 'Inserisce un log di debug',
            icon: Braces,
            hint: "console.log('[DEBUG]') alla riga del cursore",
            onSelect: onLog,
          },
        ]
      : []),
    {
      label: "Attiva l'assistente AI",
      icon: Sparkles,
      hint: "Chiede all'assistente di modificare il file aperto",
      onSelect: onAi,
    },
    ...(claudeOpen
      ? []
      : [
          {
            label: 'Apri Claude Code a destra',
            icon: Terminal,
            hint: 'Nella cartella del progetto',
            onSelect: onClaude,
          },
        ]),
    {
      label: 'Ricarica da disco',
      icon: Undo2,
      hint: 'Riprende il contenuto salvato, scartando le modifiche non salvate',
      onSelect: onReload,
    },
  ]

  return (
    <div className="flex shrink-0 items-center gap-2 px-2">
      <MenuButton
        label="Azioni del file"
        icon={Ellipsis}
        iconOnly
        title="Azioni del file"
        groups={[{ items: entries }]}
      />
      <button
        type="button"
        className={btnPrimary}
        title="Salva il file"
        aria-label="Salva il file"
        disabled={!dirty || saving}
        onClick={onSave}
      >
        <Save size={14} />
      </button>
    </div>
  )
}
