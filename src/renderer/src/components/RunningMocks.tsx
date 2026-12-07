import type { MockServerState } from '@shared/api-mock'
import { useSetAtom } from 'jotai'
import { Power } from 'lucide-react'
import { useEffect, useState } from 'react'
import { viewAtom } from '../store/atoms'
import { btnSecondary } from './ui'

const POLL_MS = 2000

/** Nella barra laterale: il mock server quando è in funzione, per tornarci o fermarlo. */
export function RunningMocks({ compact = false }: { compact?: boolean }) {
  const setView = useSetAtom(viewAtom)
  const [state, setState] = useState<MockServerState | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    const poll = () =>
      window.desktop.apiMockServer
        .state()
        .then((s) => alive && setState(s))
        .catch(() => undefined)
    poll()
    const timer = window.setInterval(poll, POLL_MS)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [])

  if (!state?.running) return null

  if (compact)
    return (
      <section
        aria-label="Mock server in funzione"
        className="flex shrink-0 flex-col items-center border-slate-800 border-t py-2"
      >
        <button
          type="button"
          aria-label={`Vai al mock server sulla porta ${state.port}`}
          title={`Mock server 127.0.0.1:${state.port} — ${state.log.length} richieste`}
          className="relative p-2 text-slate-300 hover:bg-slate-800 hover:text-slate-100"
          onClick={() => setView('api')}
        >
          <Power size={24} />
          <span
            aria-hidden="true"
            className="absolute top-0.5 right-0.5 size-2 animate-pulse rounded-full bg-amber-400"
          />
        </button>
      </section>
    )

  const stop = async () => {
    setBusy(true)
    try {
      setState(await window.desktop.apiMockServer.stop())
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Mock server in funzione" className="shrink-0 border-slate-800 border-t px-2 py-2">
      <p className="flex items-center gap-2 px-1 pb-1 font-medium text-amber-300 text-xs">
        <span aria-hidden="true" className="size-2 shrink-0 animate-pulse rounded-full bg-amber-400" />
        Mock server attivo
      </p>
      <div className="flex items-center gap-1 border border-slate-800 px-2 py-1">
        <button
          type="button"
          aria-label={`Vai al mock server sulla porta ${state.port}`}
          className="flex min-w-0 flex-1 items-center gap-2 text-left hover:text-slate-100"
          onClick={() => setView('api')}
        >
          <Power size={14} className="shrink-0 text-slate-400" />
          <span className="min-w-0">
            <span className="block truncate text-slate-200 text-xs">127.0.0.1:{state.port}</span>
            <span className="block truncate text-[11px] text-slate-500">
              {state.log.length} richieste ricevute
            </span>
          </span>
        </button>
        <button
          type="button"
          className={btnSecondary}
          disabled={busy}
          onClick={() => void stop()}
          aria-label="Ferma il mock server"
        >
          Ferma
        </button>
      </div>
    </section>
  )
}
