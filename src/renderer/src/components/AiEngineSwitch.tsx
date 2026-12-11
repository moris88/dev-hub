import type { AiEngine } from '@shared/ai-engine'
import { Switch } from './Switch'

/** Interruttore API / Claude Code con l'etichetta del motore scelto. */
export function AiEngineSwitch({
  engine,
  onChange,
  label = "Usa Claude Code invece dell'API",
}: {
  engine: AiEngine
  onChange: (engine: AiEngine) => void
  label?: string
}) {
  return (
    <span className="flex items-center gap-1.5 text-slate-400 text-xs">
      <Switch
        on={engine === 'claude-code'}
        label={label}
        onChange={(on) => onChange(on ? 'claude-code' : 'api')}
      />
      {/* larghezza fissa: cambiando motore l'interruttore non si sposta */}
      <span className="inline-block w-20">{engine === 'claude-code' ? 'Claude Code' : 'API'}</span>
    </span>
  )
}
