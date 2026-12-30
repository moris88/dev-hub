import {
  isToolNavId,
  moveSection,
  normalizeSidebar,
  SIDEBAR_FIXED_BOTTOM,
  SIDEBAR_FIXED_TOP,
  setToolPlacement,
  toggleHidden,
} from '@shared/sidebar'
import { useAtom } from 'jotai'
import { ArrowDown, ArrowUp, Eye, EyeOff, Lock, Wrench } from 'lucide-react'
import { SidebarRename } from '../../components/SidebarRename'
import { btnSecondary, iconBtn, SectionTitle } from '../../components/ui'
import { useNavItems } from '../../lib/nav'
import { sidebarPrefsAtom } from '../../store/sidebar'
import { SidebarToolsList } from './SidebarToolsList'

/** Impostazioni → Generale → Sidebar: ordine delle sezioni, nomi e quali nascondere. */
export function SidebarSettings() {
  const [saved, setPrefs] = useAtom(sidebarPrefsAtom)
  const nav = useNavItems()
  const prefs = normalizeSidebar(saved, nav.ids)
  const label = (id: string) => nav.byId[id]?.label ?? id
  const rename = (id: string) => (
    <SidebarRename id={id} label={label(id)} defaultLabel={nav.byId[id]?.defaultLabel ?? id} />
  )
  const fixed = (ids: string[]) =>
    ids.map((id) => (
      <li key={id} className="flex items-center gap-2 border border-slate-800 p-2 text-slate-500 text-sm">
        <span className="min-w-0 flex-1 truncate">{label(id)}</span>
        <Lock size={14} aria-label="Fissa" />
      </li>
    ))

  return (
    <section className="space-y-3" aria-label="Sezioni della sidebar">
      <SectionTitle>Sezioni della sidebar</SectionTitle>
      <p className="text-slate-400 text-sm">
        Scegli l'ordine delle sezioni e nascondi quelle che non usi. Dashboard e Bacheca restano in cima,
        Strumenti e Impostazioni in fondo. I siti fissati del browser compaiono qui come le altre sezioni.
        Vale per questo computer.
      </p>
      <ul aria-label="Ordine delle sezioni" className="flex flex-col gap-1">
        {fixed(SIDEBAR_FIXED_TOP)}
        {prefs.order.map((id, i) => {
          const hidden = prefs.hidden.includes(id)
          return (
            <li key={id} className="flex items-center gap-2 border border-slate-800 p-2 text-sm">
              <span className={`min-w-0 flex-1 truncate ${hidden ? 'text-slate-500 line-through' : ''}`}>
                {label(id)}
              </span>
              {rename(id)}
              <button
                type="button"
                className={iconBtn}
                aria-label={`Sposta su ${label(id)}`}
                disabled={i === 0}
                onClick={() => setPrefs(moveSection(prefs, id, -1))}
              >
                <ArrowUp size={14} />
              </button>
              <button
                type="button"
                className={iconBtn}
                aria-label={`Sposta giù ${label(id)}`}
                disabled={i === prefs.order.length - 1}
                onClick={() => setPrefs(moveSection(prefs, id, 1))}
              >
                <ArrowDown size={14} />
              </button>
              <button
                type="button"
                className={iconBtn}
                aria-pressed={hidden}
                aria-label={`${hidden ? 'Mostra' : 'Nascondi'} ${label(id)}`}
                title={hidden ? 'Mostra nella sidebar' : 'Nascondi dalla sidebar'}
                onClick={() => setPrefs(toggleHidden(prefs, id))}
              >
                {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
              {isToolNavId(id) && (
                <button
                  type="button"
                  className={iconBtn}
                  aria-label={`Sposta in Strumenti: ${label(id)}`}
                  title="Sposta in Strumenti"
                  onClick={() => setPrefs(setToolPlacement(prefs, id, 'tools'))}
                >
                  <Wrench size={14} />
                </button>
              )}
            </li>
          )
        })}
        {fixed(SIDEBAR_FIXED_BOTTOM)}
      </ul>
      <SidebarToolsList prefs={prefs} byId={nav.byId} allIds={nav.ids} setPrefs={setPrefs} />
      <button
        type="button"
        className={btnSecondary}
        onClick={() => setPrefs(normalizeSidebar(null, nav.ids))}
      >
        Ripristina l'ordine predefinito
      </button>
    </section>
  )
}
