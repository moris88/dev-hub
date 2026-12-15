import { X, XSquare } from 'lucide-react'
import type { ReactNode } from 'react'
import { iconBtn } from '../../components/ui'

export interface IdeTab {
  path: string
  dirty: boolean
}

/** Schede dei file aperti, come in VS Code: clic per attivare, X o clic centrale per chiudere. */
export function IdeTabs({
  tabs,
  active,
  onSelect,
  onClose,
  onCloseAll,
  actions,
}: {
  tabs: IdeTab[]
  active: string | null
  onSelect: (path: string) => void
  onClose: (path: string) => void
  onCloseAll: () => void
  /** Azioni sul file attivo: stanno nella stessa riga, dopo «Chiudi tutte le schede». */
  actions?: ReactNode
}) {
  return (
    <div className="flex shrink-0 border-slate-800 border-b">
      <div role="tablist" aria-label="File aperti" className="flex min-w-0 flex-1 overflow-x-auto">
        {tabs.map((t) => {
          const on = t.path === active
          const name = t.path.split('/').pop() ?? t.path
          return (
            <div
              key={t.path}
              title={t.path}
              className={`group flex shrink-0 items-center gap-1 border-slate-800 border-r border-t-2 pr-1 pl-3 text-sm ${
                on
                  ? 'border-t-emerald-400 bg-canvas text-white'
                  : 'border-t-transparent text-slate-400 hover:text-slate-100'
              }`}
              onAuxClick={(e) => {
                if (e.button === 1) onClose(t.path)
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={on}
                className="py-1.5 font-mono"
                onClick={() => onSelect(t.path)}
              >
                {name}
              </button>
              <button
                type="button"
                aria-label={`Chiudi ${t.path}`}
                title={t.dirty ? 'Non salvato — chiudi' : 'Chiudi'}
                className="relative flex h-5 w-5 items-center justify-center hover:bg-slate-800"
                onClick={() => onClose(t.path)}
              >
                {t.dirty && <span className="absolute text-amber-400 group-hover:hidden">●</span>}
                <X
                  size={13}
                  className={t.dirty ? 'hidden group-hover:block' : on ? '' : 'invisible group-hover:visible'}
                />
              </button>
            </div>
          )
        })}
      </div>
      <button
        type="button"
        className={`${iconBtn} m-1 shrink-0`}
        aria-label="Chiudi tutte le schede"
        title="Chiudi tutte le schede"
        onClick={onCloseAll}
      >
        <XSquare size={15} />
      </button>
      {actions}
    </div>
  )
}
