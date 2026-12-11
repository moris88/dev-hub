// Server MCP del progetto (.mcp.json): da JSON a modulo e ritorno, server pronti, controllo e proposta con AI.

export type McpTransport = 'stdio' | 'http' | 'sse'

export interface McpKeyValue {
  key: string
  value: string
}

export interface McpServer {
  name: string
  type: McpTransport
  command: string
  args: string[]
  env: McpKeyValue[]
  url: string
  headers: McpKeyValue[]
}

export const MCP_TRANSPORTS: {
  id: McpTransport
  label: string
  help: string
}[] = [
  {
    id: 'stdio',
    label: 'Locale (stdio)',
    help: 'Un programma lanciato sul tuo computer, es. npx -y pacchetto.',
  },
  {
    id: 'http',
    label: 'Remoto (HTTP)',
    help: 'Un servizio online raggiungibile a un indirizzo https.',
  },
  {
    id: 'sse',
    label: 'Remoto (SSE)',
    help: 'Vecchio tipo di server remoto: preferisci HTTP se disponibile.',
  },
]

const NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/
const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/
const HEADER = /^[A-Za-z0-9-]+$/

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const pairs = (v: unknown): McpKeyValue[] =>
  isObj(v) ? Object.entries(v).map(([key, value]) => ({ key, value: String(value) })) : []
const toObj = (list: McpKeyValue[]) => {
  const o: Record<string, string> = {}
  for (const p of list) if (p.key.trim()) o[p.key.trim()] = p.value
  return o
}

export const emptyServer = (name = ''): McpServer => ({
  name,
  type: 'stdio',
  command: '',
  args: [],
  env: [],
  url: '',
  headers: [],
})

/** Controlla il file: JSON rigoroso, `mcpServers` oggetto, ogni server con comando o URL. */
export function validateMcp(text: string): string | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (e) {
    return `JSON non valido: ${e instanceof Error ? e.message : String(e)}`
  }
  if (!isObj(data)) return 'Il file deve contenere un oggetto JSON.'
  if (!isObj(data.mcpServers)) return 'Serve la chiave «mcpServers» con un oggetto.'
  for (const [name, s] of Object.entries(data.mcpServers)) {
    if (!NAME.test(name)) return `Nome del server non valido: «${name}» (lettere, numeri, - e _).`
    if (!isObj(s)) return `Il server «${name}» deve essere un oggetto.`
    const type = s.type ?? (typeof s.url === 'string' ? 'http' : 'stdio')
    if (type === 'stdio') {
      if (typeof s.command !== 'string' || !s.command.trim()) return `Al server «${name}» manca «command».`
      if (s.args !== undefined && (!Array.isArray(s.args) || s.args.some((a) => typeof a !== 'string')))
        return `«args» di «${name}» deve essere un elenco di stringhe.`
    } else if (type === 'http' || type === 'sse') {
      if (typeof s.url !== 'string' || !/^https?:\/\//.test(s.url))
        return `Al server «${name}» serve un «url» http o https.`
    } else return `Tipo del server «${name}» non valido: usa stdio, http o sse.`
    for (const k of ['env', 'headers'])
      if (s[k] !== undefined && (!isObj(s[k]) || Object.values(s[k]).some((v) => typeof v !== 'string')))
        return `«${k}» di «${name}» deve avere valori di testo.`
  }
  return null
}

/** Dal JSON ai server del modulo, anche incompleti; lancia solo se il JSON o `mcpServers` mancano. */
export function parseMcp(text: string): McpServer[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (e) {
    throw new Error(`JSON non valido: ${e instanceof Error ? e.message : String(e)}`)
  }
  // il modulo accetta server incompleti (comando o URL ancora da scrivere): il controllo completo è validateMcp
  if (!isObj(data) || !isObj(data.mcpServers)) throw new Error('Serve la chiave «mcpServers» con un oggetto.')
  return Object.entries(data.mcpServers).map(([name, raw]) => {
    const s = isObj(raw) ? raw : {}
    const guess = s.type ?? (typeof s.url === 'string' ? 'http' : 'stdio')
    const type = MCP_TRANSPORTS.find((t) => t.id === guess)?.id ?? 'stdio'
    return {
      name,
      type,
      command: typeof s.command === 'string' ? s.command : '',
      args: Array.isArray(s.args) ? s.args.filter((a): a is string => typeof a === 'string') : [],
      env: pairs(s.env),
      url: typeof s.url === 'string' ? s.url : '',
      headers: pairs(s.headers),
    }
  })
}

/**
 * Riscrive `mcpServers` dal modulo; le chiavi sconosciute di ogni server (e del file) restano.
 * I server senza nome vengono ignorati.
 */
export function mcpToJson(servers: McpServer[], baseText: string): string {
  let base: Obj = {}
  try {
    const parsed = JSON.parse(baseText) as unknown
    if (isObj(parsed)) base = parsed
  } catch {
    base = {}
  }
  const old = isObj(base.mcpServers) ? base.mcpServers : {}
  const out: Obj = {}
  for (const s of servers) {
    const name = s.name.trim()
    if (!name) continue
    const prev = isObj(old[name]) ? { ...(old[name] as Obj) } : {}
    for (const k of ['type', 'command', 'args', 'env', 'url', 'headers']) delete prev[k]
    const entry: Obj = { type: s.type, ...prev }
    if (s.type === 'stdio') {
      entry.command = s.command.trim()
      const args = s.args.map((a) => a.trim()).filter(Boolean)
      if (args.length) entry.args = args
      const env = toObj(s.env)
      if (Object.keys(env).length) entry.env = env
    } else {
      entry.url = s.url.trim()
      const headers = toObj(s.headers)
      if (Object.keys(headers).length) entry.headers = headers
    }
    out[name] = entry
  }
  return `${JSON.stringify({ ...base, mcpServers: out }, null, 2)}\n`
}

/** Problemi del modulo: nomi doppi o non validi, chiavi di variabili e header non valide. */
export function validateServers(servers: McpServer[]): string | null {
  const seen = new Set<string>()
  for (const s of servers) {
    const n = s.name.trim()
    if (!NAME.test(n)) return `Nome del server non valido: «${n}» (lettere, numeri, - e _).`
    if (seen.has(n)) return `Il server «${n}» compare due volte.`
    seen.add(n)
    for (const e of s.env) if (!ENV_KEY.test(e.key)) return `Variabile non valida in «${n}»: «${e.key}».`
    for (const h of s.headers) if (!HEADER.test(h.key)) return `Header non valido in «${n}»: «${h.key}».`
  }
  return null
}

const SECRET = /(KEY|TOKEN|SECRET|PASSWORD|AUTH)/i

/** Valori che sembrano segreti scritti in chiaro (non `${VARIABILE}`): il file va nel repository. */
export function mcpSecrets(servers: McpServer[]): string[] {
  const out: string[] = []
  for (const s of servers)
    for (const p of [...s.env, ...s.headers])
      if (SECRET.test(p.key) && p.value.trim() && !/\$\{[A-Za-z_][A-Za-z0-9_]*(:-[^}]*)?\}/.test(p.value))
        out.push(`${s.name}: ${p.key}`)
  return out
}

/** Da righe `NOME=valore` (o `Nome: valore` per gli header) a coppie. */
export function parsePairs(lines: string[], sep: '=' | ':'): McpKeyValue[] {
  const out: McpKeyValue[] = []
  for (const raw of lines) {
    const line = raw.trim()
    const i = line.indexOf(sep)
    if (!line || line.startsWith('#') || i <= 0) continue
    out.push({ key: line.slice(0, i).trim(), value: line.slice(i + 1).trim() })
  }
  return out
}

export const pairsToLines = (list: McpKeyValue[], sep: '=' | ':') =>
  list.map((p) => `${p.key}${sep === ':' ? ': ' : '='}${p.value}`)

// ───────── Server pronti ─────────

export interface McpPreset {
  id: string
  label: string
  help: string
  server: McpServer
}

const stdio = (name: string, command: string, args: string[], env: McpKeyValue[] = []): McpServer => ({
  ...emptyServer(name),
  command,
  args,
  env,
})
const http = (name: string, url: string, headers: McpKeyValue[] = []): McpServer => ({
  ...emptyServer(name),
  type: 'http',
  url,
  headers,
})

export const MCP_PRESETS: McpPreset[] = [
  {
    id: 'github',
    label: 'GitHub',
    help: 'Issue, pull request e repository. Serve un token in GITHUB_TOKEN.',
    server: http('github', 'https://api.githubcopilot.com/mcp/', [
      // biome-ignore lint/suspicious/noTemplateCurlyInString: ${VARIABILE} è la sintassi letterale di Claude Code
      { key: 'Authorization', value: 'Bearer ${GITHUB_TOKEN}' },
    ]),
  },
  {
    id: 'context7',
    label: 'Context7',
    help: 'Documentazione aggiornata delle librerie.',
    server: http('context7', 'https://mcp.context7.com/mcp'),
  },
  {
    id: 'playwright',
    label: 'Playwright',
    help: 'Controlla un browser per provare le pagine.',
    server: stdio('playwright', 'npx', ['-y', '@playwright/mcp@latest']),
  },
  {
    id: 'filesystem',
    label: 'Filesystem',
    help: 'Accesso a una cartella indicata negli argomenti.',
    server: stdio('filesystem', 'npx', ['-y', '@modelcontextprotocol/server-filesystem', '.']),
  },
  {
    id: 'memory',
    label: 'Memoria',
    help: 'Grafo di conoscenza persistente tra le sessioni.',
    server: stdio('memory', 'npx', ['-y', '@modelcontextprotocol/server-memory']),
  },
  {
    id: 'sequential-thinking',
    label: 'Sequential thinking',
    help: 'Ragionamento a passi per problemi complessi.',
    server: stdio('sequential-thinking', 'npx', ['-y', '@modelcontextprotocol/server-sequential-thinking']),
  },
  {
    id: 'sentry',
    label: 'Sentry',
    help: 'Errori e problemi dal tuo progetto Sentry.',
    server: http('sentry', 'https://mcp.sentry.dev/mcp'),
  },
  {
    id: 'aws-docs',
    label: 'AWS Documentation',
    help: 'Documentazione AWS. Serve uv (uvx) installato.',
    server: stdio('aws-docs', 'uvx', ['awslabs.aws-documentation-mcp-server@latest']),
  },
  {
    id: 'postgres',
    label: 'PostgreSQL',
    help: 'Interroga un database (metti la stringa di connessione in DATABASE_URL).',
    // biome-ignore lint/suspicious/noTemplateCurlyInString: ${VARIABILE} è la sintassi letterale di Claude Code
    server: stdio('postgres', 'npx', ['-y', '@modelcontextprotocol/server-postgres', '${DATABASE_URL}']),
  },
  {
    id: 'figma',
    label: 'Figma (desktop)',
    help: 'Design dal server locale dell’app Figma desktop.',
    server: http('figma', 'http://127.0.0.1:3845/mcp'),
  },
]

/** Nome libero: se esiste già aggiunge -2, -3… */
export function uniqueServerName(base: string, servers: McpServer[]): string {
  const names = new Set(servers.map((s) => s.name))
  if (!names.has(base)) return base
  let i = 2
  while (names.has(`${base}-${i}`)) i++
  return `${base}-${i}`
}

// ───────── Proposta con AI ─────────

export const MCP_SYSTEM = `Configuri i server MCP di Claude Code nel file .mcp.json di un progetto (va nel repository).
Formato: {"mcpServers":{"nome":{"type":"stdio","command":"npx","args":["-y","pacchetto"],"env":{"K":"\${K}"}}}} oppure {"type":"http","url":"https://…","headers":{"Authorization":"Bearer \${TOKEN}"}}.
Proponi solo server che esistono davvero e che conosci con certezza; se non sei sicuro del pacchetto o dell'URL, non inventarli e dillo nelle note.
Mai segreti in chiaro: usa \${VARIABILE} e spiega nelle note quali variabili impostare. Nomi brevi in minuscolo con trattini. Note brevi in italiano.`

export const MCP_TOOL = {
  name: 'submit_mcp_servers',
  description: 'Consegna i server MCP proposti.',
  input_schema: {
    type: 'object' as const,
    properties: {
      servers: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            type: { type: 'string', enum: ['stdio', 'http', 'sse'] },
            command: { type: 'string' },
            args: { type: 'array', items: { type: 'string' } },
            env: { type: 'object', additionalProperties: { type: 'string' } },
            url: { type: 'string' },
            headers: {
              type: 'object',
              additionalProperties: { type: 'string' },
            },
          },
          required: ['name', 'type'],
        },
      },
      notes: {
        type: 'string',
        description: 'Cosa fare dopo (variabili da impostare, requisiti); vuoto se nulla',
      },
    },
    required: ['servers', 'notes'],
  },
}

export function buildMcpPrompt(request: string, current: string, packageSummary: string): string {
  const names = (() => {
    try {
      return Object.keys((JSON.parse(current) as { mcpServers?: Obj }).mcpServers ?? {}).join(', ')
    } catch {
      return ''
    }
  })()
  return [
    'Cosa serve all’utente:',
    request.trim().slice(0, 4_000),
    '',
    `Server già presenti: ${names || 'nessuno'}`,
    packageSummary ? `\npackage.json (riassunto):\n${packageSummary}` : '',
    '',
    'Server noti all’app (preferiscili quando calzano):',
    MCP_PRESETS.map(
      (p) =>
        `${p.server.name}: ${p.server.type === 'stdio' ? `${p.server.command} ${p.server.args.join(' ')}` : p.server.url}`,
    ).join('\n'),
  ].join('\n')
}

export interface McpAiResult {
  servers: McpServer[]
  notes: string
  rejected: string[]
}

/** Tiene solo i server ben formati (passano da `mcpToJson` + `validateMcp`). */
export function parseMcpAi(raw: unknown): McpAiResult {
  const o = isObj(raw) ? raw : {}
  const list = Array.isArray(o.servers) ? o.servers : []
  const servers: McpServer[] = []
  const rejected: string[] = []
  for (const r of list.slice(0, 20)) {
    if (!isObj(r)) continue
    const name = typeof r.name === 'string' ? r.name.trim() : ''
    const candidate = JSON.stringify({ mcpServers: { [name || '?']: r } })
    const ok = NAME.test(name) && !validateMcp(candidate)
    if (!ok) {
      rejected.push(name || '(senza nome)')
      continue
    }
    const [server] = parseMcp(candidate)
    if (server && !servers.some((s) => s.name === server.name)) servers.push(server)
  }
  if (!servers.length)
    throw new Error('L’AI non ha proposto server validi: riprova o descrivi meglio cosa ti serve.')
  return {
    servers,
    notes: typeof o.notes === 'string' ? o.notes.trim() : '',
    rejected,
  }
}
