import { type SiteIconName, searchSiteIcons } from '@shared/site-icons'
import { useState } from 'react'
import { btnSecondary, field } from '../../components/ui'
import { SITE_ICON_COMPONENTS } from '../../lib/site-icons'

/** Icona di un sito fissato, come appare nelle liste. */
export function SiteGlyph({ icon, size = 16 }: { icon: SiteIconName; size?: number }) {
  const Icon = SITE_ICON_COMPONENTS[icon]
  return <Icon size={size} className="text-slate-400" aria-hidden="true" />
}

/** Scelta dell'icona di un sito fissato: pulsante che apre la ricerca e la griglia del catalogo. */
export function SiteIconPicker({
  value,
  onChange,
}: {
  value: SiteIconName
  onChange: (icon: SiteIconName) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const Current = SITE_ICON_COMPONENTS[value]
  const icons = searchSiteIcons(query)

  return (
    <div className="space-y-2">
      <button type="button" className={btnSecondary} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Current size={14} /> Icona nella sidebar
      </button>
      {open && (
        <div className="space-y-2 border border-slate-800 p-2">
          <input
            className={field}
            aria-label="Cerca un'icona"
            placeholder="Cerca: casa, notizie, soldi, codice…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {icons.length === 0 ? (
            <p className="text-slate-500 text-sm">Nessuna icona trovata.</p>
          ) : (
            <div className="grid max-h-64 grid-cols-6 gap-1 overflow-y-auto pr-1 sm:grid-cols-8 md:grid-cols-10">
              {icons.map(({ name }) => {
                const Icon = SITE_ICON_COMPONENTS[name]
                const active = name === value
                return (
                  <button
                    key={name}
                    type="button"
                    title={name}
                    aria-label={name}
                    aria-pressed={active}
                    onClick={() => onChange(name)}
                    className={`press flex items-center justify-center border p-2 ${
                      active
                        ? 'border-emerald-400 bg-emerald-400/10 text-white'
                        : 'border-slate-800 text-slate-400 hover:border-slate-600 hover:text-white'
                    }`}
                  >
                    <Icon size={18} />
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
