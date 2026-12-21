import { HELP_APPS } from './helpSectionsApps'
import { HELP_START } from './helpSectionsStart'

/** Voce di aiuto: titolo breve e uno o più paragrafi. */
export interface HelpItem {
  title: string
  body: string[]
}

/** Categoria di una sezione (es. «Uso quotidiano», «Impostazioni»). */
export interface HelpCategory {
  title: string
  items: HelpItem[]
}

/** Sezione dell'app: una per voce della barra laterale, più «Primi passi». */
export interface HelpSection {
  id: HelpSectionId
  title: string
  summary: string
  categories: HelpCategory[]
}

/** Sezioni documentate, nell'ordine in cui compaiono nella guida. Ogni id è una vista dell'app. */
export const HELP_SECTION_IDS = [
  'start',
  'chat',
  'dashboard',
  'board',
  'estimates',
  'work',
  'planner',
  'alarms',
  'meetings',
  'diagrams',
  'notes',
  'email',
  'docs',
  'git',
  'claude',
  'ide',
  'terminal',
  'browser',
  'planning',
  'backup',
  'tools',
  'settings',
] as const

export type HelpSectionId = (typeof HELP_SECTION_IDS)[number]

const ALL_SECTIONS: HelpSection[] = [...HELP_START, ...HELP_APPS]

/** Sezioni nell'ordine di HELP_SECTION_IDS (quello della barra laterale). */
export const HELP_SECTIONS: HelpSection[] = HELP_SECTION_IDS.flatMap((id) => {
  const section = ALL_SECTIONS.find((s) => s.id === id)
  return section ? [section] : []
})

/** Sezione della guida per id, o undefined se non esiste. */
export function helpSectionById(id: string): HelpSection | undefined {
  return HELP_SECTIONS.find((s) => s.id === id)
}
