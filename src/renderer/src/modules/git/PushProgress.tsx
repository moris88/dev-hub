import type { GitRepo, HookCommand } from '@shared/git'
import {
  COMMIT_OUTPUT_ID,
  NATIVE_COMMIT_ID,
  NATIVE_PRE_PUSH_ID,
  pushStepStates,
  SYNC_OUTPUT_ID,
} from '@shared/git-push'
import { CircleCheck, Clock, Loader2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { btnDanger } from '../../components/ui'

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
      className="max-h-56 overflow-auto whitespace-pre-wrap wrap-break-word border-slate-800 border-t bg-slate-950 px-3 py-2 font-mono text-slate-300 text-xs"
    >
      {text.replace(/\r(?!\n)/g, '\n')}
    </pre>
  )
}

interface ProgressCopy {
  label: string
  listLabel: string
  running: string
  native: string
  final: string
}

interface ProgressProps {
  hooks: HookCommand[]
  live: Record<string, string>
  nativeId: string
  finalId: string
  copy: ProgressCopy
  /** Ferma i controlli in corso: l'operazione non prosegue. */
  onCancel?: () => void
  /** Quale commit è in corso, se l'operazione ne crea più d'uno. */
  context?: string
}

/**
 * Riquadro mostrato durante push e commit quando ci sono controlli (di Dev Hub o di Git/husky):
 * dice che un comando sta girando, quale, da quanto, e ne mostra l'output.
 */
function HookProgress({ hooks, live, nativeId, finalId, copy, onCancel, context }: ProgressProps) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [])

  const native = nativeId in live
  if (!hooks.length && !native) return null
  const states = pushStepStates(
    hooks.map((h) => h.id),
    live,
    finalId,
  )
  const finishing = finalId in live
  const title = !finishing ? copy.running : native ? copy.native : copy.final

  return (
    <section aria-label={copy.label} className="border border-sky-500/40 bg-slate-900 text-sm">
      {context && <p className="px-3 pt-2 font-medium text-sky-200 text-xs">{context}</p>}
      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
        <Loader2 size={15} className="animate-spin text-sky-300" />
        <p role="status" className="font-medium">
          {title}
        </p>
        <span className="text-slate-400 text-xs">{seconds} s</span>
        {onCancel && (
          <button type="button" className={`${btnDanger} ml-auto`} onClick={onCancel}>
            Interrompi
          </button>
        )}
        <p className="w-full text-slate-400 text-xs">Può richiedere qualche minuto: attendi la fine.</p>
      </div>
      <ul aria-label={copy.listLabel}>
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
      {finishing && <Terminal text={live[finalId] ?? ''} />}
    </section>
  )
}

const PUSH_COPY: ProgressCopy = {
  label: 'Avanzamento del push',
  listLabel: 'Controlli pre-push',
  running: 'Controlli pre-push in esecuzione: il codice non è ancora stato inviato',
  native: 'Git sta eseguendo l’hook pre-push della repo e poi invia il codice',
  final: 'Controlli pre-push terminati: invio al remoto…',
}

const COMMIT_COPY: ProgressCopy = {
  label: 'Avanzamento del commit',
  listLabel: 'Controlli pre-commit e commit-msg',
  running: 'Controlli pre-commit e commit-msg in esecuzione: il commit non è ancora stato creato',
  native: 'Git sta eseguendo gli hook pre-commit/commit-msg della repo e poi crea il commit',
  final: 'Controlli terminati: creazione del commit…',
}

/** Avanzamento del push con i controlli pre-push. */
export function PushProgress({
  repo,
  live,
  onCancel,
}: {
  repo: GitRepo
  live: Record<string, string>
  onCancel?: () => void
}) {
  return (
    <HookProgress
      hooks={repo.hooks.prePush.filter((h) => h.enabled)}
      live={live}
      nativeId={NATIVE_PRE_PUSH_ID}
      finalId={SYNC_OUTPUT_ID}
      copy={PUSH_COPY}
      onCancel={onCancel}
    />
  )
}

/** Avanzamento del commit con i controlli pre-commit e commit-msg (in quest'ordine). */
export function CommitProgress({
  repo,
  live,
  onCancel,
  step,
}: {
  repo: GitRepo
  live: Record<string, string>
  onCancel?: () => void
  step?: string
}) {
  return (
    <HookProgress
      hooks={repo.hooks.preCommit.concat(repo.hooks.commitMsg).filter((h) => h.enabled)}
      live={live}
      nativeId={NATIVE_COMMIT_ID}
      finalId={COMMIT_OUTPUT_ID}
      copy={COMMIT_COPY}
      onCancel={onCancel}
      context={step}
    />
  )
}
