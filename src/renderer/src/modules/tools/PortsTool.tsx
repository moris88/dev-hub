import type { ListeningPort, PortsSnapshot } from '@shared/ports'
import { Loader2, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { askConfirm, btnDanger, Empty, iconBtn, ListRow, listBox, useToast } from '../../components/ui'
import { cleanError } from '../git/HistoryTab'

/** Porte in ascolto su localhost con il programma che le usa: utile quando un dev server è rimasto appeso. */
export function PortsTool() {
  const toast = useToast()
  const [snapshot, setSnapshot] = useState<PortsSnapshot | null>(null)
  const [busyPid, setBusyPid] = useState<number | null>(null)
  const loadId = useRef(0)

  const load = useCallback(async () => {
    const id = ++loadId.current
    try {
      const next = await window.desktop.ports.list()
      if (id === loadId.current) setSnapshot(next)
    } catch (e) {
      toast('error', cleanError(e))
      if (id === loadId.current) setSnapshot({ entries: [], note: '' })
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  const stop = async (entry: ListeningPort) => {
    const ok = await askConfirm({
      title: `Terminare ${entry.name} sulla porta ${entry.port}?`,
      text: 'Il processo viene chiuso subito: il lavoro non salvato al suo interno si perde.',
      confirmLabel: 'Termina',
      danger: true,
    })
    if (!ok) return
    setBusyPid(entry.pid)
    try {
      await window.desktop.ports.kill(entry.pid)
      toast('success', `Terminato ${entry.name} (PID ${entry.pid}).`)
      void load()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusyPid(null)
    }
  }

  const entries = snapshot?.entries ?? []

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <p className="flex-1 text-slate-400 text-sm">
          Processi in ascolto su localhost, anche su tutte le interfacce. «Termina» chiude il programma: usalo
          quando un dev server è rimasto appeso.
        </p>
        <button
          type="button"
          className={iconBtn}
          title="Aggiorna"
          aria-label="Aggiorna"
          onClick={() => {
            setSnapshot(null)
            void load()
          }}
        >
          <RefreshCw size={14} />
        </button>
      </div>
      {snapshot?.note && <p className="text-slate-500 text-sm">{snapshot.note}</p>}
      {snapshot === null ? (
        <p className="flex items-center gap-2 text-slate-500 text-sm">
          <Loader2 size={14} className="animate-spin" /> Leggo le porte…
        </p>
      ) : !entries.length ? (
        <Empty>Nessuna porta in ascolto su localhost.</Empty>
      ) : (
        <ul className={listBox}>
          {entries.map((e) => (
            <ListRow
              key={`${e.address}:${e.port}:${e.pid}`}
              title={`Porta ${e.port}`}
              subtitle={`${e.name} · PID ${e.pid} · ${e.address}`}
              actions={
                <button
                  type="button"
                  className={btnDanger}
                  disabled={e.locked || busyPid !== null}
                  title={e.locked ? 'Processo di sistema o dell’app: non si termina da qui' : undefined}
                  onClick={() => void stop(e)}
                >
                  {busyPid === e.pid && <Loader2 size={14} className="animate-spin" />} Termina
                </button>
              }
            />
          ))}
        </ul>
      )}
    </div>
  )
}
