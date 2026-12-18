import type { GitRepo, GitStatus } from '@shared/git'
import { ArrowDown, ArrowUp, Check, GitBranch, RefreshCw } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { btnPrimary, btnSecondary, field } from '../../components/ui'

type Busy = 'commit' | 'fetch' | 'pull' | 'push' | null
interface Note {
  ok: boolean
  text: string
}

/** Repo usato di più (l'ultimo aperto), con commit e fetch/pull/push, come nel pannello Git. */
export function BarGitPopover() {
  const [repo, setRepo] = useState<GitRepo | null>(null)
  const [status, setStatus] = useState<GitStatus | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState<Busy>(null)
  const [note, setNote] = useState<Note | null>(null)

  const refresh = useCallback(async (id: string) => {
    setStatus(await window.desktop.git.status(id).catch(() => null))
  }, [])

  useEffect(() => {
    let alive = true
    void window.desktop.git.repos.list().then(async (list) => {
      const latest = [...list].sort((a, b) => (b.lastOpenedAt ?? '').localeCompare(a.lastOpenedAt ?? ''))[0]
      if (!alive) return
      setRepo(latest ?? null)
      if (latest) await refresh(latest.id)
    })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.barEvents.close()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      alive = false
      window.removeEventListener('keydown', onKey)
    }
  }, [refresh])

  const run = async (kind: Busy, action: () => Promise<{ ok: boolean; message: string }>) => {
    setBusy(kind)
    setNote(null)
    try {
      const out = await action()
      setNote({ ok: out.ok, text: out.message })
      if (out.ok && kind === 'commit') setMessage('')
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(null)
      if (repo) await refresh(repo.id)
    }
  }

  // Tutte le modifiche vanno in stage e poi nel commit, come «Stage tutto» + «Commit» del pannello.
  const commit = () => {
    if (!repo) return
    const id = repo.id
    void run('commit', async () => {
      await window.desktop.git.stage(id, null)
      const out = await window.desktop.git.commit(id, {
        message,
        skipHooks: false,
        runId: crypto.randomUUID(),
      })
      return out.ok
        ? { ok: true, message: `Commit ${out.hash}: ${out.subject}` }
        : { ok: false, message: out.message }
    })
  }

  const sync = (kind: 'fetch' | 'pull' | 'push') => {
    if (!repo) return
    const id = repo.id
    void run(kind, async () => {
      const runId = crypto.randomUUID()
      const out =
        kind === 'fetch'
          ? await window.desktop.git.sync.fetch(id, runId)
          : kind === 'pull'
            ? await window.desktop.git.sync.pull(id, { autostash: true, runId })
            : await window.desktop.git.sync.push(id, {
                forceWithLease: false,
                skipHooks: false,
                runId,
              })
      return { ok: out.ok, message: out.message }
    })
  }

  if (!repo) {
    return <Shell>Nessun repo Git. Aggiungine uno dalla sezione Git.</Shell>
  }

  const canCommit = message.trim().length > 0 && busy === null

  return (
    <Shell>
      <div className="flex items-center gap-2 text-slate-400 text-xs">
        <span className="min-w-0 flex-1 truncate text-slate-200" title={repo.path}>
          {repo.name}
        </span>
        {status?.branch && <span className="shrink-0">{status.branch}</span>}
        {status && (
          <span className="shrink-0">
            ↑{status.ahead} ↓{status.behind}
          </span>
        )}
      </div>

      <textarea
        className={`${field} min-h-16 resize-none text-sm`}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Messaggio del commit (es. feat: nuova schermata)"
        aria-label="Messaggio del commit"
        disabled={busy !== null}
      />
      <button type="button" className={btnPrimary} disabled={!canCommit} onClick={commit}>
        <Check size={14} /> {busy === 'commit' ? 'Commit in corso…' : 'Commit di tutte le modifiche'}
      </button>

      <div className="grid grid-cols-3 gap-1">
        <button type="button" className={btnSecondary} disabled={busy !== null} onClick={() => sync('fetch')}>
          <RefreshCw size={14} /> Fetch
        </button>
        <button type="button" className={btnSecondary} disabled={busy !== null} onClick={() => sync('pull')}>
          <ArrowDown size={14} /> Pull
        </button>
        <button type="button" className={btnSecondary} disabled={busy !== null} onClick={() => sync('push')}>
          <ArrowUp size={14} /> Push
        </button>
      </div>

      <button
        type="button"
        className={btnSecondary}
        onClick={() => void window.desktop.barEvents.openSection('git')}
      >
        <GitBranch size={14} /> Apri la sezione Git
      </button>

      {note && (
        <p className={`text-xs ${note.ok ? 'text-slate-300' : 'text-red-300'}`} role="status">
          {note.text}
        </p>
      )}
    </Shell>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-screen w-screen flex-col gap-2 overflow-y-auto border border-slate-700 bg-panel p-3">
      {children}
    </div>
  )
}
