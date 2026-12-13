import type { GitRepo, GitStatus } from '@shared/git'
import {
  type BranchInfo,
  isProtectedBranch,
  type MergeMode,
  type MergePreview,
  validateBranchName,
} from '@shared/git-branch'
import {
  BRANCH_PREFIXES,
  type BranchPrefix,
  composeBranchName,
  validateBranchSlug,
} from '@shared/git-branch-name'
import { Copy, GitBranch, GitMerge, Pencil, Plus } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  askConfirm,
  Badge,
  btnDanger,
  btnPrimary,
  btnSecondary,
  Empty,
  field,
  iconBtn,
  ListRow,
  listBox,
  Modal,
  useToast,
} from '../../components/ui'
import { NameDialog } from './NameDialog'

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

const hasLocalChanges = (status: GitStatus | null) =>
  !!status?.files.some((f) => f.conflict || f.index || (f.worktree && f.worktree !== 'untracked'))

/** Rami locali e remoti: crea, passa a, rinomina, elimina; cambio ramo con modifiche in corso. */
export function BranchesTab({
  repo,
  status,
  onChanged,
}: {
  repo: GitRepo
  status: GitStatus | null
  onChanged: () => void | Promise<void>
}) {
  const toast = useToast()
  const [list, setList] = useState<BranchInfo[] | null>(null)
  const [showRemote, setShowRemote] = useState(false)
  const [creating, setCreating] = useState(false)
  const [renaming, setRenaming] = useState<BranchInfo | null>(null)
  const [switching, setSwitching] = useState<BranchInfo | null>(null)
  const [merging, setMerging] = useState<BranchInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const head = `${status?.branch ?? ''}:${status?.head ?? ''}`

  const load = useCallback(async () => {
    try {
      setList(await window.desktop.git.branch.list(repo.id))
    } catch (e) {
      setList([])
      toast('error', cleanError(e))
    }
  }, [repo.id, toast])
  // biome-ignore lint/correctness/useExhaustiveDependencies: head ricarica l'elenco quando cambia il ramo o il commit
  useEffect(() => {
    void load()
  }, [load, head])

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

  const doSwitch = (b: BranchInfo, stash: boolean, reapply: boolean) =>
    act(async () => {
      const out = await window.desktop.git.branch.switch(repo.id, { name: b.name, stash, reapply })
      toast(out.stashKept && reapply ? 'error' : 'success', out.message)
    })

  const startSwitch = (b: BranchInfo) => {
    if (hasLocalChanges(status)) setSwitching(b)
    else void doSwitch(b, false, false)
  }

  const remove = async (b: BranchInfo) => {
    const ok = await askConfirm({
      title: 'Elimina ramo',
      text: `Eliminare il ramo «${b.name}»?${b.merged ? '' : ' Ha commit non ancora integrati nel ramo predefinito.'}`,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      try {
        await window.desktop.git.branch.remove(repo.id, b.name, false)
      } catch (e) {
        if (!/non ancora integrati/.test(cleanError(e))) throw e
        const force = await askConfirm({
          title: 'Eliminare comunque?',
          text: `«${b.name}» ha commit che non sono in nessun altro ramo: eliminandolo andrebbero persi.`,
          confirmLabel: 'Elimina comunque',
          danger: true,
        })
        if (!force) return
        await window.desktop.git.branch.remove(repo.id, b.name, true)
      }
      toast('success', `Ramo «${b.name}» eliminato.`)
      await load()
      await onChanged()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const removeRemote = async (b: BranchInfo) => {
    const name = b.name.slice(b.remoteName.length + 1)
    const ok = await askConfirm({
      title: 'Elimina ramo dal remoto',
      text: `Eliminare «${name}» da «${b.remoteName}»? Lo perde anche chi lavora su quel ramo.`,
      confirmLabel: 'Elimina dal remoto',
      danger: true,
    })
    if (ok)
      void act(async () => {
        await window.desktop.git.branch.removeRemote(repo.id, b.remoteName, name, crypto.randomUUID())
        toast('success', `Ramo «${name}» eliminato dal remoto.`)
      })
  }

  const copyName = async (b: BranchInfo) => {
    try {
      await navigator.clipboard.writeText(b.name)
      toast('success', `Nome «${b.name}» copiato negli appunti.`)
    } catch {
      toast('error', 'Non riesco a copiare negli appunti.')
    }
  }

  const abortMerge = async () => {
    const ok = await askConfirm({
      title: 'Annulla merge',
      text: 'Il merge in corso verrà annullato e i file tornano com’erano prima.',
      confirmLabel: 'Annulla merge',
      danger: true,
    })
    if (ok)
      void act(async () => {
        await window.desktop.git.branch.mergeAbort(repo.id)
        toast('success', 'Merge annullato.')
      })
  }

  const current = status?.branch ?? ''
  const shown = (list ?? []).filter((b) => showRemote || !b.remote)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-slate-300 text-sm">
          <input type="checkbox" checked={showRemote} onChange={(e) => setShowRemote(e.target.checked)} />
          Mostra anche i rami remoti
        </label>
        <button type="button" className={btnPrimary} onClick={() => setCreating(true)}>
          <Plus size={14} /> Nuovo ramo
        </button>
      </div>
      {status?.operation === 'merge' && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-amber-100 text-sm"
        >
          <span>
            C’è un merge in corso: risolvi i conflitti e fai il commit dalla scheda Modifiche, oppure
            annullalo.
          </span>
          <button type="button" className={btnDanger} disabled={busy} onClick={() => void abortMerge()}>
            Annulla merge
          </button>
        </div>
      )}
      {list === null ? (
        <p className="text-slate-500 text-sm">Leggo i rami…</p>
      ) : shown.length === 0 ? (
        <Empty>Nessun ramo.</Empty>
      ) : (
        <ul aria-label="Rami" className={listBox}>
          {shown.map((b) => (
            <ListRow
              key={`${b.remote}:${b.name}`}
              leading={
                <GitBranch
                  size={14}
                  className={`ml-3 ${b.current ? 'text-emerald-300' : 'text-slate-500'}`}
                />
              }
              title={
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-mono">{b.name}</span>
                  {b.current && <Badge>corrente</Badge>}
                  {b.upstream && !b.gone && (b.ahead > 0 || b.behind > 0) && (
                    <span className="text-slate-400 text-xs">
                      ↑{b.ahead} ↓{b.behind}
                    </span>
                  )}
                  {b.gone && <span className="text-amber-300 text-xs">upstream rimosso</span>}
                  {!b.remote && !b.current && b.merged && (
                    <span className="text-slate-500 text-xs">già integrato</span>
                  )}
                </span>
              }
              subtitle={`${b.shortHash} · ${b.subject}`}
              actions={
                <>
                  <button
                    type="button"
                    className={iconBtn}
                    title="Copia il nome"
                    aria-label={`Copia il nome di ${b.name}`}
                    onClick={() => void copyName(b)}
                  >
                    <Copy size={14} />
                  </button>
                  {!b.current && current && !isProtectedBranch(current, '') && (
                    <button
                      type="button"
                      className={btnSecondary}
                      title={`Unisci «${b.name}» in «${current}»`}
                      aria-label={`Unisci ${b.name} in ${current}`}
                      disabled={busy || status?.operation != null}
                      onClick={() => setMerging(b)}
                    >
                      <GitMerge size={14} /> Unisci
                    </button>
                  )}
                  {!b.current && (
                    <button
                      type="button"
                      className={btnSecondary}
                      disabled={busy}
                      onClick={() => startSwitch(b)}
                    >
                      Passa a
                    </button>
                  )}
                  {!b.remote && (
                    <button
                      type="button"
                      className={iconBtn}
                      title="Rinomina"
                      aria-label={`Rinomina ${b.name}`}
                      disabled={busy}
                      onClick={() => setRenaming(b)}
                    >
                      <Pencil size={14} />
                    </button>
                  )}
                </>
              }
              onDelete={
                !b.current && !isProtectedBranch(b.name, '')
                  ? () => void (b.remote ? removeRemote(b) : remove(b))
                  : undefined
              }
              deleteDisabled={busy}
              deleteLabel={`${b.remote ? 'Elimina dal remoto' : 'Elimina'} ${b.name}`}
            />
          ))}
        </ul>
      )}
      {creating && (
        <CreateBranchDialog
          branches={(list ?? []).filter((b) => !b.remote).map((b) => b.name)}
          current={status?.branch ?? ''}
          onClose={() => setCreating(false)}
          onCreate={async (name, from, switchTo) => {
            setCreating(false)
            await act(async () => {
              await window.desktop.git.branch.create(repo.id, { name, from, switchTo })
              toast('success', `Ramo «${name}» creato.`)
            })
          }}
        />
      )}
      {renaming && (
        <NameDialog
          title="Rinomina ramo"
          label="Nuovo nome"
          initial={renaming.name}
          confirmLabel="Rinomina"
          validate={(v) => validateBranchName(v)}
          onClose={() => setRenaming(null)}
          onSubmit={async (name) => {
            const from = renaming.name
            setRenaming(null)
            await act(async () => {
              await window.desktop.git.branch.rename(repo.id, from, name)
              toast('success', `Ramo rinominato in «${name}».`)
            })
          }}
        />
      )}
      {merging && (
        <MergeDialog
          repoId={repo.id}
          source={merging.name}
          onClose={() => setMerging(null)}
          onDone={async (message, ok) => {
            setMerging(null)
            toast(ok ? 'success' : 'error', message)
            await load()
            await onChanged()
          }}
        />
      )}
      {switching && (
        <Modal
          title="Modifiche non committate"
          onClose={() => setSwitching(null)}
          footer={
            <button type="button" className={btnSecondary} onClick={() => setSwitching(null)}>
              Annulla
            </button>
          }
        >
          <div className="space-y-3 text-sm">
            <p className="text-slate-300">
              Stai passando a «{switching.name}» con delle modifiche in corso. Come vuoi procedere?
            </p>
            <div className="grid gap-2">
              <button
                type="button"
                className={btnPrimary}
                onClick={() => {
                  const b = switching
                  setSwitching(null)
                  void doSwitch(b, true, true)
                }}
              >
                Accantona, cambia e riapplica
              </button>
              <button
                type="button"
                className={btnSecondary}
                onClick={() => {
                  const b = switching
                  setSwitching(null)
                  void doSwitch(b, true, false)
                }}
              >
                Accantona e cambia (le modifiche restano nello stash)
              </button>
              <button
                type="button"
                className={btnSecondary}
                onClick={() => {
                  const b = switching
                  setSwitching(null)
                  void doSwitch(b, false, false)
                }}
              >
                Prova a cambiare senza accantonare
              </button>
            </div>
            <p className="text-slate-500 text-xs">
              L’ultima funziona solo se le modifiche non toccano file diversi tra i due rami.
            </p>
          </div>
        </Modal>
      )}
    </div>
  )
}

/** Anteprima e conferma del merge locale di un ramo in quello corrente. */
function MergeDialog({
  repoId,
  source,
  onClose,
  onDone,
}: {
  repoId: string
  source: string
  onClose: () => void
  onDone: (message: string, ok: boolean) => void | Promise<void>
}) {
  const [preview, setPreview] = useState<MergePreview | null>(null)
  const [error, setError] = useState('')
  const [mode, setMode] = useState<MergeMode>('ff-only')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    window.desktop.git.branch
      .mergePreview(repoId, source)
      .then((p) => {
        if (!live) return
        setPreview(p)
        setMode(p.fastForward ? 'ff-only' : 'no-ff')
      })
      .catch((e) => live && setError(cleanError(e)))
    return () => {
      live = false
    }
  }, [repoId, source])

  const run = async () => {
    setBusy(true)
    try {
      const r = await window.desktop.git.branch.merge(repoId, { source, mode })
      await onDone(r.message, r.ok)
    } catch (e) {
      setError(cleanError(e))
      setBusy(false)
    }
  }

  const can = !!preview && !preview.blocked && !preview.upToDate && !busy
  return (
    <Modal
      title="Unisci ramo"
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} disabled={busy} onClick={onClose}>
            Annulla
          </button>
          <button type="button" className={btnPrimary} disabled={!can} onClick={() => void run()}>
            {busy ? 'Unisco…' : 'Unisci'}
          </button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        {error && (
          <p role="alert" className="text-red-300">
            {error}
          </p>
        )}
        {!preview && !error && <p className="text-slate-500">Controllo i rami…</p>}
        {preview && (
          <>
            <p className="text-slate-300">
              Unisci <span className="font-mono">{preview.source}</span> in{' '}
              <span className="font-mono">{preview.target}</span>.
            </p>
            {preview.blocked && (
              <p role="alert" className="text-amber-200">
                {preview.blocked}
              </p>
            )}
            {preview.upToDate ? (
              <p className="text-slate-400">
                «{preview.target}» contiene già tutto ciò che c’è in «{preview.source}»: niente da unire.
              </p>
            ) : (
              <>
                <p className="text-slate-400">
                  {preview.count === 1 ? '1 commit da integrare' : `${preview.count} commit da integrare`}
                  {preview.fastForward ? ' (basta far avanzare il ramo).' : ' (i rami sono divergenti).'}
                </p>
                <ul aria-label="Commit da integrare" className="space-y-0.5 text-xs">
                  {preview.commits.map((c) => (
                    <li key={c.hash} className="truncate text-slate-400" title={c.subject}>
                      <span className="font-mono text-slate-500">{c.hash}</span> {c.subject}
                    </li>
                  ))}
                  {preview.count > preview.commits.length && (
                    <li className="text-slate-500">…e altri {preview.count - preview.commits.length}</li>
                  )}
                </ul>
                <fieldset className="space-y-2 border border-slate-800 p-3">
                  <legend className="px-1 text-slate-400 text-xs">Come unire</legend>
                  <label className="flex items-start gap-2">
                    <input
                      type="radio"
                      name="merge-mode"
                      className="mt-1"
                      disabled={!preview.fastForward || busy}
                      checked={mode === 'ff-only'}
                      onChange={() => setMode('ff-only')}
                    />
                    <span>
                      Solo avanzamento <span className="font-mono text-slate-400 text-xs">--ff-only</span>
                      <span className="block text-slate-500 text-xs">
                        {preview.fastForward
                          ? 'Nessun commit di merge: la cronologia resta lineare.'
                          : 'Non disponibile: i rami sono divergenti.'}
                      </span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2">
                    <input
                      type="radio"
                      name="merge-mode"
                      className="mt-1"
                      disabled={busy}
                      checked={mode === 'no-ff'}
                      onChange={() => setMode('no-ff')}
                    />
                    <span>
                      Con commit di merge <span className="font-mono text-slate-400 text-xs">--no-ff</span>
                      <span className="block text-slate-500 text-xs">
                        Crea sempre un commit di merge. Se ci sono conflitti il merge resta in corso.
                      </span>
                    </span>
                  </label>
                </fieldset>
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}

function CreateBranchDialog({
  branches,
  current,
  onClose,
  onCreate,
}: {
  branches: string[]
  current: string
  onClose: () => void
  onCreate: (name: string, from: string, switchTo: boolean) => void | Promise<void>
}) {
  const [from, setFrom] = useState('')
  const [switchTo, setSwitchTo] = useState(true)
  const [prefix, setPrefix] = useState<BranchPrefix>('feat')
  return (
    <NameDialog
      title="Nuovo ramo"
      label="Nome del ramo"
      confirmLabel="Crea"
      validate={(v) => {
        const full = composeBranchName(prefix, v)
        return (
          validateBranchSlug(v) ??
          validateBranchName(full) ??
          (branches.includes(full) ? 'Esiste già un ramo con questo nome.' : null)
        )
      }}
      onClose={onClose}
      onSubmit={(name) => onCreate(composeBranchName(prefix, name), from, switchTo)}
      before={() => (
        <label className="block font-medium text-slate-300 text-sm">
          Prefisso
          <select
            className={`${field} mt-1.5`}
            value={prefix}
            onChange={(e) => setPrefix(e.target.value as BranchPrefix)}
          >
            {BRANCH_PREFIXES.map((p) => (
              <option key={p} value={p}>
                {p}-
              </option>
            ))}
          </select>
        </label>
      )}
    >
      {(v) => (
        <>
          {v && (
            <p className="text-slate-400 text-xs">
              Nome completo: <span className="font-mono text-slate-200">{composeBranchName(prefix, v)}</span>
            </p>
          )}
          <label className="block font-medium text-slate-300 text-sm">
            Parte da
            <select className={`${field} mt-1.5`} value={from} onChange={(e) => setFrom(e.target.value)}>
              <option value="">Ramo corrente{current ? ` (${current})` : ''}</option>
              {branches
                .filter((b) => b !== current)
                .map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-slate-300 text-sm">
            <input type="checkbox" checked={switchTo} onChange={(e) => setSwitchTo(e.target.checked)} />
            Passa subito al nuovo ramo
          </label>
        </>
      )}
    </NameDialog>
  )
}
