import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { btnSecondary } from '../../components/ui'

/** Tasto «Sincronizza Google»: scarica subito i calendari configurati nelle Impostazioni. */
export function GcalSyncButton({
  lastSyncAt,
  notify,
}: {
  lastSyncAt: string | null
  notify: (messages: string[]) => void
}) {
  const [busy, setBusy] = useState(false)

  const sync = async () => {
    setBusy(true)
    try {
      const result = await window.desktop.gcal.sync()
      notify([
        `Google Calendar: ${result.count} eventi importati${result.skipped ? `, ${result.skipped} ricorrenti o non validi ignorati` : ''}.`,
        ...result.errors.map((error) => `Errore — ${error}`),
      ])
    } catch (error) {
      notify([error instanceof Error ? error.message : String(error)])
    } finally {
      setBusy(false)
    }
  }

  const last = lastSyncAt ? new Date(lastSyncAt).toLocaleString('it-IT') : 'mai'
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void sync()}
      className={btnSecondary}
      title={`Importa gli eventi dai calendari Google (ultima sincronizzazione: ${last})`}
    >
      <RefreshCw size={14} className={`inline ${busy ? 'animate-spin' : ''}`} /> Sincronizza Google
    </button>
  )
}
