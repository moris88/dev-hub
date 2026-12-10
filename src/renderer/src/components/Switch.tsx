/** Binario dell'interruttore quadrato (solo grafica): colore primario quando è acceso. */
export function SwitchTrack({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-block h-6 w-11 shrink-0 border transition-colors ${
        on ? 'border-emerald-400 bg-emerald-500' : 'border-slate-600 bg-slate-800'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-4 w-4 bg-white transition-transform ${on ? 'translate-x-5' : ''}`}
      />
    </span>
  )
}

/** Interruttore quadrato, coerente con lo stile dell'app. */
export function Switch({
  on,
  label,
  onChange,
}: {
  on: boolean
  label: string
  onChange: (v: boolean) => void
}) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}>
      <SwitchTrack on={on} />
    </button>
  )
}
