import { type ClipEntry, type ClipKind, clipPreview } from '@shared/clipboard-history'
import { Copy, Eraser, Link2, Palette, Pin, PinOff, Search, Type } from 'lucide-react'
import { useState } from 'react'
import {
  askConfirm,
  Badge,
  btnSecondary,
  Empty,
  field,
  iconBtn,
  ListRow,
  listBox,
  useToast,
} from '../../components/ui'
import { useClipboardHistory } from '../../lib/useClipboardHistory'
import { ClipboardPrefs } from './ClipboardPrefs'

const KIND: Record<ClipKind, { label: string; icon: typeof Type }> = {
  text: { label: 'Testo', icon: Type },
  url: { label: 'Link', icon: Link2 },
  color: { label: 'Colore', icon: Palette },
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })

/** Cronologia degli appunti del computer: resta in locale, si può cercare, fissare e rimettere negli appunti. */
export function ClipboardHistoryTool() {
  const [query, setQuery] = useState('')
  const { history, error } = useClipboardHistory(query)
  const toast = useToast()

  const copy = async (entry: ClipEntry) => {
    try {
      await window.desktop.clipboardHistory.copy(entry.id)
      toast('success', 'Copiato negli appunti.')
    } catch {
      toast('error', 'Copia non riuscita.')
    }
  }

  const clear = async () => {
    const ok = await askConfirm({
      title: 'Svuotare la cronologia?',
      text: 'Le voci fissate restano. Le altre vengono eliminate e non si possono recuperare.',
      confirmLabel: 'Svuota',
      danger: true,
    })
    if (ok) await window.desktop.clipboardHistory.clear()
  }

  const entries = history?.entries ?? []

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      {history && (
        <ClipboardPrefs
          history={history}
          onChange={(prefs) => void window.desktop.clipboardHistory.setPrefs(prefs)}
        />
      )}

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative max-w-sm flex-1">
          <span className="sr-only">Cerca negli appunti</span>
          <Search
            size={14}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-slate-500"
          />
          <input
            className={`${field} pl-7`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cerca negli appunti…"
          />
        </label>
        {history?.paused && <Badge color="amber">In pausa</Badge>}
        <button
          type="button"
          className={`${btnSecondary} ml-auto`}
          onClick={() => void clear()}
          disabled={entries.length === 0}
        >
          <Eraser size={14} /> Svuota
        </button>
      </div>

      {error && <p className="border border-red-800 bg-red-950/40 p-2 text-red-300 text-sm">{error}</p>}

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {history && entries.length === 0 ? (
          <Empty>
            {query.trim()
              ? 'Nessuna voce corrisponde alla ricerca.'
              : 'Non ci sono ancora appunti. Copia qualcosa e comparirà qui.'}
          </Empty>
        ) : (
          <ul className={listBox}>
            {entries.map((entry) => {
              const { label, icon: Icon } = KIND[entry.kind]
              return (
                <ListRow
                  key={entry.id}
                  active={entry.pinned}
                  leading={
                    entry.kind === 'color' ? (
                      <span
                        aria-hidden="true"
                        className="inline-block h-4 w-4 border border-slate-600"
                        style={{ backgroundColor: entry.text.trim() }}
                      />
                    ) : (
                      <Icon size={14} aria-hidden="true" className="text-slate-500" />
                    )
                  }
                  title={clipPreview(entry.text)}
                  subtitle={`${label} · ${when(entry.at)}${entry.pinned ? ' · fissato' : ''}`}
                  onSelect={() => void copy(entry)}
                  actions={
                    <>
                      <button
                        type="button"
                        className={iconBtn}
                        aria-label="Copia negli appunti"
                        onClick={() => void copy(entry)}
                      >
                        <Copy size={14} />
                      </button>
                      <button
                        type="button"
                        className={iconBtn}
                        aria-label={entry.pinned ? 'Sblocca la voce' : 'Fissa la voce'}
                        onClick={() => void window.desktop.clipboardHistory.pin(entry.id)}
                      >
                        {entry.pinned ? <PinOff size={14} /> : <Pin size={14} />}
                      </button>
                    </>
                  }
                  onDelete={() => void window.desktop.clipboardHistory.remove(entry.id)}
                  deleteLabel="Rimuovi dalla cronologia"
                />
              )
            })}
          </ul>
        )}
      </div>

      {history && (
        <p className="text-slate-500 text-xs">
          {entries.length} {entries.length === 1 ? 'voce' : 'voci'} · massimo {history.max} non fissate ·
          testi fino a 20.000 caratteri · niente viene inviato a nessuno
        </p>
      )}
    </div>
  )
}
