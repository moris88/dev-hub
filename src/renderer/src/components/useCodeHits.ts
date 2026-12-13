import { CODE_HITS_MAX, codeQueryOk, codeScopeRoot } from '@shared/code-scope'
import { useAtomValue, useSetAtom } from 'jotai'
import { FileCode } from 'lucide-react'
import { useEffect, useState } from 'react'
import { readWorkFolder } from '../lib/workFolder'
import { pendingIdeOpenAtom, viewAtom } from '../store/atoms'
import type { Hit } from './searchTypes'

const GIT_REPO_KEY = 'devhub.git.repo'
const DEBOUNCE_MS = 300

const readKey = (key: string): string => {
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

/** Percorso della repo scelta nella sezione Git (vuoto se non ce n'è una). */
async function gitRepoPath(): Promise<string> {
  const id = readKey(GIT_REPO_KEY)
  if (!id) return ''
  const repo = (await window.desktop.git.repos.list()).find((r) => r.id === id)
  return repo?.path ?? ''
}

/**
 * Risultati «Codice» per Ctrl+K: cerca nel contenuto dei file della repo aperta nella sezione corrente
 * (Git, IDE o Claude). Il click apre il file nell'IDE, alla corrispondenza.
 */
export function useCodeHits(query: string, open: boolean): Hit[] {
  const view = useAtomValue(viewAtom)
  const setView = useSetAtom(viewAtom)
  const setPendingOpen = useSetAtom(pendingIdeOpenAtom)
  const [hits, setHits] = useState<Hit[]>([])

  useEffect(() => {
    if (!open || !codeQueryOk(query)) {
      setHits([])
      return
    }
    let stale = false
    const timer = setTimeout(() => {
      void (async () => {
        const root = codeScopeRoot(view, {
          // IDE e Claude lavorano sulla cartella di lavoro
          ideDir: readWorkFolder(),
          claudeDir: readWorkFolder(),
          gitRepoPath: view === 'git' ? await gitRepoPath() : '',
        })
        if (!root) {
          if (!stale) setHits([])
          return
        }
        try {
          const r = await window.desktop.ide.search(root, query.trim(), {
            matchCase: false,
            wholeWord: false,
            regex: false,
          })
          if (stale) return
          const found: Hit[] = []
          for (const file of r.files) {
            for (const m of file.matches) {
              if (found.length >= CODE_HITS_MAX) break
              found.push({
                key: `code-${file.path}-${m.line}-${m.col}`,
                group: 'Codice',
                title: `${file.path}:${m.line}`,
                detail: m.preview.trim().slice(0, 80),
                icon: FileCode,
                go: () => {
                  setPendingOpen({
                    root,
                    path: file.path,
                    start: m.start,
                    end: m.end,
                  })
                  setView('ide')
                },
              })
            }
          }
          setHits(found)
        } catch {
          // La ricerca nel codice è un extra: se fallisce non blocca la ricerca globale.
          if (!stale) setHits([])
        }
      })()
    }, DEBOUNCE_MS)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [query, open, view, setPendingOpen, setView])

  return hits
}
