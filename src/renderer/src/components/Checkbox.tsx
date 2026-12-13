import { Check } from 'lucide-react'

/**
 * Casella quadrata nello stile dell'app: colore primario quando è spuntata.
 * L'input vero è trasparente e sta sopra la casella disegnata, quindi resta un normale checkbox:
 * può stare dentro una <label> con il suo testo, e si usa come `<Checkbox checked onChange={(v) => …} />`.
 */
export function Checkbox({
  checked,
  onChange,
  label,
  title,
  disabled = false,
  className = '',
}: {
  checked: boolean
  onChange: (v: boolean) => void
  /** Nome accessibile, quando non c'è un testo visibile collegato. */
  label?: string
  title?: string
  disabled?: boolean
  /** Classi del contenitore (margini, allineamento). */
  className?: string
}) {
  return (
    <span className={`relative inline-flex h-4 w-4 shrink-0 ${className}`} title={title}>
      <input
        type="checkbox"
        className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden="true"
        className="flex h-full w-full items-center justify-center border border-slate-600 bg-slate-950 text-on-accent transition-colors peer-checked:border-emerald-400 peer-checked:bg-emerald-500 peer-focus-visible:outline-2 peer-focus-visible:outline-emerald-400 peer-focus-visible:outline-offset-2 peer-disabled:opacity-50"
      >
        {checked && <Check size={12} strokeWidth={3} />}
      </span>
    </span>
  )
}
