import {
  type CommitFile,
  type FileChange,
  type FileState,
  type GitCommit,
  type GitStatus,
  MAX_STATUS_FILES,
} from './git'

const STATES: Record<string, FileState> = {
  M: 'modified',
  A: 'added',
  D: 'deleted',
  R: 'renamed',
  C: 'copied',
  T: 'typechange',
}

const state = (c: string | undefined): FileState | null => (c ? (STATES[c] ?? null) : null)

/**
 * Legge `git status --porcelain=v2 --branch -z`. I record sono separati da NUL; per i file
 * rinominati (`2`) il percorso precedente è un record a parte.
 */
export function parseStatus(output: string): GitStatus {
  const status: GitStatus = {
    branch: null,
    head: null,
    upstream: null,
    ahead: 0,
    behind: 0,
    files: [],
    operation: null,
    truncated: false,
  }
  const records = output.split('\0')
  for (let i = 0; i < records.length; i++) {
    const record = records[i]
    if (!record) continue
    if (record.startsWith('# ')) {
      const [key, ...rest] = record.slice(2).split(' ')
      const value = rest.join(' ')
      if (key === 'branch.oid') status.head = value === '(initial)' ? null : value.slice(0, 7)
      else if (key === 'branch.head') status.branch = value === '(detached)' ? null : value
      else if (key === 'branch.upstream') status.upstream = value
      else if (key === 'branch.ab') {
        const m = /^\+(\d+) -(\d+)$/.exec(value)
        if (m) {
          status.ahead = Number(m[1])
          status.behind = Number(m[2])
        }
      }
      continue
    }
    if (status.files.length >= MAX_STATUS_FILES) {
      status.truncated = true
      break
    }
    const kind = record[0]
    let change: FileChange | null = null
    if (kind === '1') {
      // 1 XY sub mH mI mW hH hI path
      const parts = record.split(' ')
      const xy = parts[1] ?? '..'
      change = {
        path: parts.slice(8).join(' '),
        index: state(xy[0]),
        worktree: state(xy[1]),
        conflict: false,
      }
    } else if (kind === '2') {
      // 2 XY sub mH mI mW hH hI Xscore path  (poi, record successivo: percorso precedente)
      const parts = record.split(' ')
      const xy = parts[1] ?? '..'
      change = {
        path: parts.slice(9).join(' '),
        origPath: records[++i] || undefined,
        index: state(xy[0]),
        worktree: state(xy[1]),
        conflict: false,
      }
    } else if (kind === 'u') {
      // u XY sub m1 m2 m3 mW h1 h2 h3 path
      const parts = record.split(' ')
      change = { path: parts.slice(10).join(' '), index: null, worktree: null, conflict: true }
    } else if (kind === '?') {
      change = { path: record.slice(2), index: null, worktree: 'untracked', conflict: false }
    }
    if (change?.path) status.files.push(change)
  }
  return status
}

/** Formato di `git log` usato dal servizio: campi separati da \x1f, record da \x1e. */
export const LOG_FORMAT = '%H%x1f%P%x1f%an%x1f%ae%x1f%aI%x1f%D%x1f%s%x1e'

export function parseRefs(decoration: string): string[] {
  return decoration
    .split(', ')
    .map((r) => r.trim().replace(/^HEAD -> /, 'HEAD → '))
    .filter(Boolean)
}

export function parseLog(output: string): GitCommit[] {
  const commits: GitCommit[] = []
  for (const record of output.split('\x1e')) {
    const clean = record.replace(/^\n+/, '')
    if (!clean) continue
    const [hash, parents, author, email, date, refs, ...subject] = clean.split('\x1f')
    if (!hash || !/^[0-9a-f]{40,64}$/.test(hash)) continue
    commits.push({
      hash,
      shortHash: hash.slice(0, 7),
      parents: (parents ?? '').split(' ').filter(Boolean),
      author: author ?? '',
      email: email ?? '',
      date: date ?? '',
      refs: parseRefs(refs ?? ''),
      subject: subject.join('\x1f'),
    })
  }
  return commits
}

/** `git show --name-status -z`: stato, percorso (due per rinominati/copiati). */
export function parseNameStatus(output: string): Map<string, { status: string; origPath?: string }> {
  const result = new Map<string, { status: string; origPath?: string }>()
  const tokens = output.split('\0').filter((t) => t.length > 0)
  for (let i = 0; i < tokens.length; i++) {
    const code = tokens[i] ?? ''
    const letter = code[0] ?? 'M'
    if (letter === 'R' || letter === 'C') {
      const orig = tokens[++i] ?? ''
      const path = tokens[++i] ?? ''
      result.set(path, { status: letter, origPath: orig })
    } else {
      const path = tokens[++i] ?? ''
      result.set(path, { status: letter })
    }
  }
  return result
}

/** `git show --numstat -z`: «aggiunte\tcancellate\tpercorso»; per i rinominati il percorso è in due record. */
export function parseNumstat(
  output: string,
): Map<string, { additions: number | null; deletions: number | null }> {
  const result = new Map<string, { additions: number | null; deletions: number | null }>()
  const tokens = output.split('\0')
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (!token) continue
    const m = /^(\d+|-)\t(\d+|-)\t(.*)$/s.exec(token)
    if (!m) continue
    let path = m[3] ?? ''
    if (path === '') {
      i++ // rinominato: «\0vecchio\0nuovo»
      path = tokens[++i] ?? ''
    }
    result.set(path, {
      additions: m[1] === '-' ? null : Number(m[1]),
      deletions: m[2] === '-' ? null : Number(m[2]),
    })
  }
  return result
}

export function mergeFiles(
  names: Map<string, { status: string; origPath?: string }>,
  stats: Map<string, { additions: number | null; deletions: number | null }>,
): CommitFile[] {
  return [...names].map(([path, n]) => ({
    path,
    ...(n.origPath ? { origPath: n.origPath } : {}),
    status: n.status,
    additions: stats.get(path)?.additions ?? null,
    deletions: stats.get(path)?.deletions ?? null,
  }))
}

/** Estrae la versione da «git version 2.43.0.windows.1». */
export function parseGitVersion(output: string): { text: string; parts: number[] } | null {
  const m = /git version (\d+)\.(\d+)(?:\.(\d+))?/.exec(output)
  if (!m) return null
  return {
    text: m.slice(1, 4).filter(Boolean).join('.'),
    parts: [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)],
  }
}

export const MIN_GIT_VERSION: [number, number] = [2, 30]

export function isSupportedGit(parts: number[]): boolean {
  const [major = 0, minor = 0] = parts
  return major > MIN_GIT_VERSION[0] || (major === MIN_GIT_VERSION[0] && minor >= MIN_GIT_VERSION[1])
}

/** Traduce gli errori di git in messaggi comprensibili, con cosa fare. */
export function explainGitError(raw: string): string {
  const message = raw.trim()
  const rules: [RegExp, string | ((m: RegExpExecArray) => string)][] = [
    [
      /ENOENT|spawn git/i,
      'Git non è installato o non è nel PATH. Installa Git per Windows e riavvia Dev Hub.',
    ],
    [/not a git repository/i, 'La cartella non è una repo git.'],
    [
      /detected dubious ownership/i,
      'Git non si fida di questa cartella (appartiene a un altro utente). Dal terminale: git config --global --add safe.directory "<cartella>".',
    ],
    [
      /index\.lock/i,
      'Un altro processo git sta usando la repo (file .git/index.lock). Chiudi l’altra operazione e riprova.',
    ],
    [
      /Permission to .* denied to|requested URL returned error: 403/i,
      'GitHub ha rifiutato l’accesso: il token non ha il permesso di scrittura su questa repo. Nel token (Impostazioni → Git) serve Contents in lettura e scrittura.',
    ],
    [
      /could not read (Username|Password)|Authentication failed|terminal prompts disabled/i,
      'Autenticazione richiesta. Per GitHub salva un token in Impostazioni → Git (con permesso Contents in scrittura per il push); per gli altri remoti configura un gestore di credenziali (Git Credential Manager, `gh auth setup-git`) o usa SSH.',
    ],
    [
      /Author identity unknown|please tell me who you are|unable to auto-detect email/i,
      'Git non conosce la tua identità: imposta il nome e l’email da usare nei commit.',
    ],
    [/pathspec '(.*)' did not match any files/i, (m) => `Nessun file corrisponde a «${m[1]}».`],
    [
      /Repository not found|repository '.*' not found|does not appear to be a git repository/i,
      'Repo non trovata: controlla l’indirizzo e di avere accesso.',
    ],
    [
      /Could not resolve host|unable to access.*(resolve|connect)|Failed to connect/i,
      'Server non raggiungibile: controlla l’indirizzo e la connessione.',
    ],
    [
      /Permission denied \(publickey\)|Host key verification failed/i,
      'Accesso SSH rifiutato: controlla la chiave SSH o usa l’indirizzo https.',
    ],
    [
      /destination path '(.*)' already exists and is not an empty directory/i,
      (m) => `La cartella «${m[1]}» esiste già e non è vuota.`,
    ],
    [
      /previous cherry-pick is now empty|The cherry-pick is empty/i,
      'La modifica è già presente sul ramo: non c’è nulla da applicare (annulla con git cherry-pick --skip).',
    ],
    [
      /Not possible to fast-forward/i,
      'Le storie sono divergenti: scegli «Rebase» o «Merge» come strategia di pull.',
    ],
    [
      /CONFLICT|Automatic merge failed|could not apply/i,
      'Ci sono conflitti: risolvili nell’editor e concludi dal terminale (oppure annulla con git merge --abort / git rebase --abort).',
    ],
    [
      /not fully merged/i,
      'Il ramo ha commit non ancora integrati: eliminandolo andrebbero persi (usa «Elimina comunque»).',
    ],
    [
      /would be overwritten by (checkout|merge)|Please commit your changes or stash them/i,
      'Ci sono modifiche locali che verrebbero sovrascritte: committale o accantonale prima.',
    ],
    [
      /rejected.*(non-fast-forward|fetch first)|failed to push some refs/i,
      'Il remoto ha commit che non hai: fai prima un pull (il push non è stato eseguito).',
    ],
    [
      /has no upstream branch|no tracking information/i,
      'Il ramo non ha un upstream: fai prima un push per pubblicarlo.',
    ],
    [/does not have any commits yet|bad default revision 'HEAD'/i, 'La repo non ha ancora commit.'],
    [/unknown revision or path|bad revision/i, 'Riferimento non trovato (ramo, tag o commit inesistente).'],
  ]
  for (const [pattern, text] of rules) {
    const m = pattern.exec(message)
    if (m) return typeof text === 'string' ? text : text(m)
  }
  const first = message.split('\n').find((l) => l.trim())
  return first ? first.replace(/^(fatal|error): /i, '') : 'Operazione git non riuscita.'
}
