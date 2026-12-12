/** Sezioni della repo nella vista Git: gruppi, nomi e parole per la ricerca. Puro e testato. */

export type GitSection =
  | 'changes'
  | 'history'
  | 'branches'
  | 'merge'
  | 'stash'
  | 'rebase'
  | 'release'
  | 'pulls'
  | 'issues'
  | 'actions'
  | 'review'
  | 'packages'
  | 'env'
  | 'ignore'
  | 'audit'

export interface GitSectionInfo {
  id: GitSection
  label: string
  /** Cosa c'è dentro, mostrato sotto il nome quando si cerca. */
  hint: string
  /** Altre parole con cui trovarla. */
  keywords: string[]
}

export interface GitSectionGroup {
  title: string
  sections: GitSectionInfo[]
}

export const GIT_SECTION_GROUPS: GitSectionGroup[] = [
  {
    title: 'Lavoro',
    sections: [
      {
        id: 'changes',
        label: 'Modifiche',
        hint: 'Stage, diff e commit',
        keywords: ['commit', 'diff', 'stage', 'file', 'status', 'messaggio'],
      },
      {
        id: 'history',
        label: 'Cronologia',
        hint: 'Commit, grafo e dettagli',
        keywords: ['log', 'grafo', 'commit', 'cherry-pick', 'revert', 'storia'],
      },
      {
        id: 'branches',
        label: 'Rami',
        hint: 'Crea, passa, unisci, elimina',
        keywords: ['branch', 'merge', 'checkout', 'switch', 'unisci'],
      },
      {
        id: 'merge',
        label: 'Merge locale',
        hint: 'Unisci un ramo e pubblica solo la destinazione, senza PR',
        keywords: ['merge', 'unisci', 'integra', 'senza pr', 'pull request', 'locale', 'push'],
      },
      {
        id: 'stash',
        label: 'Stash',
        hint: 'Modifiche accantonate',
        keywords: ['accantona', 'salva', 'riapplica'],
      },
      {
        id: 'rebase',
        label: 'Rebase',
        hint: 'Riordina e unisci commit',
        keywords: ['squash', 'riscrivi', 'interattivo', 'fixup'],
      },
      {
        id: 'review',
        label: 'Revisione AI',
        hint: 'Bug, sicurezza e consigli',
        keywords: ['ai', 'review', 'controllo', 'sicurezza', 'codice'],
      },
    ],
  },
  {
    title: 'Rilascio e GitHub',
    sections: [
      {
        id: 'release',
        label: 'Release',
        hint: 'Tag, changelog e release GitHub',
        keywords: ['tag', 'versione', 'changelog', 'pubblica'],
      },
      {
        id: 'pulls',
        label: 'Pull request',
        hint: 'Elenco, creazione e revisione',
        keywords: ['pr', 'github', 'review', 'merge request'],
      },
      {
        id: 'issues',
        label: 'Issue',
        hint: 'Segnalazioni su GitHub',
        keywords: ['bug', 'github', 'ticket', 'segnalazione'],
      },
      {
        id: 'actions',
        label: 'Actions',
        hint: 'Workflow ed esecuzioni CI',
        keywords: ['ci', 'workflow', 'github', 'build', 'pipeline', 'yaml'],
      },
    ],
  },
  {
    title: 'Progetto',
    sections: [
      {
        id: 'packages',
        label: 'Pacchetti',
        hint: 'Dipendenze e script',
        keywords: ['npm', 'pnpm', 'yarn', 'dipendenze', 'script', 'package.json'],
      },
      {
        id: 'audit',
        label: 'Vulnerabilità',
        hint: 'Audit delle dipendenze',
        keywords: ['audit', 'sicurezza', 'cve', 'npm audit'],
      },
      {
        id: 'env',
        label: 'Environment',
        hint: 'File .env',
        keywords: ['env', 'variabili', 'segreti', 'dotenv'],
      },
      {
        id: 'ignore',
        label: '.gitignore',
        hint: 'File ignorati da git',
        keywords: ['gitignore', 'ignora', 'esclusi'],
      },
    ],
  },
]

export const GIT_SECTIONS: GitSectionInfo[] = GIT_SECTION_GROUPS.flatMap((g) => g.sections)

export const isGitSection = (v: unknown): v is GitSection => GIT_SECTIONS.some((s) => s.id === v)

const fold = (t: string) => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

/**
 * Gruppi con le sole sezioni che corrispondono alla ricerca (tutte le parole, in nome, descrizione
 * o parole chiave, senza badare ad accenti e maiuscole); i gruppi vuoti spariscono.
 */
export function searchSections(query: string): GitSectionGroup[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (!words.length) return GIT_SECTION_GROUPS
  return GIT_SECTION_GROUPS.map((g) => ({
    ...g,
    sections: g.sections.filter((s) => {
      const text = fold([s.label, s.hint, ...s.keywords].join(' '))
      return words.every((w) => text.includes(w))
    }),
  })).filter((g) => g.sections.length > 0)
}
