import { useRunningTerminals } from '../lib/terminal-session'

/** Terminali aperti nella sezione Terminale: una scheda ciascuno, finché il processo è vivo. */
export function useTerminalTabCount(): number {
  return useRunningTerminals().filter((t) => t.place.view === 'terminal').length
}
