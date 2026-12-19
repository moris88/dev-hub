import { LAST_GIT_REPO_KEY, pickBarRepo } from '@shared/bar-git-repo'
import type { FileChange, GitRepo, GitStatus } from '@shared/git'
import { WORK_FOLDER_KEY } from '@shared/work-folder'
import { ArrowDown, ArrowUp, Check, GitBranch, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { menuItemClass } from '../../components/MenuButton'
import { PopoverFrame } from '../../components/PopoverFrame'
import { btnPrimary, btnSecondary, field } from '../../components/ui'
import { useBarPopoverOpen } from '../../lib/useBarPopoverOpen'

/** Ogni quanto si rilegge lo stato del repo finché il menu è aperto. */
const STATUS_POLL_MS = 4000

/** Valore di localStorage letto in sicurezza (le finestre della barra condividono quello dell'app). */
function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

type Busy = 'commit' | 'fetch' | 'pull' | 'push' | null
interface Note {
  ok: boolean
  text: string
}

/** Percorsi di un file nel commit: anche quello precedente, per le rinominazioni. */
const pathsOf = (file: FileChange): string[] => (file.origPath ? [file.path, file.origPath] : [file.path])

/** Repo usato di più (l'ultimo aperto), con i file del commit, commit e fetch/pull/push, come nel pannello Git. */
export function BarGitPopover() {
  const [repo, setRepo] = useState<GitRepo | null>(null)
  const [status, setStatus] = useState<GitStatus | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState<Busy>(null)
  const [note, setNote] = useState<Note | null>(null)
  /** File tolti dal commit: tutti gli altri ci vanno. */
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set())

  const files: FileChange[] = status?.files ?? []
  const chosen = files.filter((f) => !excluded.has(f.path))

  /** Rilegge il repo da mostrare e il suo stato: segue la cartella di lavoro come la sezione Git. */
  const load = useCallback(async () => {
    const list = await window.desktop.git.repos.list().catch(() => [] as GitRepo[])
    const next = pickBarRepo(list, readStored(WORK_FOLDER_KEY) ?? '', readStored(LAST_GIT_REPO_KEY))
    setRepo(next)
    setStatus(next ? await window.desktop.git.status(next.id).catch(() => null) : null)
  }, [])

  useEffect(() => {
    void load()
    // Le modifiche fatte nella sezione Git o nel terminale compaiono qui senza riaprire il menu.
    const timer = window.setInterval(() => void load(), STATUS_POLL_MS)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.barEvents.close()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('keydown', onKey)
    }
  }, [load])
  useBarPopoverOpen(load)

  const run = async (kind: Busy, action: () => Promise<{ ok: boolean; message: string }>) => {
    setBusy(kind)
    setNote(null)
    try {
      const out = await action()
      setNote({ ok: out.ok, text: out.message })
      if (out.ok && kind === 'commit') {
        setMessage('')
        setExcluded(new Set())
      }
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(null)
      await load()
    }
  }

  const toggle = (path: string) =>
    setExcluded((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })

  // Solo i file scelti vanno in stage (quelli tolti tornano fuori dallo stage), poi commit: come il pannello Git.
  const commit = () => {
    if (!repo || chosen.length === 0) return
    const id = repo.id
    const toStage = chosen.flatMap(pathsOf)
    const toUnstage = files.filter((f) => excluded.has(f.path) && f.index !== null).flatMap(pathsOf)
    void run('commit', async () => {
      if (toUnstage.length > 0) await window.desktop.git.unstage(id, toUnstage)
      await window.desktop.git.stage(id, toStage)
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
    return (
      <PopoverFrame title="Git">
        <p className="p-3 text-slate-400 text-sm">Nessun repo Git. Aggiungine uno dalla sezione Git.</p>
      </PopoverFrame>
    )
  }

  const canCommit = message.trim().length > 0 && chosen.length > 0 && busy === null

  return (
    <PopoverFrame title="Git">
      <div className="flex flex-col gap-2 px-2 pt-1">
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

        <p className="text-slate-400 text-xs">
          File nel commit: {chosen.length} di {files.length}
        </p>
        {files.length === 0 ? (
          <p className="text-slate-500 text-xs">Nessuna modifica da committare.</p>
        ) : (
          <ul className="-mx-2 max-h-48 overflow-y-auto border-slate-800 border-y">
            {files.map((f) => (
              <li key={f.path}>
                <label className={`${menuItemClass} items-center`}>
                  <input
                    type="checkbox"
                    className="accent-emerald-500"
                    checked={!excluded.has(f.path)}
                    onChange={() => toggle(f.path)}
                    disabled={busy !== null}
                    aria-label={`Includi ${f.path} nel commit`}
                  />
                  <span className="min-w-0 flex-1 break-words">{f.path}</span>
                </label>
              </li>
            ))}
          </ul>
        )}

        <button type="button" className={btnPrimary} disabled={!canCommit} onClick={commit}>
          <Check size={14} /> {busy === 'commit' ? 'Commit…' : `Commit (${chosen.length})`}
        </button>

        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            className={btnSecondary}
            disabled={busy !== null}
            onClick={() => sync('fetch')}
          >
            <RefreshCw size={14} /> Fetch
          </button>
          <button
            type="button"
            className={btnSecondary}
            disabled={busy !== null}
            onClick={() => sync('pull')}
          >
            <ArrowDown size={14} /> Pull
          </button>
          <button
            type="button"
            className={btnSecondary}
            disabled={busy !== null}
            onClick={() => sync('push')}
          >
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
      </div>
    </PopoverFrame>
  )
}
