/** Strumenti → Terminale: tipi e controlli sull'input che arriva dal renderer. */
/** `claude` = Claude Code: non è tra le shell elencate e richiede sempre una cartella. */
export type TerminalShellId = 'powershell' | 'pwsh' | 'cmd' | 'shell' | 'claude'

export interface TerminalShell {
  id: TerminalShellId
  label: string
}

export interface TerminalStartInput {
  /** Identificativo scelto dal renderer: serve a filtrare l'output. */
  id: string
  shell: TerminalShellId
  /** Cartella di partenza; vuota = cartella utente. */
  cwd: string
  cols: number
  rows: number
}

export interface TerminalData {
  id: string
  data: string
}

export interface TerminalExit {
  id: string
  code: number
}

export const MAX_TERMINALS = 10
export const MAX_TERMINAL_INPUT = 1024 * 1024
const SHELL_IDS: readonly TerminalShellId[] = ['powershell', 'pwsh', 'cmd', 'shell', 'claude']

export const isTerminalId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9-]{8,64}$/i.test(value)

const clamp = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.floor(value)))
    : fallback

export const terminalSize = (cols: unknown, rows: unknown): { cols: number; rows: number } => ({
  cols: clamp(cols, 2, 500, 80),
  rows: clamp(rows, 1, 300, 24),
})

export function parseTerminalStart(input: unknown): TerminalStartInput {
  const o = (input ?? {}) as Record<string, unknown>
  if (!isTerminalId(o.id)) throw new Error('Richiesta del terminale non valida.')
  const shell = SHELL_IDS.find((s) => s === o.shell)
  if (!shell) throw new Error('Shell non riconosciuta.')
  return {
    id: o.id,
    shell,
    cwd: typeof o.cwd === 'string' ? o.cwd.trim() : '',
    ...terminalSize(o.cols, o.rows),
  }
}
