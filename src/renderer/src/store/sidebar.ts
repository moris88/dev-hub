import { parseSidebarPrefs, type SidebarPrefs } from '@shared/sidebar'
import { atom } from 'jotai'

/**
 * Ordine e sezioni nascoste della sidebar: preferenza di questo computer, come il tema.
 * Si conservano anche gli id dei siti del browser (sezioni dinamiche): la pulizia la fa chi legge
 * con `normalizeSidebar`/`sidebarOrder` e l'elenco completo (`useNavIds`).
 */
const KEY = 'devhub.sidebar'

const read = (): SidebarPrefs => {
  try {
    return parseSidebarPrefs(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return parseSidebarPrefs(null)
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
