import { type IdeTabsState, normalizeIdeTabs } from '@shared/ide-tabs'

/** Schede, cartella e cursori dell'IDE: restano anche dopo il riavvio dell'app (solo su questo computer). */
const KEY = 'devhub.ide.tabs'

export function readIdeTabs(): IdeTabsState | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? normalizeIdeTabs(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

export function writeIdeTabs(state: IdeTabsState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // senza localStorage le schede valgono solo per questa sessione
  }
}
