import type { HistoryEntry } from '@shared/browser-history'
import { suggestUrls } from '@shared/browser-suggest'
import { useAtomValue } from 'jotai'
import { History, Star } from 'lucide-react'
import { type RefObject, useMemo, useState } from 'react'
import { field } from '../../components/ui'
import { browserBookmarksAtom } from '../../store/browser'

/**
 * Campo indirizzo con i suggerimenti da preferiti e cronologia. La tendina ha `data-browser-overlay`:
 * mentre è aperta il sito (vista nativa sopra il DOM) viene nascosto, altrimenti la coprirebbe.
 */
export function AddressInput({
  inputRef,
  value,
  onChange,
  onPick,
}: {
  inputRef: RefObject<HTMLInputElement | null>
  value: string
  onChange: (text: string) => void
  onPick: (url: string) => void
}) {
  const bookmarks = useAtomValue(browserBookmarksAtom)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(-1)
  const items = useMemo(
    () => (open ? suggestUrls(value, bookmarks, history) : []),
    [open, value, bookmarks, history],
  )

  const pick = (url: string) => {
    setOpen(false)
    onChange(url)
    onPick(url)
  }

  return (
    <div className="relative min-w-0 flex-1">
      <input
        ref={inputRef}
        className={`${field} py-1`}
        aria-label="Indirizzo"
        placeholder="Indirizzo (es. github.com), /search parole o /ai domanda"
        role="combobox"
        aria-expanded={items.length > 0}
        aria-controls="browser-suggestions"
        aria-autocomplete="list"
        autoComplete="off"
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          setIndex(-1)
          setOpen(true)
        }}
        onFocus={(e) => {
          e.target.select()
          void window.desktop.browser.history().then(setHistory, () => undefined)
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (!items.length) return
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            const step = e.key === 'ArrowDown' ? 1 : -1
            // -1 = nessuna voce: si scorre da lì alle voci e si torna al testo scritto
            setIndex((i) => {
              const next = i + step
              return next < -1 ? items.length - 1 : next >= items.length ? -1 : next
            })
          } else if (e.key === 'Escape') {
            e.preventDefault()
            setOpen(false)
          } else if (e.key === 'Enter' && items[index]) {
            e.preventDefault()
            pick(items[index].url)
          }
        }}
      />
      {items.length > 0 && (
        <div
          id="browser-suggestions"
          role="listbox"
          aria-label="Suggerimenti"
          data-browser-overlay
          className="absolute top-full right-0 left-0 z-40 mt-1 border border-slate-700 bg-slate-950 py-1 shadow-xl"
        >
          {items.map((s, i) => (
            <div
              key={s.url}
              role="option"
              tabIndex={-1}
              aria-selected={i === index}
              // mousedown: arriva prima che il campo perda il fuoco e chiuda la tendina
              onMouseDown={(e) => {
                e.preventDefault()
                pick(s.url)
              }}
              onMouseEnter={() => setIndex(i)}
              className={`flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-sm ${i === index ? 'bg-slate-800' : ''}`}
            >
              {s.source === 'bookmark' ? (
                <Star size={13} className="shrink-0 text-amber-300" />
              ) : (
                <History size={13} className="shrink-0 text-slate-500" />
              )}
              <span className="min-w-0 flex-1 truncate text-slate-100">{s.title || s.url}</span>
              <span className="max-w-[50%] truncate text-slate-500 text-xs">{s.url}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
