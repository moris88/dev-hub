import { type ClientAlias, type ProjectMeetings, validateAliases } from '@shared/meetings'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { btnPrimary, btnSecondary, field, iconBtnDanger, useToast } from '../../components/ui'

/** Clienti del progetto: il nome reale resta in locale, all'AI va solo l'alias («Cliente A»). */
export function AliasesPanel({
  groupKey,
  aliases,
  run,
}: {
  groupKey: string
  aliases: ClientAlias[]
  run: (op: () => Promise<ProjectMeetings>) => Promise<ProjectMeetings | null>
}) {
  const [rows, setRows] = useState<ClientAlias[]>(aliases)
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  const update = (index: number, patch: Partial<ClientAlias>) =>
    setRows((all) => all.map((r, i) => (i === index ? { ...r, ...patch } : r)))

  const save = async () => {
    const problem = validateAliases(rows.filter((r) => r.alias.trim() || r.name.trim()))
    if (problem) return toast('error', problem)
    setBusy(true)
    const pm = await run(() => window.desktop.meetings.saveAliases(groupKey, rows))
    setBusy(false)
    if (pm) toast('success', 'Clienti salvati.')
  }

  return (
    <details className="border border-slate-800 bg-slate-900 p-3">
      <summary className="cursor-pointer text-sm font-medium">
        Clienti (alias) · {aliases.length} definiti
      </summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-slate-400">
          Il nome reale resta in locale. All’AI arriva solo l’alias, come «Cliente A», e lo stesso cliente ha
          sempre lo stesso alias dentro questo progetto. Le email e i telefoni vengono oscurati in ogni caso.
        </p>
        {rows.map((row, index) => (
          <div key={index} className="grid grid-cols-[8rem_1fr_auto] items-center gap-2">
            <input
              className={field}
              aria-label="Alias"
              placeholder="Cliente A"
              value={row.alias}
              onChange={(e) => update(index, { alias: e.target.value })}
            />
            <input
              className={field}
              aria-label="Nome reale"
              placeholder="Nome reale del cliente"
              value={row.name}
              onChange={(e) => update(index, { name: e.target.value })}
            />
            <button
              type="button"
              className={iconBtnDanger}
              aria-label="Togli cliente"
              onClick={() => setRows((all) => all.filter((_, i) => i !== index))}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        <div className="flex flex-wrap justify-between gap-2">
          <button
            type="button"
            className={btnSecondary}
            onClick={() => setRows((all) => [...all, { alias: nextAlias(all), name: '' }])}
          >
            <Plus size={14} /> Aggiungi cliente
          </button>
          <button type="button" className={btnPrimary} disabled={busy} onClick={save}>
            Salva clienti
          </button>
        </div>
      </div>
    </details>
  )
}

/** Primo alias libero nella sequenza «Cliente A», «Cliente B», … */
export function nextAlias(list: ClientAlias[]): string {
  const used = new Set(list.map((r) => r.alias.trim().toLowerCase()))
  for (let i = 0; i < 26; i++) {
    const alias = `Cliente ${String.fromCharCode(65 + i)}`
    if (!used.has(alias.toLowerCase())) return alias
  }
  return 'Cliente'
}
