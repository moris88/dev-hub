import type { NodeManagerId, NodeToolStatus } from '@shared/node-versions'
import { useEffect, useState } from 'react'
import { askConfirm, Badge, btnSecondary, ListRow, listBox, useToast } from '../../components/ui'
import { cleanError } from '../git/HistoryTab'

/**
 * Versioni di npm, pnpm e yarn dentro una versione di Node, con l'aggiornamento proposto.
 * L'aggiornamento è facoltativo: se non si preme il pulsante non cambia nulla.
 * Il componente va rimontato (key) quando cambia gestore o versione, così lo stato non resta vecchio.
 */
export function NodeToolVersions({
  managerId,
  managerLabel,
  version,
  onDone,
}: {
  managerId: NodeManagerId
  managerLabel: string
  version: string
  onDone: () => void
}) {
  const toast = useToast()
  const [rows, setRows] = useState<NodeToolStatus[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [updating, setUpdating] = useState('')

  const check = async () => {
    setLoading(true)
    try {
      setRows(await window.desktop.nodeVersions.toolStatus(managerId, version))
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setLoading(false)
    }
  }

  // Verifica automatica all'apertura: il componente viene rimontato a ogni cambio di gestore o versione.
  useEffect(() => {
    let alive = true
    setLoading(true)
    window.desktop.nodeVersions
      .toolStatus(managerId, version)
      .then((r) => {
        if (alive) setRows(r)
      })
      .catch((e: unknown) => {
        if (alive) toast('error', cleanError(e))
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [managerId, version, toast])

  const updatable = rows?.filter((r) => r.update) ?? []

  const update = async (row: NodeToolStatus) => {
    if (!row.update) return
    const ok = await askConfirm({
      title: `Aggiornare ${row.name} a ${row.update}?`,
      text: `Lo aggiorno dentro Node ${version} (${managerLabel}). Se il programma è in uso (per esempio un terminale aperto con questa versione), l'aggiornamento può fallire: chiudilo e riprova. Puoi anche saltare l'aggiornamento.`,
      confirmLabel: 'Aggiorna',
    })
    if (!ok) return
    setUpdating(row.name)
    try {
      await window.desktop.nodeVersions.updateTool(managerId, version, row.name, row.update)
      toast('success', `${row.name} aggiornato a ${row.update} in Node ${version}.`)
      onDone()
      await check()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setUpdating('')
    }
  }

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={btnSecondary}
          disabled={loading || !!updating}
          onClick={() => void check()}
        >
          {loading ? 'Controllo…' : 'Ricontrolla versioni'}
        </button>
        {updatable.length > 0 && (
          <span className="text-xs text-slate-200">
            Aggiornamento disponibile: {updatable.map((r) => `${r.name} ${r.update}`).join(', ')}.
          </span>
        )}
        {rows?.every((r) => !r.update && r.latest) && (
          <span className="text-slate-400 text-xs">Tutto aggiornato.</span>
        )}
        {rows?.some((r) => r.installed && !r.latest) && (
          <span className="text-slate-400 text-xs">
            Non riesco a leggere le ultime versioni: controlla la connessione.
          </span>
        )}
      </div>
      {rows && (
        <ul aria-label={`Versioni in Node ${version}`} className={listBox}>
          {rows.map((r) => (
            <ListRow
              key={r.name}
              title={
                <span className="flex items-center gap-2 font-mono">
                  {r.name}
                  {!r.installed && <Badge>non installato</Badge>}
                  {r.update && <Badge>aggiornabile</Badge>}
                </span>
              }
              subtitle={
                r.installed
                  ? r.update
                    ? `${r.installed} → ${r.update} (facoltativo)`
                    : r.installed
                  : 'Non installato in questa versione di Node'
              }
              actions={
                r.update ? (
                  <button
                    type="button"
                    className={btnSecondary}
                    disabled={!!updating}
                    onClick={() => void update(r)}
                    aria-label={`Aggiorna ${r.name} a ${r.update}`}
                  >
                    {updating === r.name ? 'Aggiorno…' : `Aggiorna a ${r.update}`}
                  </button>
                ) : undefined
              }
            />
          ))}
        </ul>
      )}
    </div>
  )
}
