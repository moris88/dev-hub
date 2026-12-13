import { newTask } from '@shared/factories'
import { issueBranchName } from '@shared/git-issue-link'
import type { GithubIssue } from '@shared/github'
import type { Task } from '@shared/types'
import { useSetAtom } from 'jotai'
import { useState } from 'react'
import { useToast } from '../../components/ui'
import { newTaskDraftAtom, viewAtom } from '../../store/atoms'
import { useWork } from '../../store/work'
import { cleanError } from './HistoryTab'

/**
 * Crea (o riusa) il ramo `fix/issue-N-…`, attivalo e apri il form del task
 * con l'issue già collegata: il task si salva solo quando lo conferma l'utente.
 */
export function useIssueFix(repoId: string, issue: GithubIssue) {
  const toast = useToast()
  const { tasks } = useWork()
  const setDraft = useSetAtom(newTaskDraftAtom)
  const setView = useSetAtom(viewAtom)
  const [busy, setBusy] = useState(false)
  const linked: Task | null =
    tasks.find(
      (t) => !t.deletedAt && t.githubIssue?.repoId === repoId && t.githubIssue.number === issue.number,
    ) ?? null

  const start = async () => {
    setBusy(true)
    try {
      const name = issueBranchName(issue.number, issue.title)
      const branches = await window.desktop.git.branch.list(repoId)
      if (branches.some((b) => !b.remote && b.name === name)) {
        await window.desktop.git.branch.switch(repoId, {
          name,
          stash: false,
          reapply: false,
        })
      } else {
        await window.desktop.git.branch.create(repoId, {
          name,
          from: '',
          switchTo: true,
        })
      }
      setDraft(
        newTask({
          title: `Correggi #${issue.number}: ${issue.title}`,
          description: issue.url,
          githubIssue: {
            repoId,
            number: issue.number,
            title: issue.title,
            url: issue.url,
          },
        }),
      )
      setView('work')
      toast('success', `Ramo «${name}» attivo: completa il task collegato all’issue.`)
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  return { linked, busy, start }
}
