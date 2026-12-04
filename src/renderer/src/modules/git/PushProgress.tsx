import type { GitRepo } from '@shared/git'
import { NATIVE_PRE_PUSH_ID, pushStepStates, SYNC_OUTPUT_ID } from '@shared/git-push'
import { CircleCheck, Clock, Loader2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

const STATE_LABEL = { waiting: 'in attesa', running: 'in esecuzione…', done: 'terminato' } as const

function Terminal({ text }: { text: string }) {
  const ref = useRef<HTMLPreElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: segue ogni nuovo pezzo di output
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight
  }, [text])
  if (!text.trim()) return null
  return (
    <pre
      ref={ref}
      role="log"
      aria-label="Output del comando"
      className="max-h-56 overflow-auto whitespace-pre-wrap break-words border-slate-800 border-t bg-slate-950 px-3 py-2 font-mono text-slate-300 text-xs"
    >
      {text.replace(/\r(?!\n)/g, '\n')}
    </pre>
  )
}

/**
 * Riquadro mostrato durante un push quando ci sono controlli pre-push (di Dev Hub o di Git/husky):
 * dice che un comando sta girando, quale, da quanto, e ne mostra l'output.
 */
export function PushProgress({ repo, live }: { repo: GitRepo; live: Record<string, string> }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [])

  const hooks = repo.hooks.prePush.filter((h) => h.enabled)
  const native = NATIVE_PRE_PUSH_ID in live
  if (!hooks.length && !native) return null
  const states = pushStepStates(
    hooks.map((h) => h.id),
    live,
  )
  const sending = SYNC_OUTPUT_ID in live
  const title = !sending
    ? 'Controlli pre-push in esecuzione: il codice non è ancora stato inviato'
    : native
      ? 'Git sta eseguendo l’hook pre-push della repo e poi invia il codice'
      : 'Controlli pre-push terminati: invio al remoto…'

  return (
    <section aria-label="Avanzamento del push" className="border border-sky-500/40 bg-slate-900 text-sm">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
        <Loader2 size={15} className="animate-spin text-sky-300" />
        <p role="status" className="font-medium">
          {title}
        </p>
        <span className="text-slate-400 text-xs">{seconds} s</span>
        <p className="w-full text-slate-400 text-xs">Può richiedere qualche minuto: attendi la fine.</p>
      </div>
      <ul aria-label="Controlli pre-push">
        {hooks.map((h, i) => {
          const state = states[i] ?? 'waiting'
          return (
            <li key={h.id} className="border-slate-800 border-t">
              <p className="flex flex-wrap items-center gap-2 px-3 py-2">
                {state === 'running' ? (
                  <Loader2 size={14} className="animate-spin text-sky-300" />
                ) : state === 'done' ? (
                  <CircleCheck size={14} className="text-slate-400" />
                ) : (
                  <Clock size={14} className="text-slate-500" />
                )}
                <span className="font-medium">{h.label || h.command}</span>
                <span className="text-slate-400 text-xs">{STATE_LABEL[state]}</span>
                <code className="w-full truncate text-slate-500 text-xs" title={h.command}>
                  $ {h.command}
                </code>
              </p>
              <Terminal text={live[h.id] ?? ''} />
            </li>
          )
        })}
      </ul>
      {sending && <Terminal text={live[SYNC_OUTPUT_ID] ?? ''} />}
    </section>
  )
}
