import { useCallback, useEffect, useState } from 'react'

/** Chiave localStorage delle spunte «approvato» di una PR (solo su questo computer). */
const keyOf = (repoId: string, number: number) => `devhub.git.pr-approved.${repoId}.${number}`

function read(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(value) ? value.filter((p): p is string => typeof p === 'string') : []
  } catch {
    return []
  }
}

/** File spuntati come approvati nella review di una PR: restano solo in questa app. */
export function usePrApproved(repoId: string, number: number) {
  const key = keyOf(repoId, number)
  const [paths, setPaths] = useState<string[]>(() => read(key))
  useEffect(() => {
    setPaths(read(key))
  }, [key])

  const toggle = useCallback(
    (path: string) => {
      setPaths((current) => {
        const next = current.includes(path) ? current.filter((p) => p !== path) : [...current, path]
        try {
          localStorage.setItem(key, JSON.stringify(next))
        } catch {
          // senza memoria locale la spunta vale per questa sessione
        }
        return next
      })
    },
    [key],
  )

  return { approved: new Set(paths), toggle }
}
