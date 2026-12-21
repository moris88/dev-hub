import { FileText } from 'lucide-react'

/** Apre la riunione del Planner nella sezione Riunioni (trascrizioni, azioni, link). Il clic non apre l'editor dello slot. */
export function OpenMeetingLink({
  title,
  onOpen,
  className = 'schedule-event-join',
}: {
  title: string
  onOpen: () => void
  className?: string
}) {
  return (
    <span
      role="button"
      tabIndex={0}
      aria-label={`Apri la riunione «${title}» nella sezione Riunioni`}
      title="Apri nella sezione Riunioni"
      className={`${className} inline-flex shrink-0 items-center gap-1`}
      onClick={(click) => {
        click.stopPropagation()
        onOpen()
      }}
      onKeyDown={(key) => {
        if (key.key !== 'Enter') return
        key.preventDefault()
        key.stopPropagation()
        onOpen()
      }}
    >
      <FileText size={10} aria-hidden />
      <span className="schedule-event-label">Riunione</span>
    </span>
  )
}
