/** Comandi «/» della ricerca globale (Ctrl+K): definizioni e analisi del testo (puro). */

export type CommandGroup = 'Sezioni' | 'Crea' | 'Strumenti' | 'Git'
export type CommandName =
  | 'apri'
  | 'task'
  | 'nota'
  | 'doc'
  | 'snippet'
  | 'api'
  | 'email'
  | 'timer'
  | 'cattura'
  | 'chiedi'
  | 'web'
  | 'tema'
  | 'fetch'
  | 'pull'
  | 'push'

export interface CommandDef {
  name: CommandName
  group: CommandGroup
  /** Cosa fa, mostrato nei suggerimenti. */
  label: string
  /** Argomento atteso, es. «<titolo>»; vuoto se non ne ha. */
  usage: string
  arg: 'none' | 'optional' | 'required'
}

export const COMMANDS: CommandDef[] = [
  {
    name: 'apri',
    group: 'Sezioni',
    label: 'Apri una sezione o un sito fissato',
    usage: '<sezione>',
    arg: 'required',
  },
  {
    name: 'task',
    group: 'Crea',
    label: 'Nuovo task (con il titolo lo crea subito)',
    usage: '[titolo]',
    arg: 'optional',
  },
  {
    name: 'nota',
    group: 'Crea',
    label: 'Nuova nota adesiva',
    usage: '[testo]',
    arg: 'optional',
  },
  {
    name: 'doc',
    group: 'Crea',
    label: 'Nuovo documento',
    usage: '[titolo]',
    arg: 'optional',
  },
  {
    name: 'snippet',
    group: 'Crea',
    label: 'Nuovo snippet di codice',
    usage: '[codice]',
    arg: 'optional',
  },
  {
    name: 'api',
    group: 'Crea',
    label: 'Nuova richiesta API',
    usage: '[url]',
    arg: 'optional',
  },
  {
    name: 'email',
    group: 'Crea',
    label: 'Nuova bozza email',
    usage: '[contesto]',
    arg: 'optional',
  },
  {
    name: 'timer',
    group: 'Strumenti',
    label: 'Avvia un countdown',
    usage: '<minuti>',
    arg: 'required',
  },
  {
    name: 'cattura',
    group: 'Strumenti',
    label: 'Cattura lo schermo (porzione, o «tutto»)',
    usage: '[tutto]',
    arg: 'optional',
  },
  {
    name: 'chiedi',
    group: 'Strumenti',
    label: 'Domanda all’Assistente AI',
    usage: '<domanda>',
    arg: 'required',
  },
  {
    name: 'web',
    group: 'Strumenti',
    label: 'Apri un sito nel browser',
    usage: '<indirizzo>',
    arg: 'required',
  },
  {
    name: 'tema',
    group: 'Strumenti',
    label: 'Cambia tema',
    usage: 'chiaro|scuro|sistema',
    arg: 'required',
  },
  {
    name: 'fetch',
    group: 'Git',
    label: 'Git: fetch della repo aperta',
    usage: '',
    arg: 'none',
  },
  {
    name: 'pull',
    group: 'Git',
    label: 'Git: pull della repo aperta',
    usage: '',
    arg: 'none',
  },
  {
    name: 'push',
    group: 'Git',
    label: 'Git: push della repo aperta',
    usage: '',
    arg: 'none',
  },
]

export interface ParsedCommand {
  /** Nome scritto (minuscolo), anche incompleto. */
  name: string
  args: string
  /** Vero se dopo il nome c'è uno spazio: il nome è concluso. */
  complete: boolean
}

/** Analizza un testo che inizia con «/»; null altrimenti. */
export function parseCommandInput(input: string): ParsedCommand | null {
  const text = input.trimStart()
  if (!text.startsWith('/')) return null
  const body = text.slice(1)
  const space = body.search(/\s/)
  if (space < 0) return { name: body.toLowerCase(), args: '', complete: false }
  return {
    name: body.slice(0, space).toLowerCase(),
    args: body.slice(space).trim(),
    complete: true,
  }
}

/** Comando con questo nome esatto. */
export const findCommand = (name: string): CommandDef | undefined => COMMANDS.find((c) => c.name === name)

/** Comandi da proporre: col nome concluso solo quello esatto, altrimenti quelli che iniziano così. */
export function suggestCommands(parsed: ParsedCommand): CommandDef[] {
  if (parsed.complete) {
    const exact = findCommand(parsed.name)
    return exact ? [exact] : []
  }
  return COMMANDS.filter((c) => c.name.startsWith(parsed.name))
}

/** Minuti validi per /timer (interi da 1 a `max`); null altrimenti. */
export function parseTimerMinutes(arg: string, max: number): number | null {
  if (!/^\d+$/.test(arg.trim())) return null
  const n = Number(arg)
  return n >= 1 && n <= max ? n : null
}

export const THEME_ARGS = {
  chiaro: 'light',
  scuro: 'dark',
  sistema: 'system',
} as const

export function parseThemeArg(arg: string): 'light' | 'dark' | 'system' | null {
  const key = arg.trim().toLowerCase()
  return key in THEME_ARGS ? THEME_ARGS[key as keyof typeof THEME_ARGS] : null
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Voci (sezioni, opzioni) il cui nome contiene il testo scritto, ignorando maiuscole e accenti. */
export function filterByLabel<T extends { label: string }>(items: T[], query: string): T[] {
  const q = norm(query.trim())
  return q ? items.filter((i) => norm(i.label).includes(q)) : items
}
