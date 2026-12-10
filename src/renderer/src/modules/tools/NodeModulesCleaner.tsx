import {
  formatSize as formatBytes,
  type NodeModulesEntry,
  selectedBytes,
  sortBySize,
} from '@shared/node-modules'
import { Loader2, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { askConfirm, btnDanger, Empty, iconBtn, ListRow, listBox, useToast } from '../../components/ui'
import { cleanError } from '../git/HistoryTab'

/** Libera spazio eliminando node_modules dalle repo salvate in Git; si ricrea con l'install. */
export function NodeModulesCleaner() {
  const toast = useToast()
  const [items, setItems] = useState<NodeModulesEntry[] | null>(null)
  const [sizes, setSizes] = useState<Record<string, number | undefined>>({})
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const loadId = useRef(0)

  const load = useCallback(async () => {
    const id = ++loadId.current
    setItems(null)
    setSizes({})
    setPicked([])
    try {
      const list = await window.desktop.nodePackages.modulesList()
      if (id !== loadId.current) return
      setItems(list)
      // Misura una cartella alla volta: le grandi richiedono qualche secondo.
      for (const it of list) {
        const size = await window.desktop.nodePackages.modulesSize(it.repoId).catch(() => null)
        if (id !== loadId.current) return
        if (size) setSizes((s) => ({ ...s, [it.repoId]: size.bytes }))
      }
    } catch (e) {
      toast('error', cleanError(e))
      setItems([])
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  const remove = async (ids: string[]) => {
    const names = (items ?? []).filter((i) => ids.includes(i.repoId)).map((i) => i.name)
    const total = selectedBytes(ids, sizes)
    const ok = await askConfirm({
      title:
        ids.length === 1
          ? `Eliminare node_modules di ${names[0]}?`
          : `Eliminare ${ids.length} cartelle node_modules?`,
      text: `Si liberano circa ${formatBytes(total)}. L'eliminazione è definitiva (non passa dal cestino): per lavorare di nuovo su ${
        ids.length === 1 ? 'questa repo' : 'queste repo'
      } dovrai rilanciare l'installazione dei pacchetti (es. pnpm install).`,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    let freed = 0
    const errors: string[] = []
    for (const id of ids) {
      try {
        await window.desktop.nodePackages.modulesRemove(id)
        freed += sizes[id] ?? 0
      } catch (e) {
        errors.push(cleanError(e))
      }
    }
    setBusy(false)
    if (errors.length) toast('error', errors.join(' '))
    if (freed) toast('success', `Liberati circa ${formatBytes(freed)}.`)
    void load()
  }

  const sorted = items ? sortBySize(items, sizes, (i) => i.repoId) : []
  const allPicked = sorted.length > 0 && picked.length === sorted.length

  return (
    <section className="space-y-3 border border-slate-800 p-4" aria-label="Pulizia node_modules">
      <div className="flex items-center gap-2">
        <h3 className="flex-1 font-semibold text-sm">Pulizia node_modules</h3>
        <button
          type="button"
          className={iconBtn}
          title="Ricarica"
          aria-label="Ricarica"
          onClick={() => void load()}
        >
          <RefreshCw size={14} />
        </button>
      </div>
      <p className="text-slate-400 text-sm">
        Le repo salvate in Git con una cartella <code>node_modules</code> nella radice, dalla più pesante.
        Eliminarla libera spazio; si ricrea con l'installazione dei pacchetti.
      </p>
      {items === null ? (
        <p className="flex items-center gap-2 text-slate-500 text-sm">
          <Loader2 size={14} className="animate-spin" /> Cerco le cartelle…
        </p>
      ) : !items.length ? (
        <Empty>Nessuna repo salvata ha una cartella node_modules.</Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2 text-slate-300">
              <input
                type="checkbox"
                checked={allPicked}
                onChange={() => setPicked(allPicked ? [] : sorted.map((i) => i.repoId))}
              />
              Seleziona tutte
            </label>
            <span className="flex-1 text-slate-500">
              Totale:{' '}
              {formatBytes(
                selectedBytes(
                  sorted.map((i) => i.repoId),
                  sizes,
                ),
              )}
            </span>
            <button
              type="button"
              className={btnDanger}
              disabled={!picked.length || busy}
              onClick={() => void remove(picked)}
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Elimina
              selezionate ({formatBytes(selectedBytes(picked, sizes))})
            </button>
          </div>
          <ul className={listBox}>
            {sorted.map((it) => (
              <ListRow
                key={it.repoId}
                leading={
                  <input
                    type="checkbox"
                    className="ml-3"
                    aria-label={`Seleziona ${it.name}`}
                    checked={picked.includes(it.repoId)}
                    onChange={() =>
                      setPicked((p) =>
                        p.includes(it.repoId) ? p.filter((x) => x !== it.repoId) : [...p, it.repoId],
                      )
                    }
                  />
                }
                title={
                  <>
                    {it.name}{' '}
                    <span className="text-slate-400 tabular-nums">
                      {sizes[it.repoId] === undefined ? '…' : formatBytes(sizes[it.repoId] ?? 0)}
                    </span>
                  </>
                }
                subtitle={it.path}
                onDelete={busy ? undefined : () => void remove([it.repoId])}
                deleteLabel={`Elimina node_modules di ${it.name}`}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
