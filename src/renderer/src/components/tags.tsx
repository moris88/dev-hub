import { collectTags, hasTag, parseTags } from '@shared/tags'
import { useState } from 'react'
import { chip, fieldFixed } from './ui'

/** Campo "tag separati da virgola" per gli editor con salvataggio automatico (usare con `key` sull'elemento). */
export function TagInput({
  tags = [],
  onChange,
  label,
  className = '',
}: {
  tags: string[]
  onChange: (tags: string[]) => void
  label: string
  className?: string
}) {
  // Il testo resta locale mentre si scrive, altrimenti la virgola appena digitata sparirebbe.
  const [text, setText] = useState(() => tags.join(', '))
  return (
    <input
      aria-label={label}
      className={`${fieldFixed} ${className}`}
      placeholder="Tag separati da virgola"
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        onChange(parseTags(e.target.value))
      }}
      onBlur={() => setText(parseTags(text).join(', '))}
    />
  )
}

/** Tag disponibili e tag scelto per filtrare un elenco. */
export function useTagFilter(items: { tags?: string[] }[]) {
  const [selected, setSelected] = useState<string | null>(null)
  const tags = collectTags(items)
  // Se il tag attivo non esiste più (elemento eliminato o tag rinominato) il filtro si spegne da solo.
  const active = selected && hasTag(tags, selected) ? selected : null
  return {
    tags,
    active,
    toggle: (tag: string) => setSelected(active === tag ? null : tag),
    clear: () => setSelected(null),
  }
}

export function TagFilter({ filter }: { filter: ReturnType<typeof useTagFilter> }) {
  if (filter.tags.length === 0) return null
  return (
    <div role="group" aria-label="Filtra per tag" className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
      {filter.tags.map((t) => (
        <button
          key={t}
          type="button"
          aria-pressed={filter.active === t}
          onClick={() => filter.toggle(t)}
          className={chip(filter.active === t, true)}
        >
          {t}
        </button>
      ))}
    </div>
  )
}
