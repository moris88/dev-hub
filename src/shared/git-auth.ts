/**
 * Credenziale GitHub per le operazioni di rete di git (fetch, pull, push, clone, ls-remote).
 *
 * Se in Impostazioni → Git c'è un token, git lo riceve da un credential helper dichiarato con `-c` solo per
 * `https://github.com`: il token passa nella variabile d'ambiente del solo processo git, mai negli argomenti
 * (visibili a tutti con `ps`), e non viene scritto in nessun file di configurazione. Il valore vuoto azzera
 * gli helper già configurati per github.com, così un helper `store` non salva il token in chiaro.
 */

export const GITHUB_TOKEN_ENV = 'DEVHUB_GITHUB_TOKEN'

const NETWORK_COMMANDS = new Set(['fetch', 'pull', 'push', 'clone', 'ls-remote'])

/** Il sottocomando di git, saltando le opzioni globali `-c chiave=valore` e `--opzione`. */
export function gitSubcommand(args: readonly string[]): string | null {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] as string
    if (arg === '-c' || arg === '-C') {
      i++
      continue
    }
    if (arg.startsWith('-')) continue
    return arg
  }
  return null
}

/** Vero per i comandi che parlano con un remoto (gli unici a cui serve la credenziale). */
export const isNetworkGitCommand = (args: readonly string[]): boolean =>
  NETWORK_COMMANDS.has(gitSubcommand(args) ?? '')

// git lancia l'helper con `sh` (anche Git per Windows) aggiungendo l'operazione: risponde solo a `get`
const HELPER = `!f() { test "$1" = get && printf 'username=x-access-token\\npassword=%s\\n' "$${GITHUB_TOKEN_ENV}"; }; f`

/** Opzioni `-c` da mettere prima del sottocomando: valgono solo per gli indirizzi https://github.com. */
export function githubCredentialArgs(): string[] {
  return [
    '-c',
    'credential.https://github.com.helper=',
    '-c',
    `credential.https://github.com.helper=${HELPER}`,
  ]
}
