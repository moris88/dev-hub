import { addRecentFolder, folderName, removeRecentFolder } from '@shared/work-folder'
import { useSetAtom } from 'jotai'
import { FolderOpen } from 'lucide-react'
import { useState } from 'react'
import { readRecentFolders, readWorkFolder, writeRecentFolders, writeWorkFolder } from '../lib/workFolder'
import { cleanError } from '../modules/git/HistoryTab'
import {
  pendingClaudeFolderAtom,
  pendingGitDirAtom,
  pendingIdeDirAtom,
  pendingPlanningDirAtom,
  pendingTerminalDirAtom,
} from '../store/atoms'
import { btnPrimary, useToast } from './ui'
import { WorkFolderPopup } from './WorkFolderPopup'

/**
 * Cartella di lavoro della barra laterale: la imposta in IDE, Claude, Git, Planning e Terminale.
 * Il clic apre un popup con le cartelle già aperte e «Sfoglia…» per sceglierne una nuova.
 */
export function WorkFolderButton({ collapsed }: { collapsed: boolean }) {
  const [folder, setFolder] = useState(readWorkFolder)
  const [recent, setRecent] = useState(readRecentFolders)
  const [open, setOpen] = useState(false)
  const toast = useToast()
  const setIde = useSetAtom(pendingIdeDirAtom)
  const setClaude = useSetAtom(pendingClaudeFolderAtom)
  const setGit = useSetAtom(pendingGitDirAtom)
  const setPlanning = useSetAtom(pendingPlanningDirAtom)
  const setTerminal = useSetAtom(pendingTerminalDirAtom)

  const apply = (dir: string) => {
    writeWorkFolder(dir)
    const next = addRecentFolder(readRecentFolders(), dir)
    writeRecentFolders(next)
    setRecent(next)
    setFolder(dir)
    setIde(dir)
    setClaude(dir)
    setGit(dir)
    setPlanning(dir)
    setTerminal(dir)
    setOpen(false)
  }

  const browse = async () => {
    try {
      const dir = await window.desktop.ide.pickFolder()
      if (dir) apply(dir)
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const remove = (dir: string) => {
    const next = removeRecentFolder(recent, dir)
    writeRecentFolders(next)
    setRecent(next)
  }

  const title = folder
    ? `Cartella di lavoro: ${folder} (clic per cambiarla)`
    : 'Scegli la cartella di lavoro: IDE, Claude, Git e Planning la useranno'

  const popup = open && (
    <WorkFolderPopup
      current={folder}
      recent={recent}
      onPick={apply}
      onBrowse={() => void browse()}
      onRemove={remove}
      onClose={() => setOpen(false)}
    />
  )

  if (collapsed) {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          title={title}
          aria-label={title}
          className={`${btnPrimary} mx-auto mb-2 px-2`}
        >
          <FolderOpen size={16} />
        </button>
        {popup}
      </>
    )
  }
  return (
    <div className="mx-2 mb-2">
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={title}
        aria-label="Cartella di lavoro"
        className={`${btnPrimary} w-full min-w-0 justify-start`}
      >
        <FolderOpen size={14} className="shrink-0" />
        <span className="min-w-0 truncate">Cartella di lavoro</span>
      </button>
      {/* Mostra quale cartella è aperta: il nome nel badge colorato, il percorso completo nel suggerimento. */}
      <div className="mt-1.5 min-w-0">
        {folder ? (
          <span
            className="inline-flex max-w-full items-center border border-emerald-500/60 bg-emerald-500/15 px-1.5 py-0.5 font-medium text-emerald-200 text-xs"
            title={folder}
          >
            <span className="truncate">{folderName(folder)}</span>
          </span>
        ) : (
          <span className="text-slate-500 text-xs">Nessuna cartella scelta</span>
        )}
      </div>
      {popup}
    </div>
  )
}
