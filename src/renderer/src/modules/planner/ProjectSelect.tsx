import { isEmergencyCard, type PlannerProject, type ProjectPriority } from '@shared/planner/scheduler'
import { field } from '../../components/ui'

/** Scelta del progetto di un meeting: prima quelli della settimana per priorità, poi gli altri progetti dell'app. */
export function ProjectSelect({
  projects,
  others = [],
  value,
  onChange,
  disabled,
  inputClass = field,
}: {
  projects: PlannerProject[]
  /** Progetti dell'app non in priorità questa settimana (valore = id del progetto dell'app). */
  others?: { id: string; name: string }[]
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  inputClass?: string
}) {
  return (
    <select
      className={inputClass}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      aria-label="Progetto del meeting"
    >
      <option value="">Generico (nessun progetto)</option>
      {(['P1', 'P2', 'P3'] as ProjectPriority[]).flatMap((priority) =>
        projects
          .filter((project) => project.priority === priority && !isEmergencyCard(project))
          .map((project) => (
            <option key={project.id} value={project.id}>
              {priority} · {project.name}
            </option>
          )),
      )}
      {others.length > 0 && (
        <optgroup label="Altri progetti">
          {others.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  )
}
