/**
 * Composizione del messaggio di commit dal popup dei modelli: ambiti proposti dai file in stage
 * e messaggio nel formato `tipo(ambito): titolo`. Codice puro e testato: nessuna chiamata all'AI.
 */

export interface ComposeInput {
  type: string
  scope: string
  subject: string
  body: string
  /** Modifica incompatibile: aggiunge `!` dopo il tipo (es. `feat(api)!: …`). */
  breaking?: boolean
}

/** Ambiti tipici per tipo di modello. */
const TYPE_SCOPES: Record<string, string[]> = {
  docs: ['docs', 'readme'],
  test: ['test'],
  chore: ['deps', 'config', 'release'],
  ci: ['ci'],
  build: ['build'],
  perf: ['perf'],
}

/** Ambiti generali, sempre disponibili nella lista. */
export const COMMON_SCOPES = [
  'ui',
  'api',
  'core',
  'config',
  'deps',
  'build',
  'ci',
  'docs',
  'test',
  'auth',
  'db',
  'security',
  'perf',
  'i18n',
  'a11y',
  'git',
  'settings',
]

/** Cartelle troppo generiche per dire qualcosa dell'ambito. */
const GENERIC_DIRS = new Set([
  'src',
  'main',
  'renderer',
  'shared',
  'test',
  'tests',
  'services',
  'modules',
  'components',
  'lib',
  'store',
  'siteweb',
  'public',
  'styles',
  'app',
  'node_modules',
  'build',
  'out',
  'dist',
])

export const MAX_SCOPE_SUGGESTIONS = 16

/** Ambiti proposti: quelli del tipo, le cartelle più toccate dai file in stage, poi quelli generali. */
export function scopeSuggestions(type: string, paths: string[]): string[] {
  const counts = new Map<string, number>()
  for (const path of paths) {
    for (const dir of path.replace(/\\/g, '/').split('/').slice(0, -1)) {
      const name = dir.toLowerCase()
      if (!name || name.startsWith('.') || GENERIC_DIRS.has(name)) continue
      counts.set(name, (counts.get(name) ?? 0) + 1)
    }
  }
  const byUse = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name]) => name)
  return [...new Set([...(TYPE_SCOPES[type] ?? []), ...byUse, ...COMMON_SCOPES])].slice(
    0,
    MAX_SCOPE_SUGGESTIONS,
  )
}

/** Messaggio nel formato `tipo(ambito): titolo` con la descrizione dopo una riga vuota. */
export function composeTemplateMessage(input: ComposeInput): string {
  const type = input.type.trim()
  const scope = input.scope.trim()
  const head = `${type}${scope ? `(${scope})` : ''}${input.breaking ? '!' : ''}: ${input.subject.trim()}`
  const body = input.body.trim()
  return body ? `${head}\n\n${body}` : head
}
