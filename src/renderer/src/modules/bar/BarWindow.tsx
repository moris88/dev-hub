import { type BarModuleId, type BarSettings, barModuleLabel, isVerticalEdge } from '@shared/bar'
import { useEffect, useState } from 'react'
import { BAR_ICONS } from '../../lib/bar-icons'
import { BarClock } from './BarClock'

/** Barra di sistema: finestra a parte, sempre in primo piano, con i moduli scelti in Impostazioni → Barra. */
export function BarWindow() {
  const [settings, setSettings] = useState<BarSettings | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void window.desktop.bar
      .state()
      .then(setSettings)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }, [])

  if (!settings) return null
  const vertical = isVerticalEdge(settings.edge)

  const run = (id: BarModuleId) => {
    setError(null)
    window.desktop.bar.run(id).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }

  return (
    <div
      role="toolbar"
      aria-label={error ?? 'Barra di sistema'}
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      className={`flex h-screen w-screen gap-1 bg-canvas p-1 ${vertical ? 'flex-col' : 'flex-row'} ${
        error ? 'border border-red-700' : 'border border-slate-700'
      }`}
    >
      {settings.modules.map((id) => {
        const Icon = BAR_ICONS[id]
        const label = barModuleLabel(id)
        return (
          <button
            key={id}
            type="button"
            title={label}
            aria-label={label}
            onClick={() => run(id)}
            className="press flex min-h-0 min-w-0 flex-1 items-center justify-center text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            {id === 'clock' ? <BarClock vertical={vertical} /> : <Icon size={16} aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}
