import type { GitRepo, GitStatus, HookResult } from '@shared/git'
import { PULL_STRATEGIES, type PullStrategy, type SyncOutcome } from '@shared/git-branch'
import { ArrowDown, ArrowDownUp, ArrowUp, CloudDownload, Eye, GitMerge } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { MenuButton } from '../../components/MenuButton'
import { askConfirm, useToast } from '../../components/ui'
import { cancelRunWithOutput, runWithOutput, useHookRun } from '../../lib/hook-runs'
import { HookErrorBox } from './HookErrorBox'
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

const ACTION_LABEL: Record<Action, string> = {
  fetch: 'Fetch…',
  pull: 'Pull…',
  push: 'Push…',
}
const ACTION_NAME: Record<Action, string> = {
  fetch: 'Fetch',
  pull: 'Pull',
  push: 'Push',
}

/** Azione in corso nella scope, letta dallo store: vale anche se la scheda è stata smontata. */
const actionOf = (value?: string): Action | null =>
  value === 'fetch' || value === 'pull' || value === 'push' ? value : null

/** Riquadro di avanzamento sotto l'intestazione: la voce «Visualizza» del menu ci porta qui. */
const STATUS_ID = 'git-sync-status'

/**
 * Stato e azioni di fetch, pull e push con la strategia della repo: li usano il menu
 * «Sincronizza» nell'intestazione e il riquadro con avanzamento ed errori sotto.
 */
export function useSync({
  repo,
  status,
  onChanged,
  onRepoChanged,
}: {
  /** null finché nessuna repo è aperta: le azioni non fanno nulla. */
  repo: GitRepo | null
  status: GitStatus | null
  onChanged: () => void | Promise<void>
  onRepoChanged: () => void | Promise<void>
}) {
  const toast = useToast()
  const scope = `${repo?.id ?? ''}:sync`
  const running = useHookRun(scope)
  const live = running?.live ?? {}
  // Lo stato sta nello store condiviso, non in un useState: cambiando sezione menu e riquadro restano
  // coerenti con l'operazione ancora in corso, e non può partire un secondo push.
  const busy = actionOf(running?.action)
  // Quando l'operazione finisce lo stato (↑/↓) va riletto. Chi l'ha avviata può essere smontato da tempo:
  // il refresh parte dall'istanza montata che vede la fine, non da quella che ha avviato il push.
  const wasBusy = useRef(busy !== null)
  useEffect(() => {
    if (wasBusy.current && busy === null) void onChanged()
    wasBusy.current = busy !== null
  }, [busy, onChanged])
  const [failure, setFailure] = useState<{
    message: string
    hooks: HookResult[]
    rejected: boolean
  } | null>(null)

  const handle = async (action: Action, call: (id: string, runId: string) => Promise<SyncOutcome>) => {
    if (!repo || busy) return null
    const id = repo.id
    setFailure(null)
    try {
      const outcome = await runWithOutput(scope, (runId) => call(id, runId), action)
      if (outcome.ok) toast('success', outcome.message)
      else
        setFailure({
          message: outcome.message,
          hooks: outcome.hooks,
          rejected: /pull/i.test(outcome.message) && action === 'push',
        })
      return outcome
    } catch (e) {
      setFailure({ message: cleanError(e), hooks: [], rejected: false })
      return null
    }
  }

  const fetchAll = () => handle('fetch', (id, runId) => window.desktop.git.sync.fetch(id, runId))

  const pull = async () => {
    const outcome = await handle('pull', (id, runId) =>
      window.desktop.git.sync.pull(id, { autostash: false, runId }),
    )
    if (outcome && !outcome.ok && outcome.reason === 'dirty') {
      setFailure(null)
      const ok = await askConfirm({
        title: 'Modifiche non committate',
        text: 'Ci sono modifiche non committate. Vuoi accantonarle, aggiornare e riapplicarle?',
        confirmLabel: 'Accantona e aggiorna',
      })
      if (ok)
        await handle('pull', (id, runId) => window.desktop.git.sync.pull(id, { autostash: true, runId }))
    }
  }

  const push = () =>
    handle('push', (id, runId) =>
      window.desktop.git.sync.push(id, {
        forceWithLease: false,
        skipHooks: false,
        runId,
      }),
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
      await handle('push', (id, runId) =>
        window.desktop.git.sync.push(id, {
          forceWithLease: true,
          skipHooks: false,
          runId,
        }),
      )
  }

  const changeStrategy = async (pullStrategy: PullStrategy) => {
    if (!repo) return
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
  const pushBlocked = Boolean(repo && status?.branch && repo.pushBlockedBranches.includes(status.branch))
  const pushHint = pushBlocked
    ? `Push bloccato su «${status?.branch}»: passa da una pull request`
    : unpublished !== undefined
      ? `Ramo non ancora pubblicato: ${ahead} commit da inviare`
      : ahead > 0
        ? `${ahead} commit da inviare`
        : 'Nessun commit da inviare'
  const behind = status?.behind ?? 0

  return {
    repo,
    status,
    live,
    busy,
    failure,
    ahead,
    behind,
    unpublished,
    pushHint,
    pushBlocked,
    disabled: busy !== null || !status,
    fetchAll,
    pull,
    push,
    cancel: () => cancelRunWithOutput(scope),
    dismiss: () => setFailure(null),
    forcePush,
    changeStrategy,
  }
}

export type SyncState = ReturnType<typeof useSync>

/** Porta lo sguardo sul riquadro di avanzamento dell'operazione in corso. */
const revealStatus = () =>
  document.getElementById(STATUS_ID)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })

/** Menu «Sincronizza» accanto ad «Apri in…»: fetch, pull, push e strategia di pull. */
export function SyncMenu({ sync, noRemote = false }: { sync: SyncState; noRemote?: boolean }) {
  const { repo, busy, ahead, behind } = sync
  if (!repo) return null
  const strategy = PULL_STRATEGIES.find((s) => s.id === repo.pullStrategy)
  return (
    <MenuButton
      label={busy ? ACTION_LABEL[busy] : 'Sincronizza'}
      icon={ArrowDownUp}
      disabled={!sync.status || noRemote}
      title={
        noRemote
          ? 'Nessun remoto: collega prima un «origin» con «Collega remoto»'
          : ahead || behind
            ? `${ahead} commit da inviare, ${behind} da ricevere`
            : 'Fetch, pull e push con il remoto'
      }
      badge={
        (ahead > 0 || behind > 0) && (
          <span className="flex gap-1 text-xs tabular-nums">
            {behind > 0 && <span className="text-sky-300">↓{behind}</span>}
            {ahead > 0 && <span className="text-emerald-300">↑{ahead}</span>}
          </span>
        )
      }
      groups={[
        ...(busy
          ? [
              {
                items: [
                  {
                    label: 'Visualizza operazione in corso',
                    icon: Eye,
                    hint: `${ACTION_NAME[busy]} in corso: vedi l'avanzamento e l'output`,
                    onSelect: revealStatus,
                  },
                ],
              },
            ]
          : []),
        {
          items: [
            {
              label: 'Fetch',
              icon: CloudDownload,
              hint: 'Scarica le novità di tutti i remoti, senza toccare i file',
              disabled: sync.disabled,
              onSelect: () => void sync.fetchAll(),
            },
            {
              label: 'Pull',
              icon: ArrowDown,
              hint: `Aggiorna il ramo: ${strategy?.label.toLowerCase() ?? repo.pullStrategy}`,
              extra: behind > 0 ? <span className="text-sky-300 text-xs">↓{behind}</span> : undefined,
              disabled: sync.disabled,
              onSelect: () => void sync.pull(),
            },
            {
              label: 'Push',
              icon: ArrowUp,
              hint: sync.pushHint,
              extra: ahead > 0 ? <span className="text-emerald-300 text-xs">↑{ahead}</span> : undefined,
              disabled: sync.disabled || sync.pushBlocked,
              onSelect: () => void sync.push(),
            },
          ],
        },
        {
          title: 'Strategia di pull',
          items: PULL_STRATEGIES.map((s) => ({
            label: s.label,
            icon: GitMerge,
            hint: s.text,
            selected: s.id === repo.pullStrategy,
            disabled: busy !== null,
            onSelect: () => void sync.changeStrategy(s.id),
          })),
        },
      ]}
    />
  )
}

/** Sotto l'intestazione: avanzamento in diretta, ramo non pubblicato ed errori (con push forzato). */
export function SyncStatus({ sync }: { sync: SyncState }) {
  const { repo, busy, live, failure, unpublished } = sync
  if (!repo || (!busy && !failure && unpublished === undefined)) return null
  return (
    <div id={STATUS_ID} tabIndex={-1} className="space-y-2">
      {busy ? (
        <p role="status" className="truncate font-mono text-sky-300 text-xs">
          {lastLine(live.sync) || 'In corso…'}
        </p>
      ) : (
        unpublished !== undefined && (
          <p className="text-amber-300 text-xs">
            Ramo non ancora pubblicato
            {unpublished > 0 ? `: ${unpublished} commit da inviare` : ''}. Con «Sincronizza → Push» lo crei
            sul remoto.
          </p>
        )
      )}
      {busy === 'push' && <PushProgress repo={repo} live={live} onCancel={sync.cancel} />}
      {failure && (
        <HookErrorBox message={failure.message} hooks={failure.hooks} onClose={sync.dismiss}>
          {failure.rejected && (
            <button
              type="button"
              className="text-red-200 text-xs underline"
              onClick={() => void sync.forcePush()}
            >
              Ho riscritto la storia di proposito: push forzato…
            </button>
          )}
        </HookErrorBox>
      )}
    </div>
  )
}
