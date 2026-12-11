// Memoria e sessioni di Claude Code (~/.claude/projects): lettura delle trascrizioni .jsonl, in sola lettura.

export interface ClaudeProjectInfo {
  /** Nome della cartella in ~/.claude/projects. */
  id: string
  /** Cartella di lavoro letta dalle sessioni; vuota se non si ricava. */
  cwd: string
  sessions: number
  memories: number
  /** ISO dell'ultima modifica. */
  updatedAt: string
}

export interface ClaudeMemoryFile {
  name: string
  content: string
  updatedAt: string
}

export interface ClaudeSessionInfo {
  id: string
  title: string
  /** Applicazione che ha creato la sessione (terminale, desktop, VS Code…). */
  app: string
  startedAt: string
  updatedAt: string
  size: number
}

export interface ClaudeSessionMessage {
  role: 'user' | 'assistant'
  text: string
  timestamp: string
}

export interface ClaudeSessionView {
  info: ClaudeSessionInfo
  messages: ClaudeSessionMessage[]
  /** Vero se il file era troppo grande o i messaggi troppi: mostrata solo una parte. */
  truncated: boolean
}

export const PROJECT_ID = /^[A-Za-z0-9._-]{1,255}$/
export const SESSION_ID = /^[A-Za-z0-9-]{1,100}$/
export const MAX_SESSION_BYTES = 20 * 1024 * 1024
export const MAX_SESSION_MESSAGES = 3_000
export const MAX_MEMORY_BYTES = 200 * 1024

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)

const APPS: [RegExp, string][] = [
  [/vscode/i, 'VS Code'],
  [/jetbrains|intellij/i, 'JetBrains'],
  [/desktop|sdk/i, 'App desktop'],
  [/cli/i, 'Terminale'],
]

/** Nome leggibile dell'applicazione da `entrypoint`. */
export function appLabel(entrypoint: string): string {
  if (!entrypoint) return ''
  return APPS.find(([re]) => re.test(entrypoint))?.[1] ?? entrypoint
}

/** Testo leggibile di un contenuto: testo intero, strumenti indicati per nome, risultati e immagini omessi. */
export function contentText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const parts: string[] = []
  for (const c of content) {
    if (!isObj(c)) continue
    if (c.type === 'text' && typeof c.text === 'string') parts.push(c.text)
    else if (c.type === 'tool_use' && typeof c.name === 'string') parts.push(`[strumento: ${c.name}]`)
  }
  return parts.join('\n').trim()
}

/** Messaggi interni (promemoria di sistema, comandi locali, risultati di strumenti) da non mostrare come domanda. */
const isNoise = (text: string) =>
  !text || /^<(system-reminder|command-|local-command|bash-|task-notification)/.test(text)

/** Un messaggio dalla riga della trascrizione; null per righe di servizio, sottoagenti e meta. */
export function parseSessionLine(line: string): (ClaudeSessionMessage & { cwd: string; app: string }) | null {
  let o: unknown
  try {
    o = JSON.parse(line)
  } catch {
    return null
  }
  if (
    !isObj(o) ||
    (o.type !== 'user' && o.type !== 'assistant') ||
    o.isSidechain === true ||
    o.isMeta === true
  )
    return null
  const msg = isObj(o.message) ? o.message : {}
  const text = contentText(msg.content)
  if (!text || (o.type === 'user' && isNoise(text))) return null
  return {
    role: o.type,
    text,
    timestamp: typeof o.timestamp === 'string' ? o.timestamp : '',
    cwd: typeof o.cwd === 'string' ? o.cwd : '',
    app: typeof o.entrypoint === 'string' ? appLabel(o.entrypoint) : '',
  }
}

/** Titolo: il riepilogo se c'è, altrimenti la prima domanda (una riga, max 120 caratteri). */
export function sessionTitle(lines: string[]): string {
  for (const l of lines) {
    try {
      const o = JSON.parse(l) as unknown
      if (isObj(o) && o.type === 'summary' && typeof o.summary === 'string' && o.summary.trim())
        return o.summary.trim()
    } catch {
      // riga incompleta: si ignora
    }
  }
  for (const l of lines) {
    const m = parseSessionLine(l)
    if (m?.role === 'user') {
      const first = m.text.replace(/\s+/g, ' ').trim()
      return first.length > 120 ? `${first.slice(0, 117)}…` : first
    }
  }
  return '(senza domande)'
}

/** Riepilogo di una sessione dalle sue righe (anche solo le prime). */
export function summarizeSession(
  id: string,
  lines: string[],
  meta: { size: number; updatedAt: string },
): ClaudeSessionInfo & { cwd: string } {
  let startedAt = ''
  let app = ''
  let cwd = ''
  for (const l of lines) {
    const m = parseSessionLine(l)
    if (!m) continue
    startedAt ||= m.timestamp
    app ||= m.app
    cwd ||= m.cwd
    if (startedAt && app && cwd) break
  }
  return {
    id,
    title: sessionTitle(lines),
    app,
    cwd,
    startedAt,
    updatedAt: meta.updatedAt,
    size: meta.size,
  }
}

/** Tutti i messaggi visibili, fino a `MAX_SESSION_MESSAGES`. */
export function sessionMessages(lines: string[]): {
  messages: ClaudeSessionMessage[]
  truncated: boolean
} {
  const messages: ClaudeSessionMessage[] = []
  for (const l of lines) {
    const m = parseSessionLine(l)
    if (!m) continue
    if (messages.length >= MAX_SESSION_MESSAGES) return { messages, truncated: true }
    messages.push({ role: m.role, text: m.text, timestamp: m.timestamp })
  }
  return { messages, truncated: false }
}

/** Nome leggibile del progetto: l'ultima parte della cartella di lavoro, o il nome della cartella. */
export function projectLabel(p: Pick<ClaudeProjectInfo, 'id' | 'cwd'>): string {
  const parts = p.cwd.split(/[\\/]+/).filter(Boolean)
  return parts.at(-1) ?? p.id
}

/** Filtra i progetti per testo (nome o percorso). */
export function filterProjects(list: ClaudeProjectInfo[], query: string): ClaudeProjectInfo[] {
  const q = query.trim().toLowerCase()
  return q ? list.filter((p) => `${p.cwd} ${p.id}`.toLowerCase().includes(q)) : list
}
