/** Preparazione del diff da inviare all'AI: divisione per file, esclusioni, scan dei segreti, budget. Codice puro. */

export interface DiffFile {
  path: string
  patch: string
  additions: number
  deletions: number
  binary: boolean
}

export interface ExcludedFile {
  path: string
  reason: string
}

export interface SecretFinding {
  path: string
  kind: string
  line: number
  /** La riga aggiunta con il valore del segreto oscurato: si può mostrare senza esporlo. */
  excerpt: string
  /** Impronta di file, tipo e contenuto della riga: serve a ricordare i falsi positivi. */
  mark: string
}

export interface PreparedFile {
  path: string
  additions: number
  deletions: number
  /** Vero se del file è stata inviata solo una parte. */
  truncated: boolean
}

/** Cosa verrebbe inviato all'AI, mostrato all'utente prima dell'invio. */
export interface AiDiffSummary {
  included: PreparedFile[]
  excluded: ExcludedFile[]
  secrets: SecretFinding[]
  /** Stima dei token del diff inviato. */
  tokens: number
}

export interface PreparedDiff extends AiDiffSummary {
  text: string
}

/** ≈ caratteri per token, come nella chat. */
export const CHARS_PER_TOKEN = 3.5
export const DEFAULT_DIFF_TOKENS = 12_000
const MIN_FILE_CHARS = 300

export const estimateTokens = (text: string): number => Math.ceil(text.length / CHARS_PER_TOKEN)

/** Divide un diff unificato in un elenco di file. */
export function splitDiff(patch: string): DiffFile[] {
  const files: DiffFile[] = []
  const chunks = patch.replace(/\r\n?/g, '\n').split(/^(?=diff --git )/m)
  for (const chunk of chunks) {
    if (!chunk.startsWith('diff --git ')) continue
    const lines = chunk.split('\n')
    const first = lines[0] ?? ''
    let path = ''
    const to = lines.find((l) => l.startsWith('+++ '))
    const from = lines.find((l) => l.startsWith('--- '))
    const rename = lines.find((l) => l.startsWith('rename to '))
    if (rename) path = rename.slice('rename to '.length)
    else if (to && to !== '+++ /dev/null') path = to.slice(4).replace(/^b\//, '')
    else if (from && from !== '--- /dev/null') path = from.slice(4).replace(/^a\//, '')
    else {
      const m = /^diff --git a\/(.*) b\/\1$/.exec(first)
      path = m?.[1] ?? first.replace(/^diff --git a\/.* b\//, '')
    }
    let additions = 0
    let deletions = 0
    let inHunk = false
    for (const line of lines) {
      if (line.startsWith('@@')) inHunk = true
      else if (inHunk && line.startsWith('+')) additions++
      else if (inHunk && line.startsWith('-')) deletions++
    }
    files.push({
      path,
      patch: chunk.endsWith('\n') ? chunk : `${chunk}\n`,
      additions,
      deletions,
      binary: /^Binary files .* differ$|^GIT binary patch$/m.test(chunk),
    })
  }
  return files
}

const LOCKFILES = new Set([
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lockb',
  'bun.lock',
  'npm-shrinkwrap.json',
  'cargo.lock',
  'composer.lock',
  'gemfile.lock',
  'poetry.lock',
  'pipfile.lock',
  'go.sum',
])
const BUILD_DIRS = /(^|\/)(dist|out|build|node_modules|\.next|coverage|\.turbo|\.cache)\//i
const BINARY_EXT =
  /\.(png|jpe?g|gif|webp|ico|bmp|tiff?|pdf|zip|gz|7z|rar|tar|woff2?|ttf|otf|eot|mp[34]|mov|avi|exe|dll|so|dylib|bin|class|jar|sqlite3?|db)$/i

/** Motivo per cui un file non va mai inviato all'AI (valori predefiniti), o null. */
export function defaultExcludeReason(path: string): string | null {
  const p = path.replace(/\\/g, '/')
  const name = (p.split('/').pop() ?? '').toLowerCase()
  if (/^\.env(\.|$)/.test(name)) return 'file di ambiente (segreti)'
  if (/\.(pem|key|p12|pfx|keystore|jks)$/.test(name) || /^id_(rsa|dsa|ecdsa|ed25519)/.test(name))
    return 'chiave privata'
  if (LOCKFILES.has(name)) return 'lockfile'
  if (BUILD_DIRS.test(p)) return 'cartella generata'
  if (/\.min\.(js|css)$|\.map$/.test(name)) return 'file generato'
  if (BINARY_EXT.test(name)) return 'file binario'
  return null
}

/** Glob semplice: `**` attraversa le cartelle, `*` e `?` no. Senza `/` vale anche sul solo nome del file. */
export function globToRegExp(glob: string): RegExp {
  let out = ''
  const g = glob.trim().replace(/\\/g, '/')
  for (let i = 0; i < g.length; i++) {
    const c = g[i] as string
    if (c === '*') {
      if (g[i + 1] === '*') {
        i++
        if (g[i + 1] === '/') {
          i++
          out += '(?:.*/)?'
        } else out += '.*'
      } else out += '[^/]*'
    } else if (c === '?') out += '[^/]'
    else out += c.replace(/[.+^${}()|[\]]/g, '\\$&')
  }
  return new RegExp(`^${out}$`, 'i')
}

export function matchesGlob(path: string, glob: string): boolean {
  const p = path.replace(/\\/g, '/')
  const re = globToRegExp(glob)
  if (re.test(p)) return true
  if (!glob.includes('/')) return re.test(p.split('/').pop() ?? '')
  return /\/$/.test(glob) ? p.startsWith(glob.replace(/\\/g, '/')) : false
}

/** Linguaggi di programmazione e di markup, che il commit può inviare all'AI. */
const CODE_FILE =
  /\.(js|mjs|cjs|jsx|ts|mts|cts|tsx|html|htm|css|scss|sass|less|vue|svelte|py|java|kt|kts|go|rs|rb|php|cs|cpp|cc|c|h|hpp|swift|dart|scala|lua|r|sh|bash|ps1|bat|cmd)$/
const CONFIG_FILE = /\.config\.[cm]?[jt]sx?$|^tsconfig|rc\.[cm]?js$/

/**
 * Per il messaggio di commit l'AI riceve solo file di codice (JavaScript, TypeScript, HTML, CSS,
 * Python, Java e altri linguaggi): documenti, dati, configurazioni, database e lockfile non vanno mai inviati.
 */
export function commitAiExclude(path: string): string | null {
  const name = (path.replace(/\\/g, '/').split('/').pop() ?? '').toLowerCase()
  if (/^\.env(\.|$)/.test(name)) return 'file di ambiente (segreti)'
  if (/\.lock$|^(package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml)$/.test(name)) return 'lockfile'
  if (/\.(md|mdx|markdown|txt|rst)$/.test(name)) return 'documentazione'
  if (/\.(db|sqlite3?|sql|mdb|accdb)$/.test(name)) return 'database'
  if (/\.(pptx|docx|xlsx|odt|ods|odp|pdf|csv|rtf)$/.test(name)) return 'documento o foglio'
  if (/\.(json|jsonc|json5|ya?ml|toml|ini|cfg|conf|xml|properties)$/.test(name))
    return 'file di configurazione'
  if (!CODE_FILE.test(name)) return 'non è un file di codice'
  if (CONFIG_FILE.test(name)) return 'file di configurazione'
  return null
}

export function excludeReason(path: string, aiExclude: string[], manual: string[] = []): string | null {
  if (manual.includes(path)) return 'escluso da te'
  const base = defaultExcludeReason(path)
  if (base) return base
  if (aiExclude.some((g) => g.trim() && matchesGlob(path, g))) return 'esclusione della repo'
  return null
}

const SECRET_PATTERNS: [string, RegExp][] = [
  ['chiave AWS', /AKIA[0-9A-Z]{16}/],
  ['token GitHub', /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ['chiave API (sk-…)', /\bsk-[A-Za-z0-9_-]{20,}/],
  ['token Slack', /\bxox[baprs]-[A-Za-z0-9-]{10,}/],
  ['chiave privata', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['password in un indirizzo', /:\/\/[^/\s:@]+:[^/\s@]{3,}@/],
  [
    'segreto assegnato',
    /\b(password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key)\b\s*[:=]\s*['"][^'"\s]{8,}['"]/i,
  ],
]

/** Impronta FNV-1a: cambia se cambiano il file, il tipo o la riga. Il valore non si può rileggere. */
export function secretMark(path: string, kind: string, text: string): string {
  const source = `${path}\u0000${kind}\u0000${text.trim()}`
  let hash = 0x811c9dc5
  for (let i = 0; i < source.length; i++) {
    hash ^= source.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}

export const MAX_SECRET_ALLOW = 500

export function normalizeSecretAllow(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const marks = raw.filter((m): m is string => typeof m === 'string' && /^[0-9a-f]{8}$/.test(m))
  return [...new Set(marks)].slice(-MAX_SECRET_ALLOW)
}

/** Toglie le segnalazioni che l'utente ha indicato come falsi positivi. */
export const withoutAllowed = (found: SecretFinding[], allow: string[] = []): SecretFinding[] =>
  allow.length ? found.filter((f) => !allow.includes(f.mark)) : found

const MASK = '••••••'
const MAX_EXCERPT = 200

/**
 * Riga con ogni valore segreto sostituito da «••••••»: il testo attorno resta, così si capisce dove guardare.
 * Per `chiave = "valore"` si oscura solo il valore tra virgolette.
 */
export function maskedExcerpt(text: string): string {
  let out = text
  for (const [, re] of SECRET_PATTERNS) {
    if (!re.test(out)) continue
    const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`
    out = out.replace(new RegExp(re.source, flags), (match) => {
      const quoted = /(['"])[^'"\s]{8,}\1$/.exec(match)
      return quoted ? `${match.slice(0, quoted.index)}${quoted[1]}${MASK}${quoted[1]}` : MASK
    })
  }
  const trimmed = out.trim()
  return trimmed.length > MAX_EXCERPT ? `${trimmed.slice(0, MAX_EXCERPT)}…` : trimmed
}

/** Cerca segreti nelle sole righe aggiunte. Non restituisce mai il valore trovato. */
export function scanSecrets(file: DiffFile): SecretFinding[] {
  const found: SecretFinding[] = []
  let line = 0
  for (const raw of file.patch.split('\n')) {
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(raw)
    if (hunk) {
      line = Number(hunk[1]) - 1
      continue
    }
    if (raw.startsWith('+') && !raw.startsWith('+++')) {
      line++
      for (const [kind, re] of SECRET_PATTERNS)
        if (re.test(raw) && !found.some((f) => f.line === line && f.kind === kind))
          found.push({
            path: file.path,
            kind,
            line,
            excerpt: maskedExcerpt(raw.slice(1)),
            mark: secretMark(file.path, kind, raw.slice(1)),
          })
    } else if (!raw.startsWith('-')) line++
  }
  return found
}

/** Taglia al limite di righe intere, dicendo quante ne mancano. */
export function cut(patch: string, maxChars: number): string {
  const lines = patch.split('\n')
  const kept: string[] = []
  let size = 0
  for (const l of lines) {
    if (size + l.length + 1 > maxChars && kept.length > 0) break
    kept.push(l)
    size += l.length + 1
  }
  const omitted = lines.length - kept.length
  return omitted > 0 ? `${kept.join('\n')}\n[… diff troncato: ${omitted} righe omesse]\n` : patch
}

/**
 * Applica esclusioni e budget. I file piccoli restano interi, quelli grandi si dividono il resto;
 * quando non c'è più spazio resta solo una riga con le statistiche.
 */
export function prepareDiff(
  patch: string,
  options: {
    aiExclude?: string[]
    secretAllow?: string[]
    excludePaths?: string[]
    maxTokens?: number
    /** Regola in più (es. solo codice JS/TS per il commit): restituisce il motivo di esclusione o null. */
    extraExclude?: (path: string) => string | null
  } = {},
): PreparedDiff {
  const aiExclude = options.aiExclude ?? []
  const all = splitDiff(patch)
  const excluded: ExcludedFile[] = []
  const usable: DiffFile[] = []
  for (const f of all) {
    const reason =
      excludeReason(f.path, aiExclude, options.excludePaths) ?? options.extraExclude?.(f.path) ?? null
    if (reason) excluded.push({ path: f.path, reason })
    else usable.push(f)
  }
  const secrets = withoutAllowed(usable.flatMap(scanSecrets), options.secretAllow)
  let remaining = Math.floor((options.maxTokens ?? DEFAULT_DIFF_TOKENS) * CHARS_PER_TOKEN)
  const texts = new Map<string, { text: string; truncated: boolean }>()
  const bySize = [...usable].sort((a, b) => a.patch.length - b.patch.length)
  bySize.forEach((f, i) => {
    const share = Math.floor(remaining / (bySize.length - i))
    if (f.patch.length <= share) {
      texts.set(f.path, { text: f.patch, truncated: false })
      remaining -= f.patch.length
    } else if (share >= MIN_FILE_CHARS) {
      const text = cut(f.patch, share)
      texts.set(f.path, { text, truncated: true })
      remaining -= text.length
    } else {
      const text = f.binary
        ? `diff --git ${f.path}\n[file binario]\n`
        : `diff --git ${f.path}\n[contenuto omesso: +${f.additions} −${f.deletions} righe]\n`
      texts.set(f.path, { text, truncated: true })
      remaining -= Math.min(remaining, text.length)
    }
  })
  const text = usable.map((f) => texts.get(f.path)?.text ?? '').join('\n')
  return {
    included: usable.map((f) => ({
      path: f.path,
      additions: f.additions,
      deletions: f.deletions,
      truncated: texts.get(f.path)?.truncated ?? false,
    })),
    excluded,
    secrets,
    text,
    tokens: estimateTokens(text),
  }
}

export function toSummary({ included, excluded, secrets, tokens }: PreparedDiff): AiDiffSummary {
  return { included, excluded, secrets, tokens }
}
