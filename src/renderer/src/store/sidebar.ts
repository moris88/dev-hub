import { normalizeSidebar, type SidebarPrefs } from '@shared/sidebar'
import { atom } from 'jotai'
import { NAV_IDS } from '../lib/nav'

/** Ordine e sezioni nascoste della sidebar: preferenza di questo computer, come il tema. */
const KEY = 'devhub.sidebar'

const read = (): SidebarPrefs => {
  try {
    return normalizeSidebar(JSON.parse(localStorage.getItem(KEY) ?? 'null'), NAV_IDS)
  } catch {
    return normalizeSidebar(null, NAV_IDS)
  }
}

const base = atom<SidebarPrefs>(read())

/** Scrivendo l'atomo la preferenza si salva anche in localStorage. */
export const sidebarPrefsAtom = atom(
  (get) => get(base),
  (_get, set, next: SidebarPrefs) => {
    set(base, next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // senza localStorage vale solo per questa sessione
    }
  },
)
