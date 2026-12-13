/** Cartelle delle sezioni che hanno una repo «aperta»: Git, IDE e Claude. */
export interface CodeScopeDirs {
  /** Cartella scelta nell'IDE. */
  ideDir: string
  /** Cartella scelta nella sezione Claude. */
  claudeDir: string
  /** Percorso della repo selezionata nella sezione Git. */
  gitRepoPath: string
}

/**
 * Cartella da cercare per «Codice» in Ctrl+K: quella della sezione in cui si è.
 * Nelle altre sezioni (o senza una repo aperta) non si cerca nel codice: ritorna stringa vuota.
 */
export function codeScopeRoot(view: string, dirs: CodeScopeDirs): string {
  if (view === 'ide') return dirs.ideDir.trim()
  if (view === 'claude') return dirs.claudeDir.trim()
  if (view === 'git') return dirs.gitRepoPath.trim()
  return ''
}

/** Sotto questa lunghezza la ricerca nel codice non parte (troppi risultati). */
export const CODE_QUERY_MIN = 2
/** Risultati «Codice» mostrati in Ctrl+K. */
export const CODE_HITS_MAX = 20

/** Vero se il testo è abbastanza lungo e non è un comando («/…»). */
export function codeQueryOk(query: string): boolean {
  const q = query.trim()
  return q.length >= CODE_QUERY_MIN && !q.startsWith('/')
}
