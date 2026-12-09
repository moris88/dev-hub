import { useCallback, useState } from 'react'
import { api } from '../api'
import { btnDanger, btnPrimary, DetailBar, errorText, field, Label, Message, row, useLoad } from '../ui'

interface TextItem {
  id: string
  title: string
  content: string
  updatedAt: string
}

/** Note e documenti: elenco, ricerca, modifica di titolo e testo Markdown. */
export function TextItemsView({ area, noun }: { area: 'notes' | 'docs'; noun: string }) {
  const load = useCallback(() => api.get<TextItem[]>(area), [area])
  const { data, error, reload } = useLoad(load)
  const [open, setOpen] = useState<TextItem | null>(null)
  const [search, setSearch] = useState('')

  if (open)
    return (
      <TextDetail
        area={area}
        item={open}
        noun={noun}
        onClose={() => {
          setOpen(null)
          reload()
        }}
      />
    )

  const q = search.trim().toLowerCase()
  const visible = (data ?? []).filter(
    (i) => !q || i.title.toLowerCase().includes(q) || i.content.toLowerCase().includes(q),
  )

  return (
    <div>
      <div className="flex gap-2 border-slate-800 border-b p-3">
        <input
          className={field}
          placeholder="Cerca"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button
          type="button"
          className={btnPrimary}
          onClick={() => void api.post<TextItem>(area, {}).then(setOpen)}
        >
          Nuovo
        </button>
      </div>
      {error && <Message tone="error">{error}</Message>}
      {data && visible.length === 0 && <Message>Nessun elemento.</Message>}
      <ul>
        {visible.map((i) => (
          <li key={i.id}>
            <button type="button" className={row} onClick={() => setOpen(i)}>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{i.title || i.content.split('\n')[0] || '(vuoto)'}</span>
                <span className="block truncate text-slate-500 text-xs">
                  {new Date(i.updatedAt).toLocaleString('it-IT')}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function TextDetail({
  area,
  item,
  noun,
  onClose,
}: {
  area: string
  item: TextItem
  noun: string
  onClose: () => void
}) {
  const [title, setTitle] = useState(item.title)
  const [content, setContent] = useState(item.content)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    try {
      await api.patch(`${area}/${item.id}`, { title, content })
      onClose()
    } catch (e) {
      setError(errorText(e))
    }
  }
  const trash = async () => {
    if (!confirm(`Spostare ${noun} nel cestino?`)) return
    await api.del(`${area}/${item.id}`)
    onClose()
  }

  return (
    <div className="flex min-h-full flex-col">
      <DetailBar onBack={onClose}>
        <button type="button" className={btnDanger} onClick={() => void trash()}>
          Cestino
        </button>
        <button type="button" className={btnPrimary} onClick={() => void save()}>
          Salva
        </button>
      </DetailBar>
      {error && <Message tone="error">{error}</Message>}
      <div className="flex flex-1 flex-col gap-3 p-3">
        <Label text="Titolo">
          <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Label>
        <textarea
          aria-label="Testo (Markdown)"
          className={`${field} min-h-[60vh] flex-1 font-mono`}
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
      </div>
    </div>
  )
}
