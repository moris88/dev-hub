/** Installazione di pacchetti npm globali (Strumenti → Node.js). */

/** Nome npm, con `@scope/` facoltativo, seguito eventualmente da `@versione` o `@tag`. */
const SPEC = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*(@[a-z0-9][\w.-]*)?$/i
/** npm tratterebbe questi nomi come file locali. */
const ARCHIVE = /\.(tgz|tar|tar\.gz)$/i

export interface NodeInstallResult {
  /** Codice di uscita di npm; null se non è partito o è stato interrotto. */
  exitCode: number | null
  stopped: boolean
  timedOut: boolean
  durationMs: number
  /** Spiegazione quando l'installazione non è riuscita. */
  error?: string
}

export interface NodeInstallOutput {
  runId: string
  text: string
}

/**
 * Valida ciò che l'utente scrive. Percorsi, URL, opzioni e più pacchetti sono rifiutati: su Windows npm passa
 * dalla shell, quindi sono ammessi solo i caratteri di un nome di pacchetto.
 */
export function parsePackageSpec(input: unknown): string {
  const spec = typeof input === 'string' ? input.trim() : ''
  if (!spec) throw new Error('Scrivi il nome del pacchetto.')
  if (spec.length > 214 || !SPEC.test(spec) || ARCHIVE.test(spec))
    throw new Error('Nome non valido: scrivi un solo pacchetto, es. typescript, pnpm@9 o @angular/cli.')
  return spec
}

export const isPackageSpec = (input: string): boolean => {
  try {
    parsePackageSpec(input)
    return true
  } catch {
    return false
  }
}

/** `--global` è fisso. I log `http` e gli script in primo piano fanno vedere l'avanzamento nel terminale. */
export const globalInstallArgs = (spec: string): string[] => [
  'install',
  '--global',
  '--loglevel=http',
  '--foreground-scripts',
  '--no-fund',
  parsePackageSpec(spec),
]

/** Errori più comuni di npm spiegati in italiano; stringa vuota se non riconosciuti. */
export function explainNpmError(output: string): string {
  if (/E404/.test(output)) return 'Pacchetto o versione non trovati nel registro npm.'
  if (/ETARGET/.test(output)) return 'La versione richiesta non esiste.'
  if (/EACCES|EPERM/.test(output))
    return 'Permessi insufficienti per la cartella globale di npm (su Windows prova ad avviare Dev Hub come amministratore).'
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ECONNRESET/.test(output))
    return 'Il registro npm non è raggiungibile: controlla la connessione o il proxy.'
  if (/EEXIST/.test(output)) return 'Esiste già un comando globale con lo stesso nome.'
  return ''
}
