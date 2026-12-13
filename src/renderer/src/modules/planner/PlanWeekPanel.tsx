import type { PlanWeekResult } from '@shared/ipc'
import type { Task } from '@shared/types'
import { Loader2, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { btnPrimary, btnSecondary, iconBtn } from '../../components/ui'

export interface PlanSlotInfo {
  id: string
  label: string
  when: string
}

/** Riquadro sopra il calendario con la proposta dell'AI: ogni abbinamento si può escludere prima di applicarlo. */
export function PlanWeekPanel({
  result,
  slots,
  tasks,
  onApply,
  onClose,
}: {
  result: PlanWeekResult | null
  slots: PlanSlotInfo[]
  tasks: Task[]
  onApply: (picked: { slotId: string; taskId: string }[]) => void
  onClose: () => void
}) {
  const [skipped, setSkipped] = useState<Set<string>>(new Set())
  const slotById = new Map(slots.map((s) => [s.id, s]))
  const taskById = new Map(tasks.map((t) => [t.id, t]))
  const picked = result?.assignments.filter((a) => !skipped.has(a.slotId)) ?? []

  return (
    <section
      aria-label="Proposta dell'AI per la settimana"
      className="space-y-3 border border-emerald-400/40 bg-panel p-4"
    >
      <header className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold text-sm">
          <Sparkles size={15} className="text-emerald-300" /> Proposta dell'AI per la settimana
        </h3>
        <button type="button" className={iconBtn} aria-label="Chiudi la proposta" onClick={onClose}>
          <X size={15} />
        </button>
      </header>
      {!result ? (
        <p className="flex items-center gap-2 text-slate-400 text-sm">
          <Loader2 size={16} className="animate-spin" /> Sto pianificando la settimana…
        </p>
      ) : (
        <div className="space-y-4">
          {result.summary && <p className="text-slate-300 text-sm">{result.summary}</p>}
          {result.assignments.length === 0 ? (
            <p className="text-slate-500 text-sm">
              L'AI non ha trovato abbinamenti da fissare: resta valido il piano automatico.
            </p>
          ) : (
            <ul className="space-y-2">
              {result.assignments.map((a) => {
                const slot = slotById.get(a.slotId)
                const task = taskById.get(a.taskId)
                if (!slot || !task) return null
                return (
                  <li key={a.slotId} className="border border-slate-800 p-3">
                    <label className="flex cursor-pointer items-start gap-3">
                      <Checkbox
                        className="mt-1"
                        checked={!skipped.has(a.slotId)}
                        onChange={(v) =>
                          setSkipped((current) => {
                            const next = new Set(current)
                            if (v) next.delete(a.slotId)
                            else next.add(a.slotId)
                            return next
                          })
                        }
                      />
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="block text-slate-500 text-xs">
                          {slot.when} · {slot.label}
                        </span>
                        <span className="block font-medium text-slate-100">📌 {task.title}</span>
                        {a.reason && <span className="block text-slate-400 text-xs">{a.reason}</span>}
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          )}
          <p className="text-slate-500 text-xs">
            Gli slot non elencati restano distribuiti dal piano automatico. Puoi togliere un fissaggio dal
            blocco in calendario in qualsiasi momento.
          </p>
        </div>
      )}
      {result && (
        <div className="flex justify-end gap-2">
          <button type="button" className={btnSecondary} onClick={onClose}>
            Scarta
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={!picked.length}
            onClick={() => onApply(picked.map(({ slotId, taskId }) => ({ slotId, taskId })))}
          >
            <Sparkles size={14} /> Applica {picked.length}
          </button>
        </div>
      )}
    </section>
  )
}
