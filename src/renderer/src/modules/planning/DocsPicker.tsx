import type { DocName } from '@shared/planning/types'
import { useEffect, useState } from 'react'

/** I .md del planning presenti nella cartella, da spuntare per toglierli. Nessuno spuntato all'inizio. */
export function DocsPicker({
  folder,
  file = '',
  value,
  onChange,
}: {
  folder: string
  /** Planning in archivio; vuoto = quello in corso. */
  file?: string
  value: DocName[]
  onChange: (docs: DocName[]) => void
}) {
  const [present, setPresent] = useState<DocName[] | null>(null)
  useEffect(() => {
    window.desktop.planning.rootDocs(folder, file).then(setPresent, () => setPresent([]))
  }, [folder, file])

  if (!present) return null
  if (!present.length)
    return <p className="text-slate-500 text-xs">Nella cartella del planning non ci sono file .md.</p>
  return (
    <fieldset className="space-y-1 text-slate-300 text-sm">
      <legend className="mb-1 text-slate-400 text-xs">
        File da cancellare dalla cartella del planning (ne resta una copia in .devhub/planning/archive/docs):
      </legend>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={value.length === present.length}
          onChange={(e) => onChange(e.target.checked ? present : [])}
        />
        Tutti
      </label>
      {present.map((d) => (
        <label key={d} className="flex items-center gap-2 pl-4 font-mono">
          <input
            type="checkbox"
            checked={value.includes(d)}
            onChange={(e) => onChange(e.target.checked ? [...value, d] : value.filter((x) => x !== d))}
          />
          {d}.md
        </label>
      ))}
    </fieldset>
  )
}
