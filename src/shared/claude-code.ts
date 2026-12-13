/** Sezione Claude: Claude Code nel terminale integrato, nella cartella scelta dall'utente. */
export interface ClaudeCodeState {
  /** Il comando `claude` risponde. */
  installed: boolean
  version: string
  /** Cartella utente: da qui si apre Claude Code per accedere o uscire. */
  home?: string
}

export const NO_FOLDER_MESSAGE = 'Scegli la cartella di lavoro nella barra laterale per avviare Claude Code.'
