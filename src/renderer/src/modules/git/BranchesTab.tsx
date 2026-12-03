import type { GitRepo, GitStatus } from '@shared/git'
import { type BranchInfo, isProtectedBranch, validateBranchName } from '@shared/git-branch'
import { GitBranch, Pencil, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  askConfirm,
  Badge,
  btnPrimary,
  btnSecondary,
  Empty,
  field,
  iconBtn,
  iconBtnDanger,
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
      {list === null ? (
        <p className="text-slate-500 text-sm">Leggo i rami…</p>
      ) : shown.length === 0 ? (
        <Empty>Nessun ramo.</Empty>
      ) : (
        <ul aria-label="Rami" className="divide-y divide-slate-800 border border-slate-800">
          {shown.map((b) => (
            <li key={`${b.remote}:${b.name}`} className="flex items-center gap-2 px-3 py-2">
              <GitBranch size={14} className={b.current ? 'text-emerald-300' : 'text-slate-500'} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm">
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
                </p>
                <p className="truncate text-slate-500 text-xs" title={b.subject}>
                  {b.shortHash} · {b.subject}
                </p>
              </div>
              {!b.current && (
                <button type="button" className={btnSecondary} disabled={busy} onClick={() => startSwitch(b)}>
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
              {!b.current && !isProtectedBranch(b.name, '') && (
                <button
                  type="button"
                  className={iconBtnDanger}
                  title={b.remote ? 'Elimina dal remoto' : 'Elimina'}
                  aria-label={`${b.remote ? 'Elimina dal remoto' : 'Elimina'} ${b.name}`}
                  disabled={busy}
                  onClick={() => void (b.remote ? removeRemote(b) : remove(b))}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </li>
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
  return (
    <NameDialog
      title="Nuovo ramo"
      label="Nome del ramo"
      confirmLabel="Crea"
      validate={(v) =>
        validateBranchName(v) ?? (branches.includes(v) ? 'Esiste già un ramo con questo nome.' : null)
      }
      onClose={onClose}
      onSubmit={(name) => onCreate(name, from, switchTo)}
    >
      {() => (
        <>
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
