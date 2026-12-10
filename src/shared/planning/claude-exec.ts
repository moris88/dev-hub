/** Esecuzione di un task con Claude Code in background: argomenti, regole e lettura degli eventi (puro). */

export type PlanningExecutor = 'api' | 'claude-code'
export const EXECUTORS: PlanningExecutor[] = ['api', 'claude-code']

/** Solo strumenti sui file: niente Bash, rete, MCP né sotto-agenti. I comandi restano all'app. */
export const CLAUDE_TOOLS = ['Read', 'Edit', 'Write', 'Glob', 'Grep']
/** Tetto di tempo per un task. */
export const CLAUDE_TIMEOUT_MS = 30 * 60_000

export const CLAUDE_SYSTEM = [
  'Sei uno sviluppatore che esegue un solo task di una checklist (TODO.md) in questa cartella, modificando i file con gli strumenti.',
  'Leggi il PLAN.md indicato nel messaggio (se c’è) e CLAUDE.md per il contesto, poi fai soltanto ciò che il task richiede, seguendo lo stile del progetto.',
  'Non puoi eseguire comandi né installare pacchetti: i controlli li lancia l’app dopo il task.',
  'Non toccare PLAN.md, TODO.md, BUGS.md, la cartella .devhub né file di configurazione del gestore di pacchetti. Non scrivere segreti.',
  'Non cambiare le dipendenze nel package.json: elenca i pacchetti in «packages», li installerà l’app solo se l’utente conferma.',
  'Se serve un’azione che non puoi fare (comando, account, configurazione esterna) descrivila in «manual», con i passi per l’utente.',
  'In «bugs» segnala errori o anomalie che noti nel codice o che impediscono il task.',
  'Alla fine riassumi in «summary», in italiano, cosa hai fatto in una o due frasi.',
].join('\n')

/** Il riepilogo finale (output strutturato): stessi campi del risultato via API, senza i file. */
export const CLAUDE_RESULT_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    manual: { type: 'string' },
    packages: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          version: { type: 'string' },
          dev: { type: 'boolean' },
        },
        required: ['name'],
      },
    },
    bugs: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          description: { type: 'string' },
          file: { type: 'string' },
          severity: {
            type: 'string',
            enum: ['bloccante', 'alta', 'media', 'bassa'],
          },
        },
        required: ['description', 'severity'],
      },
    },
  },
  required: ['summary'],
}

/** File che Claude non deve né leggere né scrivere (in aggiunta alle esclusioni della repo). */
const DENY_BOTH = [
  '**/.env',
  '**/.env.*',
  '**/*.pem',
  '**/*.key',
  '**/*.p12',
  '**/*.pfx',
  '**/id_rsa*',
  '**/id_ed25519*',
  '**/.npmrc',
  '**/.yarnrc',
  '**/.yarnrc.yml',
  './.git/**',
  './.devhub/planning/**',
]
/** Leggibili ma non modificabili. */
const DENY_EDIT = [
  './PLAN.md',
  './TODO.md',
  './BUGS.md',
  './ENDING.md',
  './TESTING.md',
  './.devhub/plans/**',
  './planning/**',
  '**/pnpm-workspace.yaml',
  '**/.pnpmfile.cjs',
  '**/pnpmfile.js',
  '**/node_modules/**',
]

/** Un glob delle esclusioni della repo come regola di permesso (relativo alla cartella). */
function asRule(glob: string): string | null {
  const g = glob.trim().replace(/\\/g, '/')
  if (!g || /[()\s]/.test(g)) return null
  if (g.startsWith('./') || g.startsWith('**/')) return g
  return g.includes('/') ? `./${g.replace(/^\/+/, '')}` : `**/${g}`
}

/** Impostazioni passate con `--settings`: generate dall'app, mai lette dalla repo. */
export function claudeSettings(aiExclude: string[]) {
  const both = [...DENY_BOTH, ...aiExclude.map(asRule).filter((r): r is string => !!r)]
  return {
    permissions: {
      defaultMode: 'acceptEdits',
      allow: CLAUDE_TOOLS,
      deny: [...both.flatMap((p) => [`Read(${p})`, `Edit(${p})`]), ...DENY_EDIT.map((p) => `Edit(${p})`)],
    },
    disableAllHooks: true,
  }
}

/** Argomenti di `claude`, sempre costanti a parte le regole e lo schema (niente shell: passano intatti). */
export function claudeArgs(system: string, aiExclude: string[]): string[] {
  return [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--tools',
    CLAUDE_TOOLS.join(','),
    '--permission-mode',
    'acceptEdits',
    '--setting-sources',
    '',
    '--settings',
    JSON.stringify(claudeSettings(aiExclude)),
    '--strict-mcp-config',
    '--no-session-persistence',
    '--system-prompt',
    system,
    '--json-schema',
    JSON.stringify(CLAUDE_RESULT_SCHEMA),
  ]
}

/** Il prompt del task (va su stdin): il task, quelli già fatti e l'eventuale controllo fallito. */
export function claudePrompt(taskText: string, failure?: string, planPath?: string): string {
  return [
    taskText,
    planPath ? `Il piano è in ${planPath} (solo da leggere).` : '',
    failure
      ? `Dopo il task un controllo è fallito. Correggi il codice perché passi:\n${failure.slice(-8000)}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n')
}

export interface ClaudeUsage {
  input_tokens: number
  output_tokens: number
  cache_creation_input_tokens: number
  cache_read_input_tokens: number
}

export type ClaudeEvent =
  | { kind: 'model'; model: string }
  | { kind: 'text'; text: string }
  | { kind: 'tool'; name: string; file: string }
  | {
      kind: 'result'
      ok: boolean
      output: unknown
      error: string
      usage: ClaudeUsage | null
    }

const rec = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** Una riga di `--output-format stream-json`: solo ciò che serve all'app, il resto si ignora. */
export function parseClaudeLine(line: string, cwd = ''): ClaudeEvent[] {
  let o: Record<string, unknown>
  try {
    o = rec(JSON.parse(line))
  } catch {
    return []
  }
  if (o.type === 'system' && o.subtype === 'init' && str(o.model))
    return [{ kind: 'model', model: str(o.model) }]
  if (o.type === 'stream_event') {
    const delta = rec(rec(o.event).delta)
    return delta.type === 'text_delta' && str(delta.text) ? [{ kind: 'text', text: str(delta.text) }] : []
  }
  if (o.type === 'assistant') {
    const content = rec(o.message).content
    return (Array.isArray(content) ? content : [])
      .map(rec)
      .filter((b) => b.type === 'tool_use')
      .map((b) => {
        const input = rec(b.input)
        const file = str(input.file_path) || str(input.path) || str(input.pattern)
        return {
          kind: 'tool' as const,
          name: str(b.name),
          file: relativeTo(file, cwd),
        }
      })
  }
  if (o.type === 'result') {
    const u = rec(o.usage)
    const ok = o.subtype === 'success' && o.is_error !== true
    return [
      {
        kind: 'result',
        ok,
        output: o.structured_output ?? null,
        error: ok
          ? ''
          : str(o.result) || (Array.isArray(o.errors) ? o.errors.map(str).join(' ') : '') || str(o.subtype),
        usage: Object.keys(u).length
          ? {
              input_tokens: num(u.input_tokens),
              output_tokens: num(u.output_tokens),
              cache_creation_input_tokens: num(u.cache_creation_input_tokens),
              cache_read_input_tokens: num(u.cache_read_input_tokens),
            }
          : null,
      },
    ]
  }
  return []
}

function relativeTo(file: string, cwd: string): string {
  const f = file.replace(/\\/g, '/')
  const c = cwd.replace(/\\/g, '/').replace(/\/+$/, '')
  return c && f.toLowerCase().startsWith(`${c.toLowerCase()}/`) ? f.slice(c.length + 1) : f
}

/** Testo dello stato per uno strumento usato da Claude. */
export function toolStatus(name: string, file: string): string {
  const what = file ? ` ${file}` : ''
  if (name === 'Read') return `Leggo${what}…`
  if (name === 'Edit') return `Modifico${what}…`
  if (name === 'Write') return `Scrivo${what}…`
  if (name === 'Glob' || name === 'Grep') return `Cerco${what}…`
  return `${name}${what}…`
}

/** Percorsi di `git status --porcelain=v1 -z` (per le rinomine anche il vecchio). Esclusa `.devhub/`. */
export function statusPaths(stdout: string): string[] {
  const parts = stdout.split('\0')
  const out: string[] = []
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i] as string
    if (entry.length < 4) continue
    out.push(entry.slice(3))
    if (/^[RC]/.test(entry)) out.push(parts[++i] ?? '')
  }
  return [...new Set(out.filter((p) => p && !p.startsWith('.devhub/') && !p.endsWith('/')))]
}
