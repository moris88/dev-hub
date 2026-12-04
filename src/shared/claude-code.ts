/** Sezione Claude: apre Claude Code in un terminale di sistema, nella cartella scelta dall'utente. */
export interface ClaudeCodeState {
  /** Il comando `claude` risponde. */
  installed: boolean
  version: string
}

export const NO_FOLDER_MESSAGE = 'Imposta prima la cartella in cui avviare Claude Code.'
