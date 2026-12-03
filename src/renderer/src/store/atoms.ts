import { DEFAULT_SETTINGS } from '@shared/planner/scheduler'
import type { Estimate, Note, PlannerData, Project, PublicSettings, Sprint, Task } from '@shared/types'
import { DEFAULT_REMINDERS } from '@shared/types'
import { atom } from 'jotai'

export const loadedAtom = atom(false)

export const projectsAtom = atom<Project[]>([])
export const sprintsAtom = atom<Sprint[]>([])
export const tasksAtom = atom<Task[]>([])
export const estimatesAtom = atom<Estimate[]>([])
export const notesAtom = atom<Note[]>([])

export const settingsAtom = atom<PublicSettings>({
  ai: { hasKey: false, model: '' },
  planner: DEFAULT_SETTINGS,
  reminders: DEFAULT_REMINDERS,
  autoUpdate: true,
  retrospectiveAlertWeek: '',
})

/** Calendario: impostazioni del planner + settimane. Persistito come settings.json + calendar/<lunedì>.json. */
export const plannerDataAtom = atom<PlannerData>({
  settings: DEFAULT_SETTINGS,
  weeks: {},
  retrospectiveAlertWeek: '',
})

export type View =
  | 'dashboard'
  | 'estimates'
  | 'work'
  | 'planner'
  | 'notes'
  | 'tools'
  | 'docs'
  | 'settings'
  | 'trash'
export const viewAtom = atom<View>('dashboard')

/** Quando impostato, la vista "work" apre quel task. */
export const focusTaskAtom = atom<string | null>(null)

/** Aperture richieste dalla ricerca globale (le consumano le rispettive viste). */
export const focusNoteAtom = atom<string | null>(null)
export const focusEstimateAtom = atom<string | null>(null)
export const focusProjectAtom = atom<string | null>(null)
export const searchOpenAtom = atom(false)

export interface Toast {
  id: string
  kind: 'info' | 'success' | 'error'
  text: string
}
export const toastsAtom = atom<Toast[]>([])
