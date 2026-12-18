import { type GitRepo, tagCounts } from '@shared/git'
import { folderName, removeRecentFolder } from '@shared/work-folder'
import { useAtomValue, useSetAtom } from 'jotai'
import { FolderOpen } from 'lucide-react'
import { useState } from 'react'
import { readRecentFolders, writeRecentFolders } from '../lib/workFolder'
import { cleanError } from '../modules/git/HistoryTab'
import { RepoDetailsModal } from '../modules/git/RepoDetailsModal'
import { projectsAtom } from '../store/atoms'
import { workFolderAtom } from '../store/workFolder'
import { btnPrimary, useToast } from './ui'
import { WorkFolderPopup } from './WorkFolderPopup'

/**
 * Cartella di lavoro della barra laterale: IDE, Claude, Terminale, Git e Planning la usano.
 * Il clic apre un popup con le cartelle già aperte e «Sfoglia…» per sceglierne una nuova.
 */
export function WorkFolderButton({ collapsed }: { collapsed: boolean }) {
  const folder = useAtomValue(workFolderAtom)
  const setFolder = useSetAtom(workFolderAtom)
  const [recent, setRecent] = useState(readRecentFolders)
  const [open, setOpen] = useState(false)
  const [repos, setRepos] = useState<GitRepo[]>([])
  const [editing, setEditing] = useState<GitRepo | null>(null)
  const projects = useAtomValue(projectsAtom)
  const toast = useToast()

  const loadRepos = async () => {
    try {
      setRepos(await window.desktop.git.repos.list())
    } catch {
      setRepos([])
    }
  }
  const openPopup = () => {
    setOpen(true)
    void loadRepos()
  }

  const apply = (dir: string) => {
    setFolder(dir)
    setRecent(readRecentFolders())
    setOpen(false)
  }

  const saveDetails = async (
    repo: GitRepo,
    description: string,
    tags: string[],
    projectId: string | null,
  ) => {
    try {
      await window.desktop.git.repos.update({ ...repo, description, tags, projectId })
      setEditing(null)
      await loadRepos()
    } catch (e) {
      toast('error', cleanError(e))
    }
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
    : 'Scegli la cartella di lavoro: IDE, Claude, Terminale, Git e Planning la useranno'

  const popup = open && (
    <WorkFolderPopup
      current={folder}
      recent={recent}
      repos={repos}
      onPick={apply}
      onBrowse={() => void browse()}
      onRemove={remove}
      onEdit={setEditing}
      onClose={() => setOpen(false)}
    />
  )
  const details = editing && (
    <RepoDetailsModal
      repo={editing}
      known={tagCounts(repos).map((t) => t.tag)}
      projects={projects.filter((p) => !p.deletedAt).map((p) => ({ id: p.id, name: p.name }))}
      onClose={() => setEditing(null)}
      onSave={(description, tags, projectId) => saveDetails(editing, description, tags, projectId)}
    />
  )

  if (collapsed) {
    return (
      <>
        <button
          type="button"
          onClick={openPopup}
          title={title}
          aria-label={title}
          className={`${btnPrimary} mx-auto mb-2 px-2`}
        >
          <FolderOpen size={16} />
        </button>
        {popup}
        {details}
      </>
    )
  }
  return (
    <div className="mx-2 mb-2">
      <button
        type="button"
        onClick={openPopup}
        title={title}
        aria-label="Cartella di lavoro"
        className={`${btnPrimary} w-full min-w-0 justify-start`}
      >
        <FolderOpen size={14} className="shrink-0" />
        <span className="min-w-0 truncate text-xs">Cartella di lavoro</span>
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
      {details}
    </div>
  )
}
