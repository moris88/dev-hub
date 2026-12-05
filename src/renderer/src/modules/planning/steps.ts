import type { DocName, GenerateKind, PlanningFolderInfo, PlanningSession } from '@shared/planning/types'
import type { Flushers } from './DraftEditor'

/** Ciò che i passi con l'AI possono chiedere alla sezione. */
export interface StepActions {
  session: PlanningSession
  info: PlanningFolderInfo
  busy: boolean
  flushers: Flushers
  generate: (kind: GenerateKind, instruction: string) => void
  saveDraft: (name: DocName, content: string) => Promise<unknown>
  saveAnswers: (answers: { id: string; answer: string }[]) => Promise<unknown>
  adopt: (name: DocName) => void
  /** Scrive il file nella cartella (chiedendo conferma se ce n'è già uno diverso). */
  approve: (name: DocName, commit: () => Promise<void>) => void
  proceed: () => void
}
