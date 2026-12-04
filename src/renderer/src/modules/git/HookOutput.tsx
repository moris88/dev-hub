import { stripAnsi } from '@shared/ansi'
import type { HookResult } from '@shared/git'
import { CircleCheck, CircleMinus, CircleX, Clock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

/** Raccoglie l'output in diretta dei comandi di un'operazione (filtrato per `runId`). */
export function useHookOutput() {
  const [live, setLive] = useState<Record<string, string>>({})
  const runId = useRef('')
  useEffect(
    () =>
      window.desktop.onGitOutput((event) => {
        if (event.runId !== runId.current) return
        // Si ripulisce tutto il testo accumulato: un codice colore può arrivare spezzato in due eventi.
        setLive((all) => ({ ...all, [event.hookId]: stripAnsi((all[event.hookId] ?? '') + event.text) }))
      }),
    [],
  )
  const begin = () => {
    runId.current = crypto.randomUUID()
    setLive({})
    return runId.current
  }
  return { live, begin }
}

const ICON = {
  ok: <CircleCheck size={15} className="text-emerald-300" />,
  failed: <CircleX size={15} className="text-red-300" />,
  timeout: <Clock size={15} className="text-red-300" />,
  skipped: <CircleMinus size={15} className="text-slate-500" />,
} as const

const LABEL = { ok: 'riuscito', failed: 'fallito', timeout: 'tempo scaduto', skipped: 'saltato' } as const

function Output({ text }: { text: string }) {
  return (
    <pre className="max-h-56 overflow-auto whitespace-pre-wrap border-slate-800 border-t bg-slate-950 px-3 py-2 font-mono text-slate-300 text-xs">
      {stripAnsi(text).trim() || '(nessun output)'}
    </pre>
  )
}

/** Esito dei comandi di una fase: quelli falliti si aprono da soli, gli altri si espandono con un clic. */
export function HookResults({ results }: { results: HookResult[] }) {
  if (!results.length) return null
  return (
    <ul aria-label="Esito dei comandi" className="space-y-2">
      {results.map((r) => (
        <li key={r.id} className="border border-slate-800 text-sm">
          <details open={r.status === 'failed' || r.status === 'timeout'}>
            <summary className="flex cursor-pointer items-center gap-2 px-3 py-2">
              {ICON[r.status]}
              <span className="font-medium">{r.label || r.command}</span>
              <span className="text-slate-400 text-xs">
                {LABEL[r.status]}
                {r.status === 'failed' && !r.blocking ? ' (solo avviso)' : ''}
                {r.status !== 'skipped' ? ` · ${(r.durationMs / 1000).toFixed(1)} s` : ''}
              </span>
            </summary>
            <p className="truncate px-3 pb-2 font-mono text-slate-500 text-xs" title={r.command}>
              $ {r.command}
            </p>
            {r.status !== 'skipped' && <Output text={r.output} />}
          </details>
        </li>
      ))}
    </ul>
  )
}

/** Output in diretta mentre i comandi girano. */
export function HookLive({
  items,
  live,
}: {
  items: { id: string; label: string; command: string }[]
  live: Record<string, string>
}) {
  return (
    <ul aria-label="Comandi in esecuzione" className="space-y-2">
      {items.map((h) => (
        <li key={h.id} className="border border-slate-800 text-sm">
          <p className="flex items-center gap-2 px-3 py-2">
            <Clock size={15} className="animate-pulse text-sky-300" />
            <span className="font-medium">{h.label || h.command}</span>
          </p>
          {live[h.id] && <Output text={live[h.id] ?? ''} />}
        </li>
      ))}
    </ul>
  )
}
