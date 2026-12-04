import type { RepoReadme } from '@shared/git'
import { useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { btnSecondary, Modal } from '../../components/ui'
import { cleanError } from './HistoryTab'

/** README della repo in sola lettura. Le immagini non si caricano (percorsi relativi e rete): resta il testo alternativo. */
export function ReadmeModal({
  repoId,
  repoName,
  onClose,
}: {
  repoId: string
  repoName: string
  onClose: () => void
}) {
  const [readme, setReadme] = useState<RepoReadme | null | undefined>(undefined)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    window.desktop.git.repos
      .readme(repoId)
      .then((r) => live && setReadme(r))
      .catch((e) => live && setError(cleanError(e)))
    return () => {
      live = false
    }
  }, [repoId])

  return (
    <Modal
      title={readme ? `${repoName} — ${readme.name}` : `${repoName} — README`}
      onClose={onClose}
      wide
      footer={
        <button type="button" className={btnSecondary} onClick={onClose}>
          Chiudi
        </button>
      }
    >
      {error ? (
        <p role="alert" className="text-red-300 text-sm">
          {error}
        </p>
      ) : readme === undefined ? (
        <p className="text-slate-500 text-sm">Leggo il README…</p>
      ) : readme === null ? (
        <p className="text-slate-400 text-sm">Questa repo non ha un README nella cartella principale.</p>
      ) : (
        <div className="max-h-[65vh] overflow-y-auto pr-1">
          {readme.truncated && (
            <p className="mb-2 text-amber-300 text-xs">
              Il file è molto grande: mostro solo la parte iniziale.
            </p>
          )}
          {readme.markdown ? (
            <div className="md">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  img: ({ alt }) => (alt ? <span className="text-slate-500">[{alt}]</span> : null),
                }}
              >
                {readme.content}
              </ReactMarkdown>
            </div>
          ) : (
            <pre className="whitespace-pre-wrap font-mono text-slate-300 text-xs">{readme.content}</pre>
          )}
        </div>
      )}
    </Modal>
  )
}
