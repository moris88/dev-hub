import { moveTool, type SidebarPrefs, setToolPlacement, toolsInTools } from '@shared/sidebar'
import { PanelLeft } from 'lucide-react'
import { ToolPlacementRow } from '../../components/ToolPlacementRow'
import { SectionTitle } from '../../components/ui'
import type { NavItem } from '../../lib/nav'

interface Props {
  /** Preferenze già normalizzate. */
  prefs: SidebarPrefs
  /** Tutte le voci della sidebar, per nome e icona degli strumenti. */
  byId: Record<string, NavItem | undefined>
  /** Elenco completo degli id (sezioni, strumenti e siti), come per `normalizeSidebar`. */
  allIds: string[]
  setPrefs: (next: SidebarPrefs) => void
}

/** Impostazioni → Sidebar: gli strumenti che stanno in Strumenti, con ordine e spostamento in sidebar. */
export function SidebarToolsList({ prefs, byId, allIds, setPrefs }: Props) {
  const ids = toolsInTools(prefs, allIds)
  const label = (id: string) => byId[id]?.label ?? id
  return (
    <section className="space-y-3" aria-label="Strumenti">
      <SectionTitle>Strumenti</SectionTitle>
      <p className="text-slate-400 text-sm">
        Gli strumenti stanno nel menu di Strumenti. Puoi ordinarli qui o spostarne uno nella barra laterale (e
        viceversa, dal pulsante in Strumenti → Ordina e sposta).
      </p>
      <ul aria-label="Ordine degli strumenti" className="flex flex-col gap-1">
        {ids.map((id, i) => (
          <ToolPlacementRow
            key={id}
            label={label(id)}
            placeIcon={PanelLeft}
            placeTitle="Sposta nella barra laterale"
            onPlace={() => setPrefs(setToolPlacement(prefs, id, 'sidebar'))}
            order={{
              index: i,
              count: ids.length,
              onMove: (by) => setPrefs(moveTool(prefs, id, by, allIds)),
            }}
          />
        ))}
        {ids.length === 0 && (
          <li className="text-slate-500 text-sm">Tutti gli strumenti sono nella barra laterale.</li>
        )}
      </ul>
    </section>
  )
}
