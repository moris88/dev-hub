/** Errori e avvisi dell'IDE presi dagli strumenti del progetto (tsc, Biome, ESLint, Prettier): parser puri. */

export type ProblemSource = 'TypeScript' | 'Biome' | 'ESLint' | 'Prettier'
export type Severity = 'error' | 'warning'

export interface Problem {
  /** Percorso relativo alla cartella aperta, con `/`. */
  path: string
  line: number
  col: number
  severity: Severity
  message: string
  source: ProblemSource
  /** Regola o codice (es. TS2322, lint/style/useConst). */
  code: string
}

export interface CheckResult {
  problems: Problem[]
  /** Strumenti eseguiti e quelli non trovati o falliti, per spiegarlo nell'interfaccia. */
  ran: ProblemSource[]
  notes: string[]
}

export const MAX_PROBLEMS = 2_000

/** Da percorso assoluto o relativo (anche con `\`) a relativo alla radice con `/`; `null` se fuori. */
export function relativeTo(root: string, file: string): string | null {
  const norm = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '')
  const r = norm(root)
  const f = norm(file)
  const isAbs = /^([a-zA-Z]:)?\//.test(f)
  if (!isAbs) return f.startsWith('../') ? null : f.replace(/^\.\//, '')
  const prefix = `${r}/`
  const lower = (s: string) => s.toLowerCase()
  return lower(f).startsWith(lower(prefix)) ? f.slice(prefix.length) : null
}

const TSC_LINE = /^(.+?)\((\d+),(\d+)\): (error|warning) (TS\d+): (.*)$/

/** `tsc --pretty false`: le righe di continuazione (rientrate) si aggiungono al messaggio precedente. */
export function parseTsc(output: string, root: string): Problem[] {
  const out: Problem[] = []
  for (const line of output.split(/\r?\n/)) {
    const m = TSC_LINE.exec(line)
    if (m) {
      const path = relativeTo(root, m[1] as string)
      if (path)
        out.push({
          path,
          line: Number(m[2]),
          col: Number(m[3]),
          severity: m[4] === 'warning' ? 'warning' : 'error',
          message: m[6] as string,
          source: 'TypeScript',
          code: m[5] as string,
        })
    } else if (/^\s+\S/.test(line) && out.length) {
      const last = out[out.length - 1] as Problem
      last.message += ` ${line.trim()}`
    }
  }
  return out
}

/** `biome check --reporter=github`: `::warning title=regola,file=…,line=…,col=…::messaggio`. */
export function parseBiomeGithub(output: string, root: string): Problem[] {
  const out: Problem[] = []
  for (const line of output.split(/\r?\n/)) {
    const m = /^::(error|warning|notice) (.*?)::(.*)$/.exec(line)
    if (!m) continue
    const props = new Map<string, string>()
    for (const part of (m[2] as string).split(',')) {
      const i = part.indexOf('=')
      if (i > 0) props.set(part.slice(0, i), part.slice(i + 1))
    }
    let file = props.get('file') ?? ''
    try {
      file = decodeURIComponent(file)
    } catch {
      // percorso non codificato: si usa com'è
    }
    const path = relativeTo(root, file)
    if (!path) continue
    const code = props.get('title') ?? ''
    out.push({
      path,
      line: Number(props.get('line')) || 1,
      col: Number(props.get('col')) || 1,
      severity: m[1] === 'error' ? 'error' : 'warning',
      message: code === 'format' ? 'Il file non è formattato secondo Biome.' : (m[3] as string),
      source: 'Biome',
      code,
    })
  }
  return out
}

/** `eslint -f json`: un elenco di file con i loro messaggi (severity 2 = errore). */
export function parseEslintJson(output: string, root: string): Problem[] {
  let data: unknown
  try {
    data = JSON.parse(output)
  } catch {
    return []
  }
  if (!Array.isArray(data)) return []
  const out: Problem[] = []
  for (const file of data as Record<string, unknown>[]) {
    const path = relativeTo(root, String(file.filePath ?? ''))
    if (!path || !Array.isArray(file.messages)) continue
    for (const msg of file.messages as Record<string, unknown>[])
      out.push({
        path,
        line: Number(msg.line) || 1,
        col: Number(msg.column) || 1,
        severity: msg.severity === 2 ? 'error' : 'warning',
        message: String(msg.message ?? ''),
        source: 'ESLint',
        code: typeof msg.ruleId === 'string' ? msg.ruleId : '',
      })
  }
  return out
}

/** `prettier --list-different`: un file per riga, quelli da formattare. */
export function parsePrettierList(output: string, root: string): Problem[] {
  return output
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .flatMap((f) => {
      const path = relativeTo(root, f)
      return path
        ? [
            {
              path,
              line: 1,
              col: 1,
              severity: 'warning' as const,
              message: 'Il file non è formattato secondo Prettier.',
              source: 'Prettier' as const,
              code: 'format',
            },
          ]
        : []
    })
}

/** Segno per riga del file aperto: l'errore vince sull'avviso; il titolo elenca tutti i messaggi. */
export function lineMarks(
  problems: Problem[],
  path: string,
): Map<number, { severity: Severity; title: string }> {
  const marks = new Map<number, { severity: Severity; title: string }>()
  for (const p of problems) {
    if (p.path !== path) continue
    const text = `${p.source}: ${p.message}`
    const prev = marks.get(p.line)
    marks.set(p.line, {
      severity: prev?.severity === 'error' || p.severity === 'error' ? 'error' : 'warning',
      title: prev ? `${prev.title}\n${text}` : text,
    })
  }
  return marks
}
