import type { GitRepo, HookResult } from '@shared/git'
import type { RebaseOntoPreview, RebaseOutcome } from '@shared/git-rebase'
import { useEffect, useRef, useState } from 'react'
import { askConfirm, btnDanger, btnPrimary, btnSecondary, Empty, field, useToast } from '../../components/ui'
import { cancelRunWithOutput, runWithOutput, useHookRun } from '../../lib/hook-runs'
import { cleanError } from './HistoryTab'
import { HookResults } from './HookOutput'
import { PushProgress } from './PushProgress'

/**
 * «Rebase su un ramo», come «Rebase current branch» di GitHub Desktop: scegli il ramo su cui riappoggiare il tuo,
 * vedi quanti commit verranno riapplicati, avvia; se ci sono conflitti si passa alla schermata di risoluzione
 * (Continua / Salta / Annulla) e, a fine lavoro, si propone il push forzato se i commit erano già pubblicati.
 */
export function RebaseOntoPanel({
  repo,
  branches,
  onOutcome,
}: {
  repo: GitRepo
  branches: string[]
  onOutcome: (o: RebaseOutcome) => void | Promise<void>
}) {
  const toast = useToast()
  const [base, setBase] = useState('')
  const [preview, setPreview] = useState<RebaseOntoPreview | null>(null)
  const [error, setError] = useState('')
  const [autostash, setAutostash] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ message: string; backupRef: string | null; needsForce: boolean } | null>(
    null,
  )
  const [pushing, setPushing] = useState(false)
  const [pushFailure, setPushFailure] = useState<{ message: string; hooks: HookResult[] } | null>(null)
  const pushScope = `${repo.id}:rebase-push`
  const running = useHookRun(pushScope)
  const live = running?.live ?? {}
  const busyNow = busy || running !== undefined
  const seq = useRef(0)

  useEffect(() => {
    if (!base) return
    const n = ++seq.current
    setPreview(null)
    setError('')
    window.desktop.git.rebase
      .ontoPreview(repo.id, base)
      .then((p) => n === seq.current && setPreview(p))
      .catch((e) => n === seq.current && setError(cleanError(e)))
  }, [base, repo.id])

  const start = async () => {
    if (!preview) return
    const published = preview.publishedCount > 0
    const ok = await askConfirm({
      title: `Spostare «${preview.branch}» su «${preview.base}»?`,
      text: `${preview.commits.length} commit verranno riapplicati sopra «${preview.base}». Salvo un backup per poter tornare indietro.${
        published
          ? ` Attenzione: ${preview.publishedCount} commit sono già pubblicati, dopo servirà un push forzato.`
          : ''
      }`,
      confirmLabel: 'Avvia il rebase',
      danger: published,
    })
    if (!ok) return
    setBusy(true)
    setDone(null)
    try {
      const o = await window.desktop.git.rebase.onto(repo.id, { base, autostash, allowPublished: published })
      if (o.done) {
        setDone({ message: o.message, backupRef: o.backupRef, needsForce: published })
        setPreview(null)
        setBase('')
      }
      await onOutcome(o)
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const forcePush = async () => {
    const ok = await askConfirm({
      title: 'Push forzato',
      text: 'Il push forzato sovrascrive la storia sul remoto. Si usa --force-with-lease: fallisce se qualcun altro ha pubblicato nel frattempo.',
      confirmLabel: 'Push forzato',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    setPushing(true)
    setPushFailure(null)
    try {
      const r = await runWithOutput(pushScope, (runId) =>
        window.desktop.git.sync.push(repo.id, { forceWithLease: true, skipHooks: false, runId }),
      )
      if (r.ok) {
        toast('success', r.message || 'Push forzato completato.')
        setDone((d) => (d ? { ...d, needsForce: false } : d))
      } else setPushFailure({ message: r.message, hooks: r.hooks })
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setPushing(false)
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {done && (
        <div className="border border-emerald-700/50 bg-emerald-950/30 p-3 text-emerald-200 text-sm">
          {done.message}
          {done.backupRef && (
            <>
              {' '}
              Per tornare indietro: <code className="font-mono">git reset --hard {done.backupRef}</code>
            </>
          )}
          {done.needsForce && (
            <div className="mt-2">
              I commit erano già pubblicati: per aggiornare il remoto serve un push forzato.{' '}
              <button type="button" className={btnDanger} disabled={busyNow} onClick={() => void forcePush()}>
                Push forzato (con lease)
              </button>
            </div>
          )}
        </div>
      )}
      {pushing && <PushProgress repo={repo} live={live} onCancel={() => cancelRunWithOutput(pushScope)} />}
      {pushFailure && (
        <div role="alert" className="space-y-2 border border-red-500/40 bg-red-950/20 p-3 text-sm">
          <p className="text-red-200">{pushFailure.message}</p>
          <HookResults results={pushFailure.hooks} />
        </div>
      )}
      <label className="flex max-w-sm flex-col gap-1 text-slate-400 text-xs">
        Sposta il ramo corrente sopra
        <select
          className={field}
          aria-label="Ramo su cui fare il rebase"
          value={base}
          onChange={(e) => setBase(e.target.value)}
        >
          <option value="">Scegli un ramo…</option>
          {branches.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </label>
      {!base && <Empty>Scegli il ramo (di solito main) su cui riappoggiare il tuo lavoro.</Empty>}
      {error && (
        <p role="alert" className="text-red-300 text-sm">
          {error}
        </p>
      )}
      {preview && (
        <section
          aria-label="Anteprima del rebase"
          className="flex flex-col gap-2 border border-slate-800 p-3 text-sm"
        >
          {preview.upToDate ? (
            <p className="text-emerald-300">
              «{preview.branch}» è già costruito sopra «{preview.base}»: non c’è niente da fare.
            </p>
          ) : (
            <p>
              <b>{preview.commits.length}</b>{' '}
              {preview.commits.length === 1 ? 'commit verrà riapplicato' : 'commit verranno riapplicati'}{' '}
              sopra «{preview.base}»
              {preview.behind > 0 && (
                <>
                  , che ha <b>{preview.behind}</b> {preview.behind === 1 ? 'commit' : 'commit'} che «
                  {preview.branch}» non ha ancora
                </>
              )}
              .
            </p>
          )}
          {preview.commits.length > 0 && (
            <ul
              aria-label="Commit da riapplicare"
              className="max-h-56 overflow-y-auto border border-slate-800"
            >
              {preview.commits.map((c) => (
                <li
                  key={c.hash}
                  className="flex items-center gap-2 border-slate-800 border-b p-2 last:border-b-0"
                >
                  <code className="font-mono text-slate-500 text-xs">{c.shortHash}</code>
                  <span className="truncate">{c.subject}</span>
                </li>
              ))}
            </ul>
          )}
          {preview.hasMerges && (
            <p className="text-slate-400 text-xs">
              Ci sono commit di merge: il rebase li mantiene (--rebase-merges).
            </p>
          )}
          {preview.publishedCount > 0 && (
            <p className="text-amber-300 text-xs">
              {preview.publishedCount} commit sono già pubblicati: dopo il rebase servirà un push forzato.
              {preview.protectedBranch && ' Su un ramo protetto non è consentito.'}
            </p>
          )}
          {preview.dirty && (
            <label className="flex items-center gap-2 text-amber-200 text-xs">
              <input type="checkbox" checked={autostash} onChange={(e) => setAutostash(e.target.checked)} />
              Ci sono modifiche non committate: accantonale e riapplicale alla fine
            </label>
          )}
          <div>
            <button
              type="button"
              className={btnPrimary}
              disabled={
                busyNow ||
                preview.upToDate ||
                (preview.dirty && !autostash) ||
                (preview.publishedCount > 0 && preview.protectedBranch)
              }
              onClick={() => void start()}
            >
              {busyNow ? 'Rebase in corso…' : `Rebase su ${preview.base}`}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}

export function RebaseModeSwitch({
  mode,
  onChange,
}: {
  mode: 'onto' | 'plan'
  onChange: (m: 'onto' | 'plan') => void
}) {
  return (
    <div role="group" aria-label="Tipo di rebase" className="flex gap-1">
      <button
        type="button"
        aria-pressed={mode === 'onto'}
        className={mode === 'onto' ? btnPrimary : btnSecondary}
        onClick={() => onChange('onto')}
      >
        Rebase su un ramo
      </button>
      <button
        type="button"
        aria-pressed={mode === 'plan'}
        className={mode === 'plan' ? btnPrimary : btnSecondary}
        onClick={() => onChange('plan')}
      >
        Riordina i commit
      </button>
    </div>
  )
}
