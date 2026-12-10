import type { SearchOptions } from '@shared/ide-search'
import { CaseSensitive, Regex, WholeWord } from 'lucide-react'

const OPTIONS = [
  { key: 'matchCase', label: 'Maiuscole/minuscole', Icon: CaseSensitive },
  { key: 'wholeWord', label: 'Parola intera', Icon: WholeWord },
  { key: 'regex', label: 'Espressione regolare', Icon: Regex },
] as const

/** I tre interruttori di VS Code: tutti spenti = ricerca «simile», accesi = stringa esatta. */
export function SearchOptionsBar({
  value,
  onChange,
}: {
  value: SearchOptions
  onChange: (next: SearchOptions) => void
}) {
  return (
    <div className="flex shrink-0 gap-0.5">
      {OPTIONS.map(({ key, label, Icon }) => (
        <button
          key={key}
          type="button"
          aria-pressed={value[key]}
          aria-label={label}
          title={label}
          className={`border p-1 ${
            value[key]
              ? 'border-emerald-400 bg-emerald-400/10 text-white'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
          onClick={() => onChange({ ...value, [key]: !value[key] })}
        >
          <Icon size={14} />
        </button>
      ))}
    </div>
  )
}
