/** Voci del menu dell'icona nell'area di notifica (la «notify-bar»): quali mostrare e in che ordine. */
export interface TrayItemDef {
  id: string
  label: string
  group: 'App' | 'Sezioni' | 'Crea' | 'Strumenti'
}

/** Sezioni apribili dal menu: id della voce → sezione dell'app. */
export const TRAY_SECTIONS = [
  { id: 'open-board', view: 'board', label: 'Apri bacheca' },
  { id: 'open-attachments', view: 'attachments', label: 'Apri allegati' },
  { id: 'open-api', view: 'api', label: 'Apri API' },
  { id: 'open-git', view: 'git', label: 'Apri Git' },
  { id: 'open-docs', view: 'docs', label: 'Apri documenti' },
  { id: 'open-notes', view: 'notes', label: 'Apri note adesive' },
  { id: 'open-code', view: 'code', label: 'Apri codice' },
  { id: 'open-email', view: 'email', label: 'Apri email' },
  { id: 'open-chat', view: 'chat', label: 'Apri Assistente AI' },
  { id: 'open-planner', view: 'planner', label: 'Apri calendario' },
  { id: 'open-work', view: 'work', label: 'Apri progetti e task' },
  { id: 'open-settings', view: 'settings', label: 'Apri impostazioni' },
] as const

/** Timer rapidi: un clic e il countdown parte (minuti). */
export const TRAY_TIMER_MINUTES = [5, 10, 15, 25, 30, 45, 60] as const
export const trayTimerId = (min: number) => `timer-${min}`

/** Comandi del lettore musicale nel menu dell'icona (la riproduzione sta nel renderer). */
export const TRAY_MUSIC = [
  { id: 'music-previous', command: 'previous', label: 'Musica: brano precedente' },
  { id: 'music-toggle', command: 'toggle', label: 'Musica: riproduci o pausa' },
  { id: 'music-next', command: 'next', label: 'Musica: brano successivo' },
] as const

export const TRAY_ITEMS: TrayItemDef[] = [
  { id: 'open-app', label: 'Apri Dev Hub', group: 'App' },
  ...TRAY_SECTIONS.map((s): TrayItemDef => ({ id: s.id, label: s.label, group: 'Sezioni' })),
  ...TRAY_TIMER_MINUTES.map(
    (m): TrayItemDef => ({ id: trayTimerId(m), label: `Avvia un timer di ${m} minuti`, group: 'Strumenti' }),
  ),
  { id: 'new-note', label: 'Nuova nota adesiva', group: 'Crea' },
  { id: 'new-doc', label: 'Nuovo documento', group: 'Crea' },
  { id: 'new-code', label: 'Nuovo snippet di codice', group: 'Crea' },
  { id: 'new-api', label: 'Nuova richiesta API', group: 'Crea' },
  { id: 'new-email', label: 'Nuova bozza email', group: 'Crea' },
  ...TRAY_MUSIC.map((m): TrayItemDef => ({ id: m.id, label: m.label, group: 'Strumenti' })),
  { id: 'capture-region', label: 'Cattura una porzione dello schermo', group: 'Strumenti' },
  { id: 'capture-all', label: 'Cattura tutti gli schermi', group: 'Strumenti' },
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
