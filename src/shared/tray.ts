/** Voci del menu dell'icona nell'area di notifica (la «notify-bar»): quali mostrare e in che ordine. */
export interface TrayItemDef {
  id: string
  label: string
  group: 'App' | 'Sezioni' | 'Crea' | 'Strumenti'
}

export const TRAY_ITEMS: TrayItemDef[] = [
  { id: 'open-app', label: 'Apri Dev Hub', group: 'App' },
  {
    id: 'quick',
    label: 'Aggiunta rapida (nota, task, documento, codice, API, email, domanda AI)',
    group: 'Crea',
  },
]

/** Voci riconosciute: un id sconosciuto (file vecchio o modificato a mano) viene scartato. */
const KNOWN = new Set(TRAY_ITEMS.map((i) => i.id))

export interface TraySettings {
  /** Id delle voci mostrate, nell'ordine del menu. */
  items: string[]
}

export const DEFAULT_TRAY: TraySettings = {
  items: ['open-app', 'quick'],
}

/** Tiene solo gli id noti, senza doppioni; una lista vuota è valida (resta solo «Esci»), un valore non valido torna al predefinito. */
export function normalizeTray(raw: unknown): TraySettings {
  const list = (raw as { items?: unknown } | null | undefined)?.items
  if (!Array.isArray(list)) return { items: [...DEFAULT_TRAY.items] }
  const seen = new Set<string>()
  const items: string[] = []
  for (const id of list) {
    if (typeof id === 'string' && KNOWN.has(id) && !seen.has(id)) {
      seen.add(id)
      items.push(id)
    }
  }
  return { items }
}
