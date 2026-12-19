import { type GitRepo, repoForFolder } from './git'

/** Chiave in localStorage dell'ultimo repo scelto nella sezione Git. */
export const LAST_GIT_REPO_KEY = 'devhub.git.repo'

/**
 * Il repo che il menu Git della barra mostra: quello della cartella di lavoro (come la sezione Git),
 * altrimenti l'ultimo scelto nella sezione, altrimenti quello aperto più di recente.
 */
export function pickBarRepo(repos: GitRepo[], workFolder: string, lastId: string | null): GitRepo | null {
  const byFolder = repoForFolder(repos, workFolder)
  if (byFolder) return byFolder
  const last = repos.find((r) => r.id === lastId)
  if (last) return last
  return [...repos].sort((a, b) => (b.lastOpenedAt ?? '').localeCompare(a.lastOpenedAt ?? ''))[0] ?? null
}
