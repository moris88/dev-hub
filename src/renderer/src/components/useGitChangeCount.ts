import { repoForFolder } from '@shared/git'
import { useAtomValue } from 'jotai'
import { useEffect, useState } from 'react'
import { workFolderAtom } from '../store/workFolder'

const REFRESH_MS = 30_000

/** Numero di file modificati (in stage, non in stage o nuovi) nella repo della cartella di lavoro. */
export function useGitChangeCount(): number {
  const folder = useAtomValue(workFolderAtom)
  const [count, setCount] = useState(0)

  useEffect(() => {
    let alive = true
    const load = async () => {
      if (!folder) {
        setCount(0)
        return
      }
      try {
        const repo = repoForFolder(await window.desktop.git.repos.list(), folder)
        if (!repo) {
          if (alive) setCount(0)
          return
        }
        const status = await window.desktop.git.status(repo.id)
        if (alive) setCount(status.files.length)
      } catch {
        if (alive) setCount(0)
      }
    }
    void load()
    const timer = window.setInterval(load, REFRESH_MS)
    window.addEventListener('focus', load)
    return () => {
      alive = false
      window.clearInterval(timer)
      window.removeEventListener('focus', load)
    }
  }, [folder])

  return count
}
