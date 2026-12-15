import { Bug, Save, Search, Sparkles, Terminal, Undo2 } from 'lucide-react'
import { btnPrimary, btnSecondary, iconBtn } from '../../components/ui'

/** Barra sopra l'editor: percorso del file e le azioni su di esso. */
export function IdeFileBar({
  path,
  dirty,
  saving,
  debuggable,
  onFind,
  onDebugger,
  onAi,
  onClaude,
  claudeOpen,
  onReload,
  onSave,
}: {
  path: string
  dirty: boolean
  saving: boolean
  /** Il pulsante «Debugger» compare solo sui file JavaScript/TypeScript. */
  debuggable: boolean
  onFind: () => void
  onDebugger: () => void
  onAi: () => void
  /** Apre il pannello di Claude Code a destra, nella cartella del progetto. */
  onClaude: () => void
  /** Col pannello di Claude già aperto il pulsante si nasconde. */
  claudeOpen: boolean
  onReload: () => void
  onSave: () => void
}) {
  return (
    <div className="flex items-center gap-2 border-slate-800 border-b px-3 py-1.5">
      <span className="min-w-0 flex-1 truncate font-mono text-slate-500 text-xs" title={path}>
        {path.includes('/') ? `${path.slice(0, path.lastIndexOf('/'))}/` : ''}
        {dirty && <span className="ml-2 font-sans text-amber-400">● non salvato</span>}
      </span>
      <button
        type="button"
        className={iconBtn}
        title="Cerca nel file (Ctrl+F)"
        aria-label="Cerca nel file"
        onClick={onFind}
      >
        <Search size={14} />
      </button>
      {debuggable && (
        <button
          type="button"
          className={btnSecondary}
          title="Inserisce «debugger» alla riga del cursore: il frontend si ferma lì con gli strumenti di sviluppo aperti"
          onClick={onDebugger}
        >
          <Bug size={14} /> Debugger
        </button>
      )}
      <button type="button" className={btnSecondary} onClick={onAi}>
        <Sparkles size={14} /> Assistente AI
      </button>
      {!claudeOpen && (
        <button
          type="button"
          className={btnSecondary}
          title="Apre Claude Code a destra, nella cartella del progetto"
          onClick={onClaude}
        >
          <Terminal size={14} /> Claude
        </button>
      )}
      <button
        type="button"
        className={iconBtn}
        title="Ricarica da disco"
        aria-label="Ricarica da disco"
        onClick={onReload}
      >
        <Undo2 size={14} />
      </button>
      <button type="button" className={btnPrimary} disabled={!dirty || saving} onClick={onSave}>
        <Save size={14} /> Salva
      </button>
    </div>
  )
}
