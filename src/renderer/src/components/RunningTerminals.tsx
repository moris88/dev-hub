import { useSetAtom } from 'jotai'
import { SquareTerminal, X } from 'lucide-react'
import { type RunningTerminal, useRunningTerminals } from '../lib/terminal-session'
import { pendingScriptsAtom, pendingToolAtom, viewAtom } from '../store/atoms'
import { askConfirm, iconBtnDanger } from './ui'

/** Nella barra laterale: i terminali ancora in esecuzione, per andarci o chiuderli. */
export function RunningTerminals({ compact = false }: { compact?: boolean }) {
  const terminals = useRunningTerminals()
  const setView = useSetAtom(viewAtom)
  const setTool = useSetAtom(pendingToolAtom)
  const setScripts = useSetAtom(pendingScriptsAtom)

  if (terminals.length === 0) return null

  const go = (t: RunningTerminal) => {
    if (t.place.view === 'tools') setTool(t.place.tool ?? 'terminal')
    if (t.place.view === 'git') setScripts(t.place.repoId)
    setView(t.place.view)
  }

  const close = async (t: RunningTerminal) => {
    const ok = await askConfirm({
      title: `Chiudere «${t.title}»?`,
      text: `${t.detail}. I comandi in esecuzione verranno interrotti.`,
      confirmLabel: 'Termina',
      danger: true,
    })
    if (ok) t.close()
  }

  if (compact)
    return (
      <section
        aria-label="Terminali in esecuzione"
        className="flex shrink-0 flex-col items-center gap-1 border-slate-800 border-t py-2"
      >
        {terminals.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-label={`Vai a ${t.title} (${t.detail})`}
            title={`${t.title} — ${t.detail}`}
            className="relative p-2 text-slate-300 hover:bg-slate-800 hover:text-slate-100"
            onClick={() => go(t)}
          >
            <SquareTerminal size={24} />
            <span
              aria-hidden="true"
              className="absolute top-0.5 right-0.5 size-2 animate-pulse rounded-full bg-amber-400"
            />
          </button>
        ))}
      </section>
    )

  return (
    <section aria-label="Terminali in esecuzione" className="shrink-0 border-slate-800 border-t px-2 py-2">
      <p className="flex items-center gap-2 px-1 pb-1 font-medium text-amber-300 text-xs">
        <span aria-hidden="true" className="size-2 shrink-0 animate-pulse rounded-full bg-amber-400" />
        {terminals.length === 1 ? '1 terminale aperto' : `${terminals.length} terminali aperti`}
      </p>
      <ul className="max-h-36 space-y-1 overflow-y-auto">
        {terminals.map((t) => (
          <li key={t.key} className="flex items-center border border-slate-800">
            <button
              type="button"
              aria-label={`Vai a ${t.title} (${t.detail})`}
              title={t.detail}
              className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1 text-left hover:bg-slate-800"
              onClick={() => go(t)}
            >
              <SquareTerminal size={14} className="shrink-0 text-slate-400" />
              <span className="min-w-0">
                <span className="block truncate text-slate-200 text-xs">{t.title}</span>
                {/* da destra: di un percorso lungo interessa la fine */}
                <span className="block truncate text-left text-[11px] text-slate-500" dir="rtl">
                  <bdi dir="ltr">{t.detail}</bdi>
                </span>
              </span>
            </button>
            <button
              type="button"
              className={iconBtnDanger}
              aria-label={`Termina ${t.title} (${t.detail})`}
              title="Chiudi il terminale"
              onClick={() => void close(t)}
            >
              <X size={13} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
