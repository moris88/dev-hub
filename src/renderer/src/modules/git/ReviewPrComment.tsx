import type { GithubPull } from '@shared/github'
import { GitPullRequest } from 'lucide-react'
import { useState } from 'react'
import { btnPrimary, btnSecondary, Modal, useToast } from '../../components/ui'
import { cleanError } from './HistoryTab'

/** Limite di GitHub per il testo di un commento, con margine. */
const MAX_COMMENT_CHARS = 60_000

/**
 * Pubblica il report della revisione come commento generale sulla PR del ramo corrente.
 * Prima trova la PR (se non c'è, lo dice e non invia nulla), poi mostra il testo esatto e chiede conferma.
 */
export function ReviewPrComment({ repoId, markdown }: { repoId: string; markdown: string }) {
  const toast = useToast()
  const [busy, setBusy] = useState<'find' | 'send' | null>(null)
  const [error, setError] = useState('')
  const [pull, setPull] = useState<GithubPull | null>(null)
  const tooLong = markdown.length > MAX_COMMENT_CHARS

  const find = async () => {
    setBusy('find')
    setError('')
    try {
      const found = await window.desktop.git.github.pulls.forBranch(repoId)
      if (found) setPull(found)
      else setError('Il ramo corrente non ha una pull request aperta: nessun commento è stato inviato.')
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(null)
    }
  }

  const send = async () => {
    if (!pull) return
    setBusy('send')
    setError('')
    try {
      await window.desktop.git.github.issues.comment(repoId, pull.number, markdown)
      setPull(null)
      toast('success', `Commento pubblicato sulla PR #${pull.number}.`)
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <section aria-label="Commento sulla pull request" className="space-y-2 border-slate-800 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-slate-500 text-xs">
          Pubblica il report completo come commento generale sulla pull request del ramo corrente.
        </p>
        <button type="button" className={btnSecondary} disabled={busy !== null} onClick={() => void find()}>
          <GitPullRequest size={14} /> {busy === 'find' ? 'Cerco la PR…' : 'Commenta sulla PR'}
        </button>
      </div>
      {error && !pull && (
        <p role="alert" className="border border-red-400/50 bg-red-950/30 px-3 py-2 text-red-200 text-sm">
          {error}
        </p>
      )}
      {pull && (
        <Modal
          title={`Commenta la PR #${pull.number}`}
          wide
          onClose={() => setPull(null)}
          footer={
            <>
              <button type="button" className={btnSecondary} onClick={() => setPull(null)}>
                Annulla
              </button>
              <button
                type="button"
                className={btnPrimary}
                disabled={busy !== null || tooLong}
                onClick={() => void send()}
              >
                {busy === 'send' ? 'Pubblico…' : 'Pubblica commento'}
              </button>
            </>
          }
        >
          <div className="space-y-3 text-sm">
            <p className="text-slate-300">
              Il commento sarà pubblico sulla PR «{pull.title}». Ecco il testo esatto:
            </p>
            <pre className="max-h-96 overflow-auto whitespace-pre-wrap border border-slate-800 bg-slate-950 p-3 font-mono text-slate-300 text-xs">
              {markdown}
            </pre>
            {tooLong && (
              <p role="alert" className="text-amber-200 text-xs">
                Il report supera il limite di GitHub per un commento: copialo come Markdown e pubblicalo a
                mano.
              </p>
            )}
            {error && (
              <p role="alert" className="text-red-200 text-xs">
                {error}
              </p>
            )}
          </div>
        </Modal>
      )}
    </section>
  )
}
