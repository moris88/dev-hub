/**
 * Sottosezioni di Impostazioni (puro): il menu del tasto «Impostazioni» della barra le elenca e
 * apre quella scelta. Le icone stanno nel renderer, che ha una voce per ogni sottosezione.
 */
export const SETTINGS_CATEGORIES = [
  { id: 'appearance', label: 'Aspetto' },
  { id: 'general', label: 'Generale' },
  { id: 'sidebar', label: 'Sidebar' },
  { id: 'bar', label: 'Barra' },
  { id: 'browser', label: 'Browser' },
  { id: 'notifications', label: 'Notifiche' },
  { id: 'shortcuts', label: 'Scorciatoie' },
  { id: 'calendar', label: 'Calendario' },
  { id: 'ai', label: 'Intelligenza artificiale' },
  { id: 'email', label: 'Email' },
  { id: 'transcribe', label: 'Trascrizione' },
  { id: 'git', label: 'Git' },
  { id: 'data', label: 'Dati e backup' },
  { id: 'attachments', label: 'Allegati' },
  { id: 'trash', label: 'Cestino' },
] as const

export type SettingsCategory = (typeof SETTINGS_CATEGORIES)[number]['id']

export const isSettingsCategory = (value: unknown): value is SettingsCategory =>
  SETTINGS_CATEGORIES.some((c) => c.id === value)
