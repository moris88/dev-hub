import type { IdeEntry } from '@shared/ide'
import { ChevronDown, ChevronRight, Folder, Loader2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { FileIcon } from './FileIcon'

/** Albero delle cartelle caricato un livello alla volta, quando si apre un ramo. */
export function FileTree({
  root,
  selected,
  onOpen,
  onError,
  reloadKey,
}: {
  root: string
  selected: string | null
  onOpen: (path: string) => void
  onError: (message: string) => void
  reloadKey: number
}) {
  const [children, setChildren] = useState<Record<string, IdeEntry[]>>({})
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState<string | null>(null)

  const load = useCallback(
    async (rel: string) => {
      setLoading(rel)
      try {
        const list = await window.desktop.ide.list(root, rel)
        setChildren((all) => ({ ...all, [rel]: list }))
      } catch (e) {
        onError(e instanceof Error ? e.message : String(e))
      } finally {
        setLoading(null)
      }
    },
    [root, onError],
  )

  // cambiando cartella (o con «Ricarica») si riparte dalla radice
  // biome-ignore lint/correctness/useExhaustiveDependencies: reloadKey serve solo a forzare il ricaricamento
  useEffect(() => {
    setChildren({})
    setExpanded(new Set())
    void load('')
  }, [load, reloadKey])

  const toggle = (rel: string) => {
    const next = new Set(expanded)
    if (next.has(rel)) next.delete(rel)
    else {
      next.add(rel)
      if (!children[rel]) void load(rel)
    }
    setExpanded(next)
  }

  const render = (rel: string, depth: number) =>
    (children[rel] ?? []).map((e) => {
      const open = expanded.has(e.path)
      const pad = { paddingLeft: `${depth * 12 + 6}px` }
      return (
        <li key={e.path}>
          <button
            type="button"
            title={e.path}
            style={pad}
            aria-expanded={e.dir ? open : undefined}
            aria-current={selected === e.path ? 'true' : undefined}
            onClick={() => (e.dir ? toggle(e.path) : onOpen(e.path))}
            className={`flex w-full items-center gap-1.5 py-1 pr-2 text-left text-sm ${
              selected === e.path
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            {e.dir ? (
              <>
                {loading === e.path ? (
                  <Loader2 size={13} className="shrink-0 animate-spin" />
                ) : open ? (
                  <ChevronDown size={13} className="shrink-0" />
                ) : (
                  <ChevronRight size={13} className="shrink-0" />
                )}
                <Folder size={14} className="shrink-0 text-slate-400" />
              </>
            ) : (
              <FileIcon name={e.name} className="ml-[19px]" />
            )}
            <span className="truncate">{e.name}</span>
          </button>
          {e.dir && open && <ul>{render(e.path, depth + 1)}</ul>}
        </li>
      )
    })

  return (
    <ul aria-label="File del progetto" className="py-1">
      {loading === '' && !children[''] ? (
        <li className="px-3 py-2 text-slate-500 text-sm">Carico…</li>
      ) : (
        render('', 0)
      )}
    </ul>
  )
}
