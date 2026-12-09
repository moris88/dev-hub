import { type ReactNode, useState } from 'react'
import { DRAG_TYPE } from './PriorityCard'

/** Colonna della kanban delle priorità: riceve le card trascinate. */
export function PriorityColumn({
  title,
  tone,
  info,
  warning,
  disabled,
  onDropItem,
  children,
}: {
  title: string
  /** Classe del bordo superiore (colore della priorità). */
  tone: string
  info?: string
  warning?: string
  disabled: boolean
  /** Riceve il contenuto trascinato, es. «app:<id>», «task:<id>», «week:<id>». */
  onDropItem: (payload: string) => void
  children: ReactNode
}) {
  const [over, setOver] = useState(false)
  return (
    <section
      aria-label={title}
      className={`flex min-h-64 flex-col gap-2 border border-slate-800 border-t-2 bg-panel p-3 ${tone} ${over ? 'bg-slate-800/60' : ''}`}
      onDragOver={(event) => {
        if (disabled || !event.dataTransfer.types.includes(DRAG_TYPE)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        setOver(true)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        setOver(false)
        const payload = event.dataTransfer.getData(DRAG_TYPE)
        if (payload) onDropItem(payload)
      }}
    >
      <header>
        <h4 className="font-semibold text-sm">{title}</h4>
        {info && <p className="text-slate-500 text-xs">{info}</p>}
        {warning && <p className="mt-1 text-amber-300 text-xs">{warning}</p>}
      </header>
      {children}
    </section>
  )
}
