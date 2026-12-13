import type { GitStatus } from '@shared/git'
import { type StashEntry, validateBranchName } from '@shared/git-branch'
import { useCallback, useEffect, useState } from 'react'
import {
  askConfirm,
  BackToList,
  btnPrimary,
  btnSecondary,
  Empty,
  field,
  ListRow,
  listBox,
  useToast,
} from '../../components/ui'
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
  // Dopo il clic su uno stash le modifiche vanno a tutta larghezza; «Torna agli stash» riapre la lista.
  const [wide, setWide] = useState(false)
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
      // Nessuna esclusione = tutto (come prima); altrimenti solo i file scelti, con il nome precedente dei rinominati.
      const paths =
        excluded.size === 0 ? [] : chosen.flatMap((f) => (f.origPath ? [f.path, f.origPath] : [f.path]))
      await window.desktop.git.stash.push(repoId, { message, includeUntracked: untracked, paths })
      setMessage('')
      setExcluded(new Set())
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
  // File che NON si accantonano; di default si accantona tutto.
  const [excluded, setExcluded] = useState<Set<string>>(new Set())
  const files = status?.files ?? []
  const chosen = files.filter((f) => !excluded.has(f.path))
  const toggleFile = (path: string) =>
    setExcluded((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })

  const patchView =
    selected === null ? (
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
    )
  if (wide && selected !== null)
    return (
      <div className="min-w-0 space-y-3">
        <BackToList label="Torna agli stash" onClick={() => setWide(false)} />
        {patchView}
      </div>
    )
  return (
    <div className="min-w-0 space-y-3">
      <div className="space-y-3">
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
          {hasChanges && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-slate-400 text-xs">
                  File da accantonare ({chosen.length}/{files.length})
                </p>
                <div className="flex gap-2">
                  <button type="button" className={btnSecondary} onClick={() => setExcluded(new Set())}>
                    Tutti
                  </button>
                  <button
                    type="button"
                    className={btnSecondary}
                    onClick={() => setExcluded(new Set(files.map((f) => f.path)))}
                  >
                    Nessuno
                  </button>
                </div>
              </div>
              <ul aria-label="File da accantonare" className={`${listBox} max-h-64 overflow-y-auto`}>
                {files.map((f) => (
                  <ListRow
                    key={f.path}
                    active={false}
                    leading={
                      <input
                        type="checkbox"
                        className="ml-3"
                        aria-label={`Accantona ${f.path}`}
                        checked={!excluded.has(f.path)}
                        onChange={() => toggleFile(f.path)}
                      />
                    }
                    title={
                      <span className="font-mono" title={f.path}>
                        {f.origPath && <span className="text-slate-500">{f.origPath} → </span>}
                        {f.path}
                      </span>
                    }
                    onSelect={() => toggleFile(f.path)}
                  />
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-slate-400 text-xs">
              <input type="checkbox" checked={untracked} onChange={(e) => setUntracked(e.target.checked)} />
              Includi i file non tracciati
            </label>
            <button
              type="button"
              className={btnPrimary}
              disabled={busy || !hasChanges || chosen.length === 0}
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
          <ul aria-label="Stash" className={listBox}>
            {list.map((s) => (
              <ListRow
                key={s.ref}
                active={selected === s.index}
                title={s.message || s.ref}
                subtitle={`${s.ref}${s.branch ? ` · da ${s.branch}` : ''}${s.date ? ` · ${formatDate(s.date)}` : ''}`}
                onSelect={() => {
                  setSelected(s.index)
                  setWide(true)
                }}
                actions={
                  <>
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
                  </>
                }
                onDelete={() => void drop(s)}
                deleteDisabled={busy}
                deleteLabel={`Elimina lo stash ${s.ref}`}
              />
            ))}
          </ul>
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
