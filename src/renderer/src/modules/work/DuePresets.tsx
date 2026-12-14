import { DUE_PRESETS, type DuePresetId, dueDateOfPreset } from '@shared/due-presets'
import { chip } from '../../components/ui'

/** Pulsanti per scegliere subito una scadenza comune (oggi, domani, fra 3 giorni…). */
export function DuePresets({ current, onPick }: { current: string | null; onPick: (date: string) => void }) {
  return (
    <div role="group" aria-label="Scadenze rapide" className="flex flex-wrap gap-1.5 pt-1.5">
      {DUE_PRESETS.map((preset) => {
        const date = dueDateOfPreset(preset.id as DuePresetId)
        return (
          <button
            key={preset.id}
            type="button"
            className={chip(current === date, true)}
            aria-pressed={current === date}
            title={date}
            onClick={() => onPick(date)}
          >
            {preset.label}
          </button>
        )
      })}
    </div>
  )
}
