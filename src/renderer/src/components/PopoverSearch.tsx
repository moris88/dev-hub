import { Search } from 'lucide-react'

/** Campo di ricerca in cima a un menu della barra: si apre già con il cursore dentro. */
export function PopoverSearch({
  value,
  onChange,
  onEnter,
  label,
}: {
  value: string
  onChange: (value: string) => void
  /** Invio: sceglie la prima voce rimasta. */
  onEnter: () => void
  label: string
}) {
  return (
    <div className="flex items-center gap-2 border-slate-800 border-b px-2 pb-1.5">
      <Search size={14} className="shrink-0 text-slate-500" aria-hidden="true" />
      <input
        autoFocus
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            onEnter()
          }
        }}
        placeholder="Cerca…"
        aria-label={label}
        className="min-w-0 flex-1 bg-transparent py-1 text-slate-200 text-sm outline-none placeholder:text-slate-600"
      />
    </div>
  )
}
