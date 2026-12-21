import { type ClipEntry, clipPreview } from '@shared/clipboard-history'
import { ClipboardList, Copy, Eraser, Pin, PinOff, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { MenuGroupsList, menuInfoClass, menuItemClass } from '../../components/MenuButton'
import { PopoverFrame } from '../../components/PopoverFrame'
import { field, iconBtn, iconBtnDanger } from '../../components/ui'
import { useClipboardHistory } from '../../lib/useClipboardHistory'

/** Dopo il primo clic su «Svuota» serve un secondo clic entro questo tempo (la barra non ha popup di conferma). */
const CONFIRM_MS = 4000

/** Menu della cronologia appunti aperto dalla barra: cerca, copia, fissa o elimina una voce, svuota o apre la sezione. */
export function BarClipsPopover() {
  const [query, setQuery] = useState('')
  const [clearArmed, setClearArmed] = useState(false)
  const { history, error } = useClipboardHistory(query)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.barEvents.close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Il primo clic arma lo svuotamento; il secondo, entro pochi secondi, lo esegue. Le voci fissate restano.
  useEffect(() => {
    if (!clearArmed) return
    const timer = window.setTimeout(() => setClearArmed(false), CONFIRM_MS)
    return () => window.clearTimeout(timer)
  }, [clearArmed])

  const clearAll = () => {
    if (!clearArmed) {
      setClearArmed(true)
      return
    }
    setClearArmed(false)
    void window.desktop.clipboardHistory.clear()
  }

  // Copiata la voce, il menu si chiude: è già negli appunti, come con il clic in Strumenti.
  const copy = async (entry: ClipEntry) => {
    await window.desktop.clipboardHistory.copy(entry.id)
    void window.desktop.barEvents.close()
  }

  const entries = history?.entries ?? []

  return (
    <PopoverFrame title="Cronologia appunti">
      {error && <p className={`${menuInfoClass} text-red-300 text-xs`}>{error}</p>}
      <div className="border-slate-800 border-b p-2">
        <input
          type="search"
          aria-label="Cerca negli appunti"
          placeholder="Cerca negli appunti…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={field}
        />
      </div>
      <MenuGroupsList
        groups={[
          {
            items: [
              {
                label: 'Apri la cronologia appunti',
                icon: ClipboardList,
                onSelect: () => void window.desktop.barEvents.openSection('clipboard'),
              },
            ],
          },
          {
            items: [
              {
                label: clearArmed ? 'Clic di nuovo: svuota (fissate escluse)' : 'Svuota la cronologia',
                icon: Eraser,
                onSelect: clearAll,
              },
            ],
          },
        ]}
      />
      {history && entries.length === 0 && (
        <p className={`${menuInfoClass} text-slate-500 text-xs`}>
          {query.trim() ? 'Nessun appunto corrisponde alla ricerca.' : 'Non ci sono ancora appunti.'}
        </p>
      )}
      {entries.map((entry) => (
        <div key={entry.id} className={`${menuItemClass} items-center ${entry.pinned ? 'bg-slate-800' : ''}`}>
          <button
            type="button"
            className="min-w-0 flex-1 break-words text-left"
            onClick={() => void copy(entry)}
          >
            {clipPreview(entry.text)}
          </button>
          <button
            type="button"
            className={iconBtn}
            aria-label="Copia negli appunti"
            title="Copia negli appunti"
            onClick={() => void copy(entry)}
          >
            <Copy size={14} />
          </button>
          <button
            type="button"
            className={iconBtn}
            aria-label={entry.pinned ? 'Sblocca la voce' : 'Fissa la voce'}
            title={entry.pinned ? 'Sblocca la voce' : 'Fissa la voce'}
            onClick={() => void window.desktop.clipboardHistory.pin(entry.id)}
          >
            {entry.pinned ? <PinOff size={14} /> : <Pin size={14} />}
          </button>
          <button
            type="button"
            className={iconBtnDanger}
            aria-label="Rimuovi dalla cronologia"
            title="Rimuovi dalla cronologia"
            onClick={() => void window.desktop.clipboardHistory.remove(entry.id)}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
    </PopoverFrame>
  )
}
