import type { GitRepo, GitStatus, HookResult } from '@shared/git'
import { PULL_STRATEGIES, type PullStrategy, type SyncOutcome } from '@shared/git-branch'
import { ArrowDown, ArrowUp, CloudDownload, Info } from 'lucide-react'
import { useState } from 'react'
import { askConfirm, btnSecondary, useToast } from '../../components/ui'
import { HookResults, useHookOutput } from './HookOutput'
import { PushProgress } from './PushProgress'

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

const lastLine = (text = '') =>
  text
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .pop() ?? ''

type Action = 'fetch' | 'pull' | 'push'

/** Fetch, pull e push con la strategia scelta per la repo e l'output in diretta. */
export function SyncBar({
  repo,
  status,
  onChanged,
  onRepoChanged,
}: {
  repo: GitRepo
  status: GitStatus | null
  onChanged: () => void | Promise<void>
  onRepoChanged: () => void | Promise<void>
}) {
  const toast = useToast()
  const { live, begin } = useHookOutput()
  const [busy, setBusy] = useState<Action | null>(null)
  const [failure, setFailure] = useState<{ message: string; hooks: HookResult[]; rejected: boolean } | null>(
    null,
  )

  const handle = async (action: Action, call: (runId: string) => Promise<SyncOutcome>) => {
    setBusy(action)
    setFailure(null)
    try {
      const outcome = await call(begin())
      if (outcome.ok) toast('success', outcome.message)
      else
        setFailure({
          message: outcome.message,
          hooks: outcome.hooks,
          rejected: /pull/i.test(outcome.message) && action === 'push',
        })
      await onChanged()
      return outcome
    } catch (e) {
      setFailure({ message: cleanError(e), hooks: [], rejected: false })
      return null
    } finally {
      setBusy(null)
    }
  }

  const fetchAll = () => handle('fetch', (runId) => window.desktop.git.sync.fetch(repo.id, runId))

  const pull = async () => {
    const outcome = await handle('pull', (runId) =>
      window.desktop.git.sync.pull(repo.id, { autostash: false, runId }),
    )
    if (outcome && !outcome.ok && outcome.reason === 'dirty') {
      setFailure(null)
      const ok = await askConfirm({
        title: 'Modifiche non committate',
        text: 'Ci sono modifiche non committate. Vuoi accantonarle, aggiornare e riapplicarle?',
        confirmLabel: 'Accantona e aggiorna',
      })
      if (ok)
        await handle('pull', (runId) => window.desktop.git.sync.pull(repo.id, { autostash: true, runId }))
    }
  }

  const push = () =>
    handle('push', (runId) =>
      window.desktop.git.sync.push(repo.id, { forceWithLease: false, skipHooks: false, runId }),
    )

  const forcePush = async () => {
    const ok = await askConfirm({
      title: 'Push forzato',
      text: (
        <div className="space-y-2">
          <p>
            Il push forzato <b>sovrascrive la storia sul remoto</b>. Si usa <code>--force-with-lease</code>:
            fallisce se qualcun altro ha pubblicato nel frattempo.
          </p>
          <p>Procedere solo se hai riscritto i tuoi commit di proposito (rebase, amend).</p>
        </div>
      ),
      confirmLabel: 'Forza il push',
      danger: true,
    })
    if (ok)
      await handle('push', (runId) =>
        window.desktop.git.sync.push(repo.id, { forceWithLease: true, skipHooks: false, runId }),
      )
  }

  const changeStrategy = async (pullStrategy: PullStrategy) => {
    try {
      await window.desktop.git.repos.update({ ...repo, pullStrategy })
      await onRepoChanged()
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  // un ramo mai pubblicato non ha upstream: si contano i commit che il remoto non ha
  const unpublished = status && !status.upstream ? status.unpublished : undefined
  const ahead = unpublished ?? status?.ahead ?? 0
  const pushTitle =
    unpublished !== undefined
      ? `Ramo non ancora pubblicato: ${ahead} commit da inviare`
      : ahead > 0
        ? `${ahead} commit da inviare`
        : 'Nessun commit da inviare'
  const behind = status?.behind ?? 0
  const disabled = busy !== null || !status

  return (
    <div className="space-y-2">
      <div role="group" aria-label="Sincronizzazione" className="flex flex-wrap items-center gap-2">
        <button type="button" className={btnSecondary} disabled={disabled} onClick={() => void fetchAll()}>
          <CloudDownload size={14} /> {busy === 'fetch' ? 'Fetch…' : 'Fetch'}
        </button>
        <span className="flex items-center gap-1">
          <button type="button" className={btnSecondary} disabled={disabled} onClick={() => void pull()}>
            <ArrowDown size={14} /> {busy === 'pull' ? 'Pull…' : 'Pull'}
            {behind > 0 && <span className="text-sky-300">↓{behind}</span>}
          </button>
          <select
            aria-label="Strategia di pull"
            title={PULL_STRATEGIES.find((s) => s.id === repo.pullStrategy)?.text}
            className="border border-slate-700 bg-slate-950 px-2 py-2 text-slate-200 text-xs"
            value={repo.pullStrategy}
            onChange={(e) => void changeStrategy(e.target.value as PullStrategy)}
          >
            {PULL_STRATEGIES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <span
            role="img"
            aria-label={`Strategie di pull: ${PULL_STRATEGIES.map((s) => `${s.label}: ${s.text}`).join(' ')}`}
            title={PULL_STRATEGIES.map((s) => `${s.label}: ${s.text}`).join('\n')}
            className="flex items-center self-center text-slate-500"
          >
            <Info size={14} aria-hidden="true" />
          </span>
        </span>
        <button
          type="button"
          className={btnSecondary}
          disabled={disabled}
          title={status ? pushTitle : undefined}
          onClick={() => void push()}
        >
          <ArrowUp size={14} /> {busy === 'push' ? 'Push…' : 'Push'}
          {ahead > 0 && (
            <span className="min-w-5 rounded-full bg-emerald-400/20 px-1.5 text-center font-medium text-emerald-300 text-xs tabular-nums">
              ↑{ahead}
            </span>
          )}
        </button>
        {unpublished !== undefined && !busy && (
          <p className="text-amber-300 text-xs">
            Ramo non ancora pubblicato
            {unpublished > 0 ? `: ${unpublished} commit da inviare` : ''}. Con «Push» lo crei sul remoto.
          </p>
        )}
        {busy && (
          <p role="status" className="min-w-0 flex-1 truncate font-mono text-sky-300 text-xs">
            {lastLine(live.sync) || 'In corso…'}
          </p>
        )}
      </div>
      {busy === 'push' && <PushProgress repo={repo} live={live} />}
      {failure && (
        <div role="alert" className="space-y-2 border border-red-500/40 bg-red-950/20 p-3 text-sm">
          <p className="text-red-200">{failure.message}</p>
          <HookResults results={failure.hooks} />
          {failure.rejected && (
            <button type="button" className="text-red-200 text-xs underline" onClick={() => void forcePush()}>
              Ho riscritto la storia di proposito: push forzato…
            </button>
          )}
        </div>
      )}
    </div>
  )
}
