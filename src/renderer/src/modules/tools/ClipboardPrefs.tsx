import { CLIP_MAX_OPTIONS, type ClipHistory } from '@shared/clipboard-history'
import { Pause, Play } from 'lucide-react'
import { Switch } from '../../components/Switch'
import { fieldFixed } from '../../components/ui'

type Prefs = Partial<Pick<ClipHistory, 'paused' | 'ignorePasswords' | 'max'>>

/** Impostazioni della cronologia: registrazione, filtro password e numero di voci. */
export function ClipboardPrefs({
  history,
  onChange,
}: {
  history: ClipHistory
  onChange: (prefs: Prefs) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border border-slate-800 p-3">
      <div className="flex items-center gap-2 text-slate-300 text-sm">
        <Switch
          on={!history.paused}
          label="Registra gli appunti"
          onChange={(on) => onChange({ paused: !on })}
        />
        <span className="flex items-center gap-1">
          {history.paused ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
          {history.paused ? 'Registrazione in pausa' : 'Registrazione attiva'}
        </span>
      </div>
      <div className="flex items-center gap-2 text-slate-300 text-sm">
        <Switch
          on={history.ignorePasswords}
          label="Ignora password e token"
          onChange={(on) => onChange({ ignorePasswords: on })}
        />
        <span>Ignora password e token</span>
      </div>
      <label className="flex items-center gap-2 text-slate-300 text-sm">
        Voci da conservare
        <select
          className={fieldFixed}
          value={history.max}
          onChange={(e) => onChange({ max: Number(e.target.value) })}
        >
          {CLIP_MAX_OPTIONS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
