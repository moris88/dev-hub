import { Checkbox } from '../../components/Checkbox'

/** Scelta degli assegnatari tra i collaboratori della repo, con le spunte come per le etichette. */
export function AssigneePicker({
  options,
  picked,
  onChange,
}: {
  options: string[]
  picked: string[]
  onChange: (next: string[]) => void
}) {
  if (options.length === 0)
    return <p className="text-slate-500 text-xs">Nessun collaboratore disponibile per gli assegnatari.</p>
  return (
    <fieldset className="space-y-1 text-slate-300 text-xs">
      <legend className="mb-1 text-slate-400">Assegnatari</legend>
      <div className="flex max-h-48 flex-wrap gap-3 overflow-auto">
        {options.map((login) => (
          <label key={login} className="flex items-center gap-1">
            <Checkbox
              checked={picked.includes(login)}
              onChange={(v) => onChange(v ? [...picked, login] : picked.filter((x) => x !== login))}
            />
            {login}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
