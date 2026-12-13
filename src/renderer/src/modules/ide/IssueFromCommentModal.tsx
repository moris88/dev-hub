import type { GitRepo } from '@shared/git'
import { repoForFolder } from '@shared/git'
import { type CommentItem, commentIssueBody, commentIssueTitle } from '@shared/ide-comments'
import { CircleDot, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { btnPrimary, btnSecondary, field, Modal, useToast } from '../../components/ui'

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/** Popup per aprire una issue GitHub dal commento: titolo e corpo sono proposti e modificabili. */
export function IssueFromCommentModal({
  root,
  item,
  onClose,
}: {
  root: string
  item: CommentItem
  onClose: () => void
}) {
  const toast = useToast()
  const [repo, setRepo] = useState<GitRepo | null | undefined>(undefined)
  const [title, setTitle] = useState(() => commentIssueTitle(item))
  const [body, setBody] = useState(() => commentIssueBody(item))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    window.desktop.git.repos
      .list()
      .then((repos) => setRepo(repoForFolder(repos, root)))
      .catch((e: unknown) => {
        setRepo(null)
        setError(cleanError(e))
      })
  }, [root])

  const create = async () => {
    if (!repo) return
    setBusy(true)
    setError('')
    try {
      const issue = await window.desktop.git.github.issues.create(repo.id, {
        title: title.trim(),
        body,
        labels: [],
        assignees: [],
        milestone: null,
      })
      toast('success', `Issue #${issue.number} creata su GitHub.`)
      onClose()
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={`Apri issue da «${item.tag}» · ${item.path}:${item.line}`}
      wide
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={!repo || !title.trim() || busy}
            onClick={() => void create()}
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <CircleDot size={14} />} Crea issue su
            GitHub
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {repo === undefined && <p className="text-slate-400 text-sm">Cerco la repo Git…</p>}
        {repo === null && (
          <p role="alert" className="text-amber-300 text-sm">
            Questa cartella non è una repo Git collegata: aggiungila dalla sezione Git per aprire issue.
          </p>
        )}
        {repo && (
          <p className="text-slate-400 text-xs">
            Repo: <span className="font-mono text-slate-300">{repo.name}</span>
          </p>
        )}
        <label className="block space-y-1.5">
          <span className="font-medium text-sm">Titolo</span>
          <input className={field} value={title} maxLength={256} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="block space-y-1.5">
          <span className="font-medium text-sm">Descrizione</span>
          <textarea
            rows={8}
            className={`${field} font-mono text-xs`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="text-red-300 text-sm">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
