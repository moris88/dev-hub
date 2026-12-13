import type { GithubIssue } from '@shared/github'
import { GitBranch } from 'lucide-react'
import { btnSecondary } from '../../components/ui'
import { useIssueFix } from './useIssueFix'

/** Pulsante della scheda Issue: crea il ramo di correzione e il task collegato (solo issue aperte). */
export function IssueFixButton({ repoId, issue }: { repoId: string; issue: GithubIssue }) {
  const { linked, busy, start } = useIssueFix(repoId, issue)
  if (issue.state !== 'open') return null
  return (
    <button
      type="button"
      className={btnSecondary}
      disabled={busy || linked !== null}
      title={linked ? `Task già collegato: ${linked.title}` : undefined}
      onClick={() => void start()}
    >
      <GitBranch size={14} /> {linked ? 'Task già collegato' : busy ? 'Creo…' : 'Crea ramo e task'}
    </button>
  )
}
