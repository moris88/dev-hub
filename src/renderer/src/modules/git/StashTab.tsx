import type { GitStatus } from '@shared/git'
import { type StashEntry, validateBranchName } from '@shared/git-branch'
import { useCallback, useEffect, useState } from 'react'
import { askConfirm, btnPrimary, btnSecondary, Empty, field, useToast } from '../../components/ui'
import { NameDialog } from './NameDialog'
import { PatchView } from './PatchView'

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

const formatDate = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })
}

/** Stash: accantona le modifiche, poi applica, ripristina, elimina o ne fa un ramo. */
export function StashTab({
  repoId,
  status,
  onChanged,
}: {
  repoId: string
  status: GitStatus | null
  onChanged: () => void | Promise<void>
}) {
  const toast = useToast()
  const [list, setList] = useState<StashEntry[] | null>(null)
  const [message, setMessage] = useState('')
  const [untracked, setUntracked] = useState(true)
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [patch, setPatch] = useState<{ patch: string; truncated: boolean } | null>(null)
  const [branching, setBranching] = useState<StashEntry | null>(null)

  const load = useCallback(async () => {
    try {
      setList(await window.desktop.git.stash.list(repoId))
    } catch (e) {
      setList([])
      toast('error', cleanError(e))
    }
  }, [repoId, toast])
  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (selected === null) {
      setPatch(null)
      return
    }
    let live = true
    window.desktop.git.stash
      .show(repoId, selected)
      .then((p) => live && setPatch(p))
      .catch((e) => {
        if (live) {
          setPatch(null)
          toast('error', cleanError(e))
        }
      })
    return () => {
      live = false
    }
  }, [repoId, selected, toast])

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await fn()
      await load()
      await onChanged()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const save = () =>
    act(async () => {
      await window.desktop.git.stash.push(repoId, { message, includeUntracked: untracked, paths: [] })
      setMessage('')
      setSelected(null)
      toast('success', 'Modifiche accantonate.')
    })

  const apply = (s: StashEntry, pop: boolean) =>
    act(async () => {
      const out = await (pop ? window.desktop.git.stash.pop : window.desktop.git.stash.apply)(repoId, s.index)
      toast(out.conflicts ? 'error' : 'success', out.message)
      setSelected(null)
    })

  const drop = async (s: StashEntry) => {
    const ok = await askConfirm({
      title: 'Elimina stash',
      text: `Eliminare «${s.message || s.ref}»? Le modifiche accantonate andranno perse.`,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (ok)
      void act(async () => {
        await window.desktop.git.stash.drop(repoId, s.index)
        setSelected(null)
        toast('success', 'Stash eliminato.')
      })
  }

  const hasChanges = (status?.files.length ?? 0) > 0

  return (
    <div className="grid min-h-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="min-w-0 space-y-3">
        <section aria-label="Accantona" className="space-y-2 border border-slate-800 p-3">
          <label className="block font-medium text-slate-300 text-sm">
            Messaggio (facoltativo)
            <input
              className={`${field} mt-1.5`}
              placeholder="es. lavoro a metà sul login"
              maxLength={200}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-slate-400 text-xs">
              <input type="checkbox" checked={untracked} onChange={(e) => setUntracked(e.target.checked)} />
              Includi i file non tracciati
            </label>
            <button
              type="button"
              className={btnPrimary}
              disabled={busy || !hasChanges}
              onClick={() => void save()}
            >
              Accantona le modifiche
            </button>
          </div>
          {!hasChanges && <p className="text-slate-500 text-xs">Non ci sono modifiche da accantonare.</p>}
        </section>
        {list === null ? (
          <p className="text-slate-500 text-sm">Leggo gli stash…</p>
        ) : list.length === 0 ? (
          <Empty>Nessuno stash.</Empty>
        ) : (
          <ul aria-label="Stash" className="space-y-2">
            {list.map((s) => (
              <li
                key={s.ref}
                className={`space-y-2 border p-3 ${selected === s.index ? 'border-emerald-400/60 bg-slate-800' : 'border-slate-800'}`}
              >
                <button
                  type="button"
                  aria-current={selected === s.index ? 'true' : undefined}
                  className="block w-full text-left"
                  onClick={() => setSelected(s.index)}
                >
                  <span className="block truncate font-medium text-sm">{s.message || s.ref}</span>
                  <span className="block truncate text-slate-500 text-xs">
                    {s.ref}
                    {s.branch ? ` · da ${s.branch}` : ''}
                    {s.date ? ` · ${formatDate(s.date)}` : ''}
                  </span>
                </button>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    className={btnSecondary}
                    disabled={busy}
                    onClick={() => void apply(s, false)}
                  >
                    Applica
                  </button>
                  <button
                    type="button"
                    className={btnSecondary}
                    disabled={busy}
                    onClick={() => void apply(s, true)}
                  >
                    Ripristina e rimuovi
                  </button>
                  <button
                    type="button"
                    className={btnSecondary}
                    disabled={busy}
                    onClick={() => setBranching(s)}
                  >
                    Crea ramo…
                  </button>
                  <button
                    type="button"
                    className="px-2 text-red-300 text-xs hover:underline disabled:opacity-40"
                    disabled={busy}
                    aria-label={`Elimina lo stash ${s.ref}`}
                    onClick={() => void drop(s)}
                  >
                    Elimina
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="min-w-0">
        {selected === null ? (
          <Empty>Scegli uno stash per vederne le modifiche.</Empty>
        ) : patch ? (
          <div className="space-y-2">
            {patch.patch.trim() ? (
              <PatchView patch={patch.patch} />
            ) : (
              <Empty>Nessuna differenza da mostrare.</Empty>
            )}
            {patch.truncated && (
              <p className="text-amber-200 text-xs">Diff troppo grande: mostrata solo la prima parte.</p>
            )}
          </div>
        ) : (
          <p className="text-slate-500 text-sm">Carico le modifiche…</p>
        )}
      </div>
      {branching && (
        <NameDialog
          title="Crea un ramo dallo stash"
          label="Nome del ramo"
          confirmLabel="Crea ramo"
          validate={(v) => validateBranchName(v)}
          onClose={() => setBranching(null)}
          onSubmit={async (name) => {
            const s = branching
            setBranching(null)
            await act(async () => {
              await window.desktop.git.stash.branch(repoId, s.index, name)
              setSelected(null)
              toast('success', `Ramo «${name}» creato con le modifiche dello stash.`)
            })
          }}
        />
      )}
    </div>
  )
}
