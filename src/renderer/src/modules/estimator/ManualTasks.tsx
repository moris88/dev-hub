import { autoSprints, emptyTask } from '@shared/estimate-manual'
import type { EstimateSprint, EstimateTask } from '@shared/types'
import { Plus, Trash2, Wand2 } from 'lucide-react'
import { btnSecondary, field, iconBtnDanger, SectionTitle } from '../../components/ui'

const num = (v: string) => Math.max(0, Number(v) || 0)

/** Tabella dei task della stima manuale: titolo, area, ore, descrizione. */
export function ManualTaskList({
  tasks,
  onChange,
}: {
  tasks: EstimateTask[]
  onChange: (tasks: EstimateTask[]) => void
}) {
  const set = (id: string, patch: Partial<EstimateTask>) =>
    onChange(tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)))
  return (
    <section className="space-y-2">
      <SectionTitle>Task</SectionTitle>
      <ul className="space-y-2">
        {tasks.map((t, i) => (
          <li key={t.id} className="space-y-2 border border-slate-800 p-3">
            <div className="grid gap-2 sm:grid-cols-[1fr_10rem_6rem_auto]">
              <input
                className={field}
                aria-label={`Titolo del task ${i + 1}`}
                placeholder="Titolo"
                value={t.title}
                onChange={(e) => set(t.id, { title: e.target.value })}
              />
              <input
                className={field}
                aria-label={`Area del task ${i + 1}`}
                placeholder="Area (es. Frontend)"
                value={t.area}
                onChange={(e) => set(t.id, { area: e.target.value })}
              />
              <input
                className={field}
                type="number"
                min={0}
                aria-label={`Ore del task ${i + 1}`}
                value={t.hours}
                onChange={(e) => set(t.id, { hours: num(e.target.value) })}
              />
              <button
                type="button"
                className={iconBtnDanger}
                aria-label={`Togli il task ${i + 1}`}
                onClick={() => onChange(tasks.filter((x) => x.id !== t.id))}
              >
                <Trash2 size={15} />
              </button>
            </div>
            <textarea
              className={field}
              rows={2}
              aria-label={`Descrizione del task ${i + 1}`}
              placeholder="Descrizione (facoltativa)"
              value={t.description}
              onChange={(e) => set(t.id, { description: e.target.value })}
            />
          </li>
        ))}
      </ul>
      <button
        type="button"
        className={btnSecondary}
        onClick={() => onChange([...tasks, emptyTask(tasks.length + 1)])}
      >
        <Plus size={14} /> Aggiungi task
      </button>
    </section>
  )
}

/** Sprint: generati dai task (40 h a settimana) e poi modificabili. */
export function ManualSprintList({
  sprints,
  tasks,
  onChange,
}: {
  sprints: EstimateSprint[]
  tasks: EstimateTask[]
  onChange: (sprints: EstimateSprint[]) => void
}) {
  const named = tasks.filter((t) => t.title.trim())
  const set = (i: number, patch: Partial<EstimateSprint>) =>
    onChange(sprints.map((s, j) => (j === i ? { ...s, ...patch } : s)))
  const toggleTask = (i: number, id: string) => {
    const s = sprints[i]
    if (!s) return
    set(i, {
      taskIds: s.taskIds.includes(id) ? s.taskIds.filter((x) => x !== id) : [...s.taskIds, id],
    })
  }
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle>Sprint</SectionTitle>
        <div className="flex gap-2">
          <button type="button" className={btnSecondary} onClick={() => onChange(autoSprints(tasks))}>
            <Wand2 size={14} /> Genera dai task
          </button>
          <button
            type="button"
            className={btnSecondary}
            onClick={() =>
              onChange([
                ...sprints,
                {
                  name: `Sprint ${sprints.length + 1}`,
                  goal: '',
                  outcome: '',
                  weekNumber: sprints.reduce((w, s) => Math.max(w, s.weekNumber + s.durationWeeks), 1),
                  durationWeeks: 1,
                  taskIds: [],
                },
              ])
            }
          >
            <Plus size={14} /> Aggiungi sprint
          </button>
        </div>
      </div>
      {sprints.length === 0 && (
        <p className="text-slate-500 text-sm">Nessuno sprint: generali dai task o aggiungili a mano.</p>
      )}
      <ul className="space-y-2">
        {sprints.map((s, i) => (
          <li key={i} className="space-y-2 border border-slate-800 p-3">
            <div className="grid gap-2 sm:grid-cols-[1fr_6rem_6rem_auto]">
              <input
                className={field}
                aria-label={`Nome dello sprint ${i + 1}`}
                value={s.name}
                onChange={(e) => set(i, { name: e.target.value })}
              />
              <input
                className={field}
                type="number"
                min={1}
                aria-label={`Settimana di inizio dello sprint ${i + 1}`}
                title="Settimana di inizio"
                value={s.weekNumber}
                onChange={(e) => set(i, { weekNumber: Math.max(1, num(e.target.value)) })}
              />
              <input
                className={field}
                type="number"
                min={1}
                aria-label={`Durata in settimane dello sprint ${i + 1}`}
                title="Durata (settimane)"
                value={s.durationWeeks}
                onChange={(e) => set(i, { durationWeeks: Math.max(1, num(e.target.value)) })}
              />
              <button
                type="button"
                className={iconBtnDanger}
                aria-label={`Togli lo sprint ${i + 1}`}
                onClick={() => onChange(sprints.filter((_, j) => j !== i))}
              >
                <Trash2 size={15} />
              </button>
            </div>
            <input
              className={field}
              aria-label={`Obiettivo dello sprint ${i + 1}`}
              placeholder="Obiettivo"
              value={s.goal}
              onChange={(e) => set(i, { goal: e.target.value })}
            />
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {named.map((t) => (
                <label key={t.id} className="flex items-center gap-1.5 text-slate-300 text-sm">
                  <input
                    type="checkbox"
                    checked={s.taskIds.includes(t.id)}
                    onChange={() => toggleTask(i, t.id)}
                  />
                  {t.title}
                </label>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
