import { docProblems } from '@shared/planning/docs'
import type { DocName } from '@shared/planning/types'
import { type ReactNode, useEffect } from 'react'
import { useToast } from '../../components/ui'
import { useAutosave } from '../../lib/useAutosave'
import { cleanError } from '../git/HistoryTab'
import { MarkdownPane } from './MarkdownPane'

/** Salvataggi in sospeso da completare prima di uscire dal planning. */
export type Flushers = Set<() => Promise<void>>

/** Una bozza modificabile, salvata mentre si scrive nella sessione (non ancora nel file). */
export function DraftEditor({
  id,
  name,
  content,
  flushers,
  onSave,
  loose,
  actions,
}: {
  id: string
  name: DocName
  content: string
  flushers: Flushers
  onSave: (content: string) => Promise<unknown>
  /** Aggiornamento di un file esistente: la sua struttura non si impone. */
  loose?: boolean
  /** `commit` salva ciò che si vede: va chiamato prima di approvare o rigenerare. */
  actions: (state: { problems: string[]; commit: () => Promise<void> }) => ReactNode
}) {
  const toast = useToast()
  const { local, update, flush } = useAutosave(
    { id: `${id}-${name}`, content },
    (item) => onSave(item.content),
    (e) => toast('error', cleanError(e)),
  )
  useEffect(() => {
    flushers.add(flush)
    return () => {
      flushers.delete(flush)
    }
  }, [flushers, flush])
  const problems = loose
    ? local.content.trim()
      ? []
      : ['Il documento è vuoto.']
    : docProblems(name, local.content)
  const commit = async () => {
    await flush()
    await onSave(local.content)
  }
  return (
    <div className="space-y-3">
      <MarkdownPane file={`${name}.md`} value={local.content} onChange={(v) => update({ content: v })} />
      {problems.length > 0 && (
        <ul role="alert" className="list-disc pl-5 text-amber-300 text-xs">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {actions({ problems, commit })}
    </div>
  )
}
