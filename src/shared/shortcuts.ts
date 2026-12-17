/**
 * Scorciatoie da tastiera modificabili (puro: lo usano renderer e main).
 * Formato: accelerator di Electron, es. «CommandOrControl+Alt+N», in forma canonica:
 * CommandOrControl, Alt, Shift, poi il tasto.
 */

/** Scorciatoie dell'app (Impostazioni → Scorciatoie). La cattura rapida sta in `reminders`. */
export interface ShortcutSettings {
  /** Apre la ricerca globale, dentro l'app. */
  search: string
  /** Salva il documento o il file aperto (Codice, SQL, IDE, Documenti). */
  save: string
  /** Esegue il codice o la query, invia la richiesta all'AI (Codice, SQL, Assistente, Stime, IDE). */
  run: string
  /** Cerca e sostituisci nel file aperto (IDE). */
  find: string
  /** Cerca nei file del progetto (IDE). */
  findInFolder: string
  /** Apre i suggerimenti di completamento (IDE, Codice). */
  suggest: string
  /** Grassetto e corsivo nell'editor delle note. */
  bold: string
  italic: string
}

export const DEFAULT_SHORTCUTS: ShortcutSettings = {
  search: 'CommandOrControl+K',
  save: 'CommandOrControl+S',
  run: 'CommandOrControl+Enter',
  find: 'CommandOrControl+F',
  findInFolder: 'CommandOrControl+Shift+F',
  suggest: 'CommandOrControl+Space',
  bold: 'CommandOrControl+B',
  italic: 'CommandOrControl+I',
}

/** Comandi modificabili, nell'ordine in cui compaiono in Impostazioni → Scorciatoie. */
export const SHORTCUT_ACTIONS: {
  id: keyof ShortcutSettings
  label: string
  text: string
  group: 'app' | 'editor'
}[] = [
  {
    id: 'search',
    label: 'Cerca',
    text: 'Apre la ricerca globale: trova task, note, documenti e cerca nel codice.',
    group: 'app',
  },
  { id: 'save', label: 'Salva', text: "Salva il file o il documento aperto nell'editor.", group: 'editor' },
  {
    id: 'run',
    label: 'Esegui / invia',
    text: "Esegue codice o query SQL, invia la richiesta all'AI nei campi di testo dedicati.",
    group: 'editor',
  },
  {
    id: 'find',
    label: 'Cerca nel file',
    text: "Apre la barra di ricerca e sostituzione nel file dell'IDE.",
    group: 'editor',
  },
  {
    id: 'findInFolder',
    label: 'Cerca nel progetto',
    text: "Apre la ricerca su tutti i file del progetto nell'IDE.",
    group: 'editor',
  },
  {
    id: 'suggest',
    label: 'Suggerimenti',
    text: 'Apre i suggerimenti di completamento a mano (JavaScript e TypeScript).',
    group: 'editor',
  },
  {
    id: 'bold',
    label: 'Grassetto',
    text: 'Racchiude il testo selezionato tra asterischi nelle note.',
    group: 'editor',
  },
  {
    id: 'italic',
    label: 'Corsivo',
    text: 'Racchiude il testo selezionato tra underscore nelle note.',
    group: 'editor',
  },
]

export const DEFAULT_QUICK_SHORTCUT = 'CommandOrControl+Alt+N'

export interface ParsedShortcut {
  ctrl: boolean
  alt: boolean
  shift: boolean
  key: string
}

export type ShortcutCheck = { ok: true; value: string } | { ok: false; reason: string }

const KEY_NAMES = [
  'Space',
  'Enter',
  'Tab',
  'Backspace',
  'Delete',
  'Insert',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Up',
  'Down',
  'Left',
  'Right',
]

/** Combinazioni che l'app o Windows usano già per modificare il testo o chiudere finestre. */
const RESERVED = new Set([
  'CommandOrControl+C',
  'CommandOrControl+V',
  'CommandOrControl+X',
  'CommandOrControl+Z',
  'CommandOrControl+Y',
  'CommandOrControl+A',
  'CommandOrControl+W',
  'CommandOrControl+Q',
  'Alt+F4',
  'Alt+Tab',
  'Alt+Space',
])

const CTRL_TOKENS = new Set(['commandorcontrol', 'cmdorctrl', 'control', 'ctrl'])

/** Nome canonico di un tasto (lettera, cifra, F1–F24 o tasto speciale), oppure null. */
export function canonicalKey(token: string): string | null {
  const up = token.trim().toUpperCase()
  if (/^[A-Z0-9]$/.test(up)) return up
  if (/^F(?:[1-9]|1\d|2[0-4])$/.test(up)) return up
  return KEY_NAMES.find((name) => name.toUpperCase() === up) ?? null
}

/** Legge un accelerator; null se è malformato. Richiede Ctrl o Alt (Win e Cmd non sono ammessi). */
export function parseShortcut(raw: string): ParsedShortcut | null {
  const tokens = raw
    .split('+')
    .map((t) => t.trim())
    .filter(Boolean)
  if (tokens.length < 2) return null
  const key = canonicalKey(tokens[tokens.length - 1] ?? '')
  if (!key) return null
  const mods = tokens.slice(0, -1).map((t) => t.toLowerCase())
  const known = (m: string) => CTRL_TOKENS.has(m) || m === 'alt' || m === 'shift'
  if (!mods.every(known)) return null
  const ctrl = mods.some((m) => CTRL_TOKENS.has(m))
  const alt = mods.includes('alt')
  if (!ctrl && !alt) return null
  return { ctrl, alt, shift: mods.includes('shift'), key }
}

function formatParsed(p: ParsedShortcut): string {
  return [p.ctrl && 'CommandOrControl', p.alt && 'Alt', p.shift && 'Shift', p.key].filter(Boolean).join('+')
}

/** Controlla un accelerator e restituisce la forma canonica, oppure il motivo del rifiuto (in italiano). */
export function checkShortcut(raw: string): ShortcutCheck {
  const parsed = parseShortcut(raw)
  if (!parsed) {
    const key = raw.split('+').pop()?.trim() ?? ''
    if (key && !canonicalKey(key)) return { ok: false, reason: 'Tasto non riconosciuto.' }
    return {
      ok: false,
      reason: 'Serve Ctrl o Alt insieme a un tasto (es. Ctrl+K).',
    }
  }
  const value = formatParsed(parsed)
  if (RESERVED.has(value))
    return {
      ok: false,
      reason: 'Combinazione riservata: la usano già l’app o Windows.',
    }
  return { ok: true, value }
}

/** Forma leggibile per i menu e i suggerimenti: «Ctrl+Alt+N». */
export function shortcutLabel(accel: string): string {
  return accel.replace(/^CommandOrControl\+/, 'Ctrl+')
}

/** Valore salvato accettabile, o null se non lo è (usato per i dati letti da file). */
export function normalizeShortcut(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const checked = checkShortcut(raw)
  return checked.ok ? checked.value : null
}

export interface KeyLike {
  key: string
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  metaKey: boolean
}

/** Il tasto di un evento in forma canonica, oppure null (es. solo un modificatore o Esc). */
function eventKey(key: string): string | null {
  return canonicalKey(key === ' ' ? 'Space' : key.replace(/^Arrow/, ''))
}

/** L'evento corrisponde all'accelerator? Win/Cmd non contano: il codice è per Windows e Linux. */
export function matchesShortcut(e: KeyLike, accel: string): boolean {
  const p = parseShortcut(accel)
  if (!p || e.metaKey) return false
  return e.ctrlKey === p.ctrl && e.altKey === p.alt && e.shiftKey === p.shift && eventKey(e.key) === p.key
}

/** Accelerator premuto durante la registrazione; null se è solo un modificatore (il dialogo aspetta). */
export function shortcutFromEvent(e: KeyLike): string | null {
  const key = eventKey(e.key)
  if (!key) return null
  return formatParsed({
    ctrl: e.ctrlKey,
    alt: e.altKey,
    shift: e.shiftKey,
    key,
  })
}
