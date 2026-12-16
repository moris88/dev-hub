import { type ChildProcess, type SpawnOptions, spawn } from 'node:child_process'

/**
 * Riga di comando per cmd.exe: ogni argomento tra virgolette, così i caratteri speciali
 * (^ per gli intervalli di versione, & e | nei nomi) restano letterali.
 * Rifiuta solo ciò che tra virgolette non si può rendere in sicurezza: virgolette, % e a capo.
 */
export function commandLine(command: string, args: string[]): string {
  // Il nome del programma resta senza virgolette: cmd non lo cerca nel PATH se è tra virgolette («Impossibile trovare il percorso specificato»).
  if (!/^[a-z]+$/.test(command)) throw new Error(`Programma non consentito: ${command}`)
  for (const value of args) {
    if (/["%\r\n]/.test(value)) throw new Error(`Argomento non consentito: ${value}`)
  }
  return [command, ...args.map((value) => `"${value}"`)].join(' ')
}

/**
 * Avvia un gestore di pacchetti (pnpm, npm). Su Windows sono script .cmd: si passano a cmd.exe
 * senza `shell: true`, che Node segnala come rischio (DEP0190) quando si passano argomenti.
 */
export function windowsShellArgs(command: string, args: string[]): string[] {
  // Con /s cmd toglie solo la prima e l'ultima virgoletta: la riga va racchiusa in una coppia in più,
  // altrimenti `"npm" "audit"` viene letto come un unico nome di programma.
  return ['/d', '/s', '/c', `"${commandLine(command, args)}"`]
}

export function spawnPackageManager(command: string, args: string[], options: SpawnOptions): ChildProcess {
  if (process.platform !== 'win32') return spawn(command, args, options)
  return spawn(process.env.ComSpec || 'cmd.exe', windowsShellArgs(command, args), {
    ...options,
    windowsVerbatimArguments: true,
  })
}
