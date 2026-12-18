import { type ClipEntry, clipPreview } from '@shared/clipboard-history'
import { ClipboardList, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { PopoverFrame } from '../../components/PopoverFrame'
import { field, iconBtn, ListRow, listBox } from '../../components/ui'
import { useClipboardHistory } from '../../lib/useClipboardHistory'

/** Menu della cronologia appunti aperto dalla barra: cerca, copia o elimina una voce, o apre la sezione. */
export function BarClipsPopover() {
  const [query, setQuery] = useState('')
  const { history, error } = useClipboardHistory(query)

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
    <PopoverFrame title="Cronologia appunti">
      {error && <p className="border-b border-red-800 bg-red-950/40 p-2 text-red-300 text-xs">{error}</p>}
      <div className="border-slate-800 border-b p-1.5">
        <input
          type="search"
          aria-label="Cerca negli appunti"
          placeholder="Cerca negli appunti…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={field}
        />
      </div>
      <ul className={`${listBox}`}>
        <ListRow
          wrap
          leading={<ClipboardList size={15} className="text-emerald-400" />}
          title="Apri la cronologia appunti"
          onSelect={() => void window.desktop.barEvents.openSection('clipboard')}
        />
        {history && entries.length === 0 && (
          <li className="px-3 py-2 text-slate-500 text-xs">
            {query.trim() ? 'Nessun appunto corrisponde alla ricerca.' : 'Non ci sono ancora appunti.'}
          </li>
        )}
        {entries.map((entry) => (
          <ListRow
            wrap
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
    </PopoverFrame>
  )
}
