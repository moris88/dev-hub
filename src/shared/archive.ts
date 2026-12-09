/** Tipi e filtri della sezione Backup (ZIP con password). Portati da backup-cli. */

/** Elemento selezionabile nella cartella di origine. */
export interface FolderEntry {
  name: string
  isDirectory: boolean
}

export interface CompressRequest {
  sourceDir: string
  items: string[]
  outputPath: string
  /** Id delle categorie di DEV_FILTERS da escludere. */
  excludedFilters: string[]
  /** File, cartelle o glob relativi alla cartella di origine da includere sempre (Opzioni per sviluppatori). */
  customInclude?: string[]
}

export interface CompressResult {
  outputPath: string
  password: string
  sizeBytes: number
  fileCount: number
}

export interface ExtractRequest {
  zipPath: string
  destinationDir: string
  password: string
}

export interface ExtractResult {
  extractedTo: string
  fileCount: number
}

export interface ArchiveProgress {
  processedBytes: number
  totalBytes: number
}

/** Categoria di file da sviluppatore che si può includere o escludere dal backup. */
export interface DevFilter {
  id: string
  label: string
  description: string
  /** Pattern glob ignorati quando la categoria è esclusa. */
  patterns: string[]
  /** Se true la categoria è inclusa di default. */
  defaultIncluded: boolean
}

export const DEV_FILTERS: DevFilter[] = [
  {
    id: 'env',
    label: 'File .env',
    description: '.env, .env.local, .env.production…',
    patterns: ['**/.env', '**/.env.*'],
    defaultIncluded: true,
  },
  {
    id: 'keys',
    label: 'Chiavi e certificati',
    description: '.pem, .key, .p12, .pfx, .crt',
    patterns: ['**/*.pem', '**/*.key', '**/*.p12', '**/*.pfx', '**/*.crt'],
    defaultIncluded: true,
  },
  {
    id: 'ai',
    label: 'File di AI',
    description: 'CLAUDE.md, .claude, AGENTS.md, GEMINI.md, .cursor, .windsurf, copilot-instructions…',
    patterns: [
      '**/CLAUDE.md',
      '**/CLAUDE.local.md',
      '**/.claude/**',
      '**/AGENTS.md',
      '**/GEMINI.md',
      '**/.gemini/**',
      '**/.cursor/**',
      '**/.cursorrules',
      '**/.windsurf/**',
      '**/.windsurfrules',
      '**/.codex/**',
      '**/.aider*',
      '**/.continue/**',
      '**/.github/copilot-instructions.md',
    ],
    defaultIncluded: true,
  },
  {
    id: 'github',
    label: 'GitHub',
    description: '.github: workflow Actions, template issue/PR, dependabot…',
    patterns: ['**/.github/**'],
    defaultIncluded: true,
  },
  {
    id: 'docker',
    label: 'Docker',
    description: 'Dockerfile, docker-compose, .dockerignore',
    patterns: [
      '**/Dockerfile',
      '**/Dockerfile.*',
      '**/docker-compose*.yml',
      '**/docker-compose*.yaml',
      '**/compose*.yml',
      '**/compose*.yaml',
      '**/.dockerignore',
    ],
    defaultIncluded: true,
  },
  {
    id: 'ide',
    label: 'Impostazioni editor',
    description: '.vscode, .idea',
    patterns: ['**/.vscode/**', '**/.idea/**'],
    defaultIncluded: true,
  },
  {
    id: 'git',
    label: 'Repository Git',
    description: 'Cartella .git (storico completo)',
    patterns: ['**/.git/**'],
    defaultIncluded: false,
  },
  {
    id: 'next',
    label: 'Cache Next.js',
    description: 'Cartella .next',
    patterns: ['**/.next/**'],
    defaultIncluded: false,
  },
  {
    id: 'nodeModules',
    label: 'node_modules',
    description: 'Dipendenze installate',
    patterns: ['**/node_modules/**'],
    defaultIncluded: false,
  },
  {
    id: 'build',
    label: 'Output di build',
    description: 'dist, build, out',
    patterns: ['**/dist/**', '**/build/**', '**/out/**'],
    defaultIncluded: false,
  },
  {
    id: 'logs',
    label: 'Log',
    description: 'File *.log',
    patterns: ['**/*.log'],
    defaultIncluded: false,
  },
]

/** Id delle categorie escluse di default. */
export const DEFAULT_EXCLUDED = DEV_FILTERS.filter((f) => !f.defaultIncluded).map((f) => f.id)

/** Restituisce i pattern glob da ignorare per le categorie escluse. */
export function ignorePatternsFor(excludedIds: string[]): string[] {
  return DEV_FILTERS.filter((f) => excludedIds.includes(f.id)).flatMap((f) => f.patterns)
}

/** Voci della cartella da non proporre: vecchi backup (`backup_…`) e i file .zip. */
export function filterRootContent(names: string[]): string[] {
  return names.filter((n) => !n.startsWith('backup_') && !n.toLowerCase().endsWith('.zip'))
}

/** Un nome di voce non può uscire dalla cartella scelta (niente `..`, percorsi assoluti o separatori). */
export const isSafeEntryName = (name: string): boolean =>
  name !== '' && name !== '.' && name !== '..' && !/[\\/]/.test(name)

/** Percorso di un file dentro lo ZIP che resta dentro la cartella di estrazione. */
export function isSafeZipPath(entry: string): boolean {
  const n = entry.replace(/\\/g, '/')
  return (
    n !== '' &&
    !n.startsWith('/') &&
    !/^[a-zA-Z]:/.test(n) &&
    !n.split('/').includes('..') &&
    !n.includes('\0')
  )
}

export const CUSTOM_INCLUDE_MAX = 50

/** Voce personalizzata del backup salvata dall'utente (attiva o no). */
export interface CustomInclude {
  pattern: string
  enabled: boolean
}

/**
 * Pattern personalizzato: percorso o glob relativo alla cartella da comprimere, con `/`.
 * `null` se esce dalla cartella (assoluto, `..`) o è vuoto.
 */
export function normalizeCustomPattern(raw: string): string | null {
  const p = raw
    .trim()
    .replace(/\\/g, '/')
    .replace(/^(\.\/)+/, '')
    .replace(/\/+$/, '')
  if (!p || p.length > 300 || p.startsWith('/') || /^[a-zA-Z]:/.test(p) || p.includes('\0')) return null
  if (p.split('/').some((s) => s === '..' || s === '.')) return null
  return p
}

/** Glob da cercare per un pattern: se è un percorso semplice copre anche il contenuto della cartella. */
export const customGlobs = (pattern: string): string[] =>
  /[*?[\]{}]/.test(pattern) ? [pattern] : [pattern, `${pattern}/**/*`]
