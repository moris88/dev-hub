import { type ClipEntry, clipPreview } from '@shared/clipboard-history'
import { ClipboardList, Copy, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { MenuGroupsList, menuInfoClass, menuItemClass } from '../../components/MenuButton'
import { PopoverFrame } from '../../components/PopoverFrame'
import { field, iconBtn, iconBtnDanger } from '../../components/ui'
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
