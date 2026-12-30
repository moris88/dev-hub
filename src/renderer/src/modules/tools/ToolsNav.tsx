import { type ToolPlacement, toolIdOf } from '@shared/sidebar'
import { Check, PanelLeft, Pencil, Wrench } from 'lucide-react'
import { useState } from 'react'
import { ToolPlacementRow } from '../../components/ToolPlacementRow'
import { btnSecondary, navItem } from '../../components/ui'
import type { NavItem } from '../../lib/nav'

interface Props {
  /** Id dello strumento aperto (senza prefisso). */
  active: string
  /** Strumenti dentro Strumenti, nell'ordine da mostrare. */
  tools: NavItem[]
  /** Strumenti spostati nella barra laterale: in «Ordina e sposta» si riportano qui. */
  sidebarTools: NavItem[]
  onSelect: (toolId: string) => void
  onMove: (navId: string, by: -1 | 1) => void
  onPlace: (navId: string, where: ToolPlacement) => void
}

/** Menu verticale di Strumenti. «Ordina e sposta» mostra frecce e spostamenti, come in Impostazioni. */
export function ToolsNav({ active, tools, sidebarTools, onSelect, onMove, onPlace }: Props) {
  const [editing, setEditing] = useState(false)
  return (
    <nav aria-label="Strumenti" className="space-y-1 overflow-x-hidden md:overflow-y-auto">
      <button
        type="button"
        className={`${btnSecondary} mb-2 w-full justify-center`}
        onClick={() => setEditing((v) => !v)}
      >
        {editing ? <Check size={14} /> : <Pencil size={14} />} {editing ? 'Fine' : 'Ordina e sposta'}
      </button>
      {!editing &&
        tools.map((t) => {
          const toolId = toolIdOf(t.id)
          const Icon = t.icon
          return (
            <button
              key={t.id}
              type="button"
              aria-current={active === toolId ? 'page' : undefined}
              onClick={() => onSelect(toolId)}
              className={navItem(active === toolId)}
            >
              <Icon size={15} /> {t.label}
            </button>
          )
        })}
      {editing && (
        <>
          <p className="px-1 pt-1 text-slate-500 text-xs">In Strumenti</p>
          <ul aria-label="Ordine degli strumenti" className="flex flex-col gap-1">
            {tools.map((t, i) => (
              <ToolPlacementRow
                key={t.id}
                label={t.label}
                placeIcon={PanelLeft}
                placeTitle="Sposta nella barra laterale"
                onPlace={() => onPlace(t.id, 'sidebar')}
                order={{ index: i, count: tools.length, onMove: (by) => onMove(t.id, by) }}
              />
            ))}
          </ul>
          <p className="px-1 pt-2 text-slate-500 text-xs">Nella barra laterale</p>
          <ul aria-label="Strumenti nella barra laterale" className="flex flex-col gap-1">
            {sidebarTools.length === 0 && <li className="px-1 text-slate-500 text-xs">Nessuno.</li>}
            {sidebarTools.map((t) => (
              <ToolPlacementRow
                key={t.id}
                label={t.label}
                placeIcon={Wrench}
                placeTitle="Sposta in Strumenti"
                onPlace={() => onPlace(t.id, 'tools')}
              />
            ))}
          </ul>
        </>
      )}
    </nav>
  )
}
