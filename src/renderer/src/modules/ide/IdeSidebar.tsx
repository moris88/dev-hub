import type { TextMatch } from '@shared/ide-search'
import { Code2, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { iconBtn } from '../../components/ui'
import { FileTree } from './FileTree'
import { FolderSearch } from './FolderSearch'
import { IdeComments } from './IdeComments'
import { IdeScriptList } from './IdeScripts'

/** Schede della colonna sinistra: albero dei file, ricerca nella cartella, commenti marcati. */
export type SideTab = 'files' | 'search' | 'comments'

/** Colonna sinistra dell'IDE: cartella, schede File/Cerca/Commenti, albero, ricerca e script del package.json. */
export function IdeSidebar({
  root,
  tab,
  onTab,
  selected,
  dirtyPaths,
  onOpen,
  onPathChange,
  onOpenMatch,
  onReplaced,
  onError,
}: {
  root: string
  tab: SideTab
  onTab: (tab: SideTab) => void
  selected: string | null
  dirtyPaths: string[]
  onOpen: (path: string) => void
  onPathChange: (from: string, to: string | null) => void
  onOpenMatch: (path: string, match: TextMatch) => void
  onReplaced: (paths: string[]) => void
  onError: (message: string) => void
}) {
  const [reloadKey, setReloadKey] = useState(0)
  return (
    <aside className="flex w-64 shrink-0 flex-col border-slate-800 border-r">
      <div className="flex items-center gap-1 border-slate-800 border-b px-2 py-1.5">
        <span className="min-w-0 flex-1 truncate font-mono text-slate-400 text-xs" title={root}>
          {root}
        </span>
        <button
          type="button"
          className={iconBtn}
          title="Apri in VS Code"
          aria-label="Apri in VS Code"
          onClick={() =>
            void window.desktop.git.repos.openVscodeFolder(root).catch((e: unknown) => onError(String(e)))
          }
        >
          <Code2 size={14} />
        </button>
        <button
          type="button"
          className={iconBtn}
          title="Ricarica l'albero"
          aria-label="Ricarica l'albero"
          onClick={() => setReloadKey((k) => k + 1)}
        >
          <RefreshCw size={14} />
        </button>
      </div>
      <div className="flex border-slate-800 border-b text-xs">
        {(
          [
            ['files', 'File'],
            ['search', 'Cerca'],
            ['comments', 'Commenti'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            className={`flex-1 border-b-2 py-1.5 ${
              tab === id
                ? 'border-emerald-400 text-white'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
            onClick={() => onTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'search' && (
        <FolderSearch root={root} dirtyPaths={dirtyPaths} onOpen={onOpenMatch} onReplaced={onReplaced} />
      )}
      {tab === 'comments' && <IdeComments root={root} onOpen={onOpenMatch} onError={onError} />}
      <div className="min-h-0 flex-1 overflow-auto" hidden={tab !== 'files'}>
        <FileTree
          root={root}
          selected={selected}
          onOpen={onOpen}
          onError={onError}
          onPathChange={onPathChange}
          reloadKey={reloadKey}
        />
      </div>
      <IdeScriptList key={`${root}-${reloadKey}`} root={root} />
    </aside>
  )
}
