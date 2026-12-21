import { type GitRepo, repoForFolder } from '@shared/git'
import { WORK_FOLDER_KEY } from '@shared/work-folder'
import { useEffect, useState } from 'react'

/** Ogni quanto si rilegge il ramo: un cambio fatto altrove compare senza riaprire la barra. */
const BRANCH_POLL_MS = 15000

/** Valore di localStorage letto in sicurezza (le finestre della barra condividono quello dell'app). */
function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/**
 * Ramo della cartella di lavoro, se è una repo Git. Null se la cartella non è una repo
 * (nessun ramo mostrato) o se HEAD è staccato.
 */
export function useBarBranch(): string | null {
  const [branch, setBranch] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const load = async () => {
      const folder = readStored(WORK_FOLDER_KEY) ?? ''
      const repos = await window.desktop.git.repos.list().catch(() => [] as GitRepo[])
      const repo = folder ? repoForFolder(repos, folder) : null
      const status = repo ? await window.desktop.git.status(repo.id).catch(() => null) : null
      if (alive) setBranch(status?.branch ?? null)
    }
    void load()
    const timer = window.setInterval(() => void load(), BRANCH_POLL_MS)
    // Cambiare cartella di lavoro nell'app si riflette subito anche qui.
    const onStorage = (e: StorageEvent) => {
      if (e.key === WORK_FOLDER_KEY) void load()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      alive = false
      window.clearInterval(timer)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  return branch
}
