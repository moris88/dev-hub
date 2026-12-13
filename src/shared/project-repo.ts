/** Lunghezza massima del percorso della repo collegata a un progetto. */
export const MAX_REPO_PATH = 500

/** Percorso della repo pulito: stringa vuota o non testuale diventano `null`. */
export function cleanRepoPath(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, MAX_REPO_PATH) : null
}

/** Repo collegata al progetto (o `null` se non c'è progetto o non ha repo). */
export function repoPathOfProject(
  projects: { id: string; repoPath?: string | null }[],
  projectId: string | null | undefined,
): string | null {
  if (!projectId) return null
  return cleanRepoPath(projects.find((p) => p.id === projectId)?.repoPath) ?? null
}

/** I task ereditano la repo del proprio progetto. */
export function repoPathOfTask(
  projects: { id: string; repoPath?: string | null }[],
  task: { projectId: string | null } | undefined,
): string | null {
  return repoPathOfProject(projects, task?.projectId)
}
