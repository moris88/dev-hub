import { type ClipEntry, clipPreview } from '@shared/clipboard-history'
import { ClipboardList, Copy } from 'lucide-react'
import { useEffect } from 'react'
import { iconBtn, ListRow, listBox } from '../../components/ui'
import { useClipboardHistory } from '../../lib/useClipboardHistory'

/** Menu della cronologia appunti aperto dalla barra: copia o elimina una voce, o apre la sezione. */
export function BarClipsPopover() {
  const { history, error } = useClipboardHistory('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.barEvents.close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Copiata la voce, il menu si chiude: è già negli appunti, come con il clic in Strumenti.
  const copy = async (entry: ClipEntry) => {
    await window.desktop.clipboardHistory.copy(entry.id)
    void window.desktop.barEvents.close()
  }

  const entries = history?.entries ?? []

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden border border-slate-700 bg-panel">
      {error && <p className="border-b border-red-800 bg-red-950/40 p-2 text-red-300 text-xs">{error}</p>}
      <ul className={`${listBox} min-h-0 flex-1 overflow-y-auto border-0`}>
        <ListRow
          leading={<ClipboardList size={15} className="text-emerald-400" />}
          title="Apri la cronologia appunti"
          onSelect={() => void window.desktop.barEvents.openSection('clipboard')}
        />
        {history && entries.length === 0 && (
          <li className="px-3 py-2 text-slate-500 text-xs">Non ci sono ancora appunti.</li>
        )}
        {entries.map((entry) => (
          <ListRow
            key={entry.id}
            active={entry.pinned}
            title={clipPreview(entry.text)}
            onSelect={() => void copy(entry)}
            actions={
              <button
                type="button"
                className={iconBtn}
                aria-label="Copia negli appunti"
                onClick={() => void copy(entry)}
              >
                <Copy size={14} />
              </button>
            }
            onDelete={() => void window.desktop.clipboardHistory.remove(entry.id)}
            deleteLabel="Rimuovi dalla cronologia"
          />
        ))}
      </ul>
    </div>
  )
}
