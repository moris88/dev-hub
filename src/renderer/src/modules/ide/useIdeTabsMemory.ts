import { type IdeTabsState, MAX_TABS } from '@shared/ide-tabs'
import { type Dispatch, type SetStateAction, useCallback, useEffect, useRef, useState } from 'react'
import { readIdeTabs, writeIdeTabs } from '../../lib/ideTabs'

type OpenFile = {
  root: string
  path: string
  content: string
  original: string
}

/**
 * Ricorda schede aperte, scheda attiva e cursore per file tra una sezione e l'altra e dopo il riavvio.
 * Il contenuto non si salva: alla riapertura i file si rileggono da disco.
 */
export function useIdeTabsMemory(
  root: string,
  files: OpenFile[],
  active: string | null,
  setFiles: Dispatch<SetStateAction<OpenFile[]>>,
  setActive: Dispatch<SetStateAction<string | null>>,
) {
  const [saved] = useState(() => readIdeTabs())
  const cursors = useRef<Record<string, number>>(saved?.cursors ?? {})
  const last = useRef<IdeTabsState | null>(null)
  const restored = useRef(false)

  // Al primo disegno, se non ci sono schede aperte (riavvio dell'app), riapre quelle salvate.
  useEffect(() => {
    if (restored.current) return
    restored.current = true
    if (!saved || saved.root !== root || files.length > 0) return
    void Promise.all(
      saved.paths.slice(0, MAX_TABS).map(async (path) => {
        const text = await window.desktop.ide.read(root, path).catch(() => null)
        return text === null ? null : { root, path, content: text, original: text }
      }),
    ).then((items) => {
      const loaded = items.filter((f): f is OpenFile => f !== null)
      if (!loaded.length) return
      // Si aggiunge alle schede già aperte (es. un file arrivato da Ctrl+K) e non le sostituisce.
      setFiles((all) => [
        ...all,
        ...loaded.filter((f) => !all.some((a) => a.root === f.root && a.path === f.path)),
      ])
      setActive(
        (prev) =>
          prev ?? (loaded.some((f) => f.path === saved.active) ? saved.active : (loaded[0]?.path ?? null)),
      )
    })
  }, [saved, root, files.length, setFiles, setActive])

  // Ogni cambio di schede o di scheda attiva si salva subito.
  useEffect(() => {
    const paths = files.filter((f) => f.root === root).map((f) => f.path)
    const cursorsNow = Object.fromEntries(
      Object.entries(cursors.current).filter(([path]) => paths.includes(path)),
    )
    last.current = {
      root,
      paths,
      active: active !== null && paths.includes(active) ? active : null,
      cursors: cursorsNow,
    }
    writeIdeTabs(last.current)
  }, [root, files, active])

  const caretOf = useCallback((path: string) => cursors.current[path], [])

  /** Il cursore si salva a ogni spostamento: così resta anche se si cambia sezione subito dopo. */
  const setCaret = useCallback((path: string, pos: number) => {
    cursors.current[path] = pos
    if (last.current)
      writeIdeTabs({
        ...last.current,
        cursors: { ...last.current.cursors, [path]: pos },
      })
  }, [])

  return { caretOf, setCaret }
}
