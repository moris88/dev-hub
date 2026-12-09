import {
  draftFromResult,
  emptyDraft,
  MANUAL_MODEL,
  type ManualDraft,
  resultFromDraft,
} from '@shared/estimate-manual'
import { newId, nowIso } from '@shared/factories'
import type { Estimate } from '@shared/types'
import { Save } from 'lucide-react'
import { useMemo, useState } from 'react'
import { btnPrimary, btnSecondary, field, Label, SectionTitle, useToast } from '../../components/ui'
import { useWork } from '../../store/work'
import { DEFAULT_INPUT } from './defaults'
import { ManualSprintList, ManualTaskList } from './ManualTasks'
import { TechStackSelector } from './TechStackSelector'

/**
 * Stima scritta a mano, senza AI: stessa struttura di quelle generate (task, ore, sprint, testi),
 * quindi si esporta e si applica ai progetti allo stesso modo. Serve anche a modificarne una esistente.
 */
export function ManualEstimate({
  estimate,
  onSaved,
  onCancel,
}: {
  estimate?: Estimate
  onSaved: (id: string) => void
  onCancel?: () => void
}) {
  const work = useWork()
  const toast = useToast()
  const [name, setName] = useState(estimate?.name ?? '')
  const [techStack, setTechStack] = useState(estimate?.input.techStack ?? '')
  const [draft, setDraft] = useState<ManualDraft>(() =>
    estimate ? draftFromResult(estimate.result) : emptyDraft(),
  )
  const set = <K extends keyof ManualDraft>(k: K, v: ManualDraft[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const result = useMemo(() => resultFromDraft(draft), [draft])

  const save = () => {
    if (!name.trim()) return toast('error', 'Dai un nome alla stima.')
    if (result.tasks.length === 0) return toast('error', 'Aggiungi almeno un task con titolo.')
    const at = nowIso()
    const next: Estimate = estimate
      ? {
          ...estimate,
          name: name.trim(),
          input: { ...estimate.input, techStack },
          result,
          previousResult: estimate.result,
          updatedAt: at,
        }
      : {
          id: newId(),
          name: name.trim(),
          projectId: null,
          input: { ...DEFAULT_INPUT, techStack },
          result,
          model: MANUAL_MODEL,
          createdAt: at,
          updatedAt: at,
          appliedSprintIds: [],
          deletedAt: null,
        }
    work.saveEstimate(next)
    toast('success', estimate ? 'Stima aggiornata.' : 'Stima salvata.')
    onSaved(next.id)
  }

  const text = (k: 'objective' | 'classification' | 'complexity', label: string) => (
    <Label text={label}>
      <input className={field} value={draft[k]} onChange={(e) => set(k, e.target.value)} />
    </Label>
  )
  const area = (k: 'features' | 'assumptions' | 'risks', label: string) => (
    <Label text={`${label} (una per riga)`}>
      <textarea className={field} rows={3} value={draft[k]} onChange={(e) => set(k, e.target.value)} />
    </Label>
  )

  return (
    <div className="max-w-4xl space-y-5">
      <h2 className="font-semibold text-lg">{estimate ? 'Modifica la stima' : 'Nuova stima manuale'}</h2>
      <p className="text-slate-400 text-sm">
        Nessuna AI: compili tu task, ore e sprint. I totali si calcolano da soli.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Label text="Nome">
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} />
        </Label>
        {text('objective', 'Obiettivo')}
        {text('classification', 'Classificazione')}
        {text('complexity', 'Complessità')}
      </div>
      <Label text="Tecnologie">
        <TechStackSelector
          scope={estimate?.input.scope ?? 'Full-stack'}
          value={techStack}
          onChange={setTechStack}
        />
      </Label>
      {area('features', 'Funzionalità')}
      <ManualTaskList tasks={draft.tasks} onChange={(tasks) => set('tasks', tasks)} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Label text="Ore di buffer">
          <input
            className={field}
            type="number"
            min={0}
            value={draft.bufferHours}
            onChange={(e) => set('bufferHours', Math.max(0, Number(e.target.value) || 0))}
          />
        </Label>
        <Label text="Ore per richieste di modifica">
          <input
            className={field}
            type="number"
            min={0}
            value={draft.changeRequestHours}
            onChange={(e) => set('changeRequestHours', Math.max(0, Number(e.target.value) || 0))}
          />
        </Label>
      </div>
      <ManualSprintList sprints={draft.sprints} tasks={draft.tasks} onChange={(s) => set('sprints', s)} />
      {area('assumptions', 'Assunzioni')}
      {area('risks', 'Rischi')}
      <section className="space-y-2">
        <SectionTitle>Riepilogo</SectionTitle>
        <p className="text-slate-300 text-sm">
          {result.tasks.length} task · {result.totalHours} h totali · {result.totalDays} giornate ·{' '}
          {result.sprints.length} sprint
        </p>
      </section>
      <div className="flex gap-2">
        <button type="button" className={btnPrimary} onClick={save}>
          <Save size={14} /> Salva stima
        </button>
        {onCancel && (
          <button type="button" className={btnSecondary} onClick={onCancel}>
            Annulla
          </button>
        )}
      </div>
    </div>
  )
}
