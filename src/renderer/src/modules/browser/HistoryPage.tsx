import { tabLabel } from '@shared/browser'
import { groupByDay, type HistoryEntry, searchHistory } from '@shared/browser-history'
import { useEffect, useState } from 'react'
import {
  askConfirm,
  btnDanger,
  Empty,
  field,
  ListRow,
  listBox,
  SectionTitle,
  useToast,
} from '../../components/ui'

const dayLabel = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
  })

/** Pagina «Cronologia» della sezione Browser: ricerca, raggruppamento per giorno, cancellazione. */
export function HistoryPage({ onOpen }: { onOpen: (url: string) => void }) {
  const [items, setItems] = useState<HistoryEntry[]>([])
  const [query, setQuery] = useState('')
  const toast = useToast()
  useEffect(() => {
    void window.desktop.browser
      .history()
      .then((list) => setItems(Array.isArray(list) ? list : []))
      .catch((e) => toast('error', String(e)))
  }, [toast])

  const clear = async () => {
    const ok = await askConfirm({
      title: 'Cancella la cronologia',
      text: 'Tutte le pagine visitate vengono tolte dalla cronologia. Cookie, accessi e preferiti restano. Non si può annullare.',
      confirmLabel: 'Cancella',
      danger: true,
    })
    if (ok) setItems(await window.desktop.browser.clearHistory())
  }

  const groups = groupByDay(searchHistory(items, query))
  return (
    <div className="h-full space-y-4 overflow-y-auto px-6 py-5">
      <div className="flex items-center gap-2">
        <input
          className={`${field} max-w-md`}
          aria-label="Cerca nella cronologia"
          placeholder="Cerca per titolo o indirizzo"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          type="button"
          className={btnDanger}
          disabled={items.length === 0}
          onClick={() => void clear()}
        >
          Cancella la cronologia
        </button>
      </div>
      {groups.length === 0 && (
        <Empty>
          {items.length === 0 ? 'La cronologia è vuota.' : 'Nessuna pagina corrisponde alla ricerca.'}
        </Empty>
      )}
      {groups.map((g) => (
        <section key={g.day} className="space-y-2" aria-label={dayLabel(g.day)}>
          <SectionTitle>{dayLabel(g.day)}</SectionTitle>
          <ul className={listBox}>
            {g.items.map((e) => (
              <ListRow
                key={e.id}
                title={`${timeLabel(e.visitedAt)} · ${tabLabel(e)}`}
                subtitle={e.url}
                onSelect={() => onOpen(e.url)}
                deleteLabel="Togli dalla cronologia"
                onDelete={() => void window.desktop.browser.removeHistory(e.id).then(setItems)}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
