import type { UsageSite } from './git-audit'

/** Quanto è impegnativo un aggiornamento, secondo l’AI. */
export const EFFORTS = ['banale', 'facile', 'medio', 'impegnativo'] as const
export type UpdateEffort = (typeof EFFORTS)[number]

export interface UpdateAssessment {
  effort: UpdateEffort
  /** Stima in parole («circa 30 minuti», «mezza giornata»…). */
  estimate: string
  /** Cosa potrebbe rompersi o cambiare nella repo. */
  risks: string[]
  /** Passi suggeriti per aggiornare e verificare. */
  steps: string[]
  /** Dubbi e punti da verificare a mano. */
  notes: string
}

export const UPDATE_SYSTEM =
  'Sei un senior engineer che valuta l’aggiornamento di una dipendenza npm. ' +
  'Usa solo ciò che sai con sicurezza sui cambiamenti incompatibili tra le due versioni e dichiara chiaramente quando non sei sicuro: ' +
  'non inventare API o opzioni. Riferisciti solo ai punti d’uso che ti vengono mostrati, con file e riga. ' +
  'Non puoi eseguire comandi né leggere le note di rilascio: indica all’utente di verificarle. Usa lo strumento fornito.'

export const UPDATE_TOOL = {
  name: 'submit_update_assessment',
  description: 'Consegna la valutazione dell’aggiornamento: impegno, rischi e passi.',
  input_schema: {
    type: 'object' as const,
    properties: {
      effort: { type: 'string', enum: [...EFFORTS], description: 'Impegno stimato' },
      estimate: { type: 'string', description: 'Stima del tempo in parole' },
      risks: { type: 'array', items: { type: 'string' }, description: 'Cosa potrebbe causare alla repo' },
      steps: { type: 'array', items: { type: 'string' }, description: 'Passi per aggiornare e verificare' },
      notes: { type: 'string', description: 'Dubbi e punti da verificare a mano' },
    },
    required: ['effort', 'estimate', 'risks', 'steps'],
  },
}

export function buildUpdatePrompt(i: {
  name: string
  current: string | null
  wanted: string | null
  latest: string
  section: string | null
  pm: string
  usages: UsageSite[]
  language: 'it' | 'en'
}): string {
  const lang = i.language === 'it' ? 'italiano' : 'inglese'
  const jump = i.current ? `da ${i.current} a ${i.latest}` : `fino a ${i.latest}`
  return [
    `Valutazione in ${lang} dell’aggiornamento di «${i.name}» ${jump} (gestore: ${i.pm}, sezione: ${i.section ?? 'non nota'}).`,
    `Versione massima compatibile col range attuale: ${i.wanted ?? 'non nota'}. Se l’ultima è oltre, è un salto che può rompere l’API.`,
    'Indica l’impegno, una stima del tempo, cosa potrebbe causare alla repo, i passi per aggiornare e verificare, e i dubbi.',
    i.usages.length
      ? `\nPunti d’uso nel progetto (${i.usages.length}):\n${i.usages.map((u) => `${u.path}:${u.line}: ${u.text}`).join('\n')}`
      : '\nNon ho trovato punti d’uso diretti nel codice: l’impatto dipende da come la dipendenza viene usata altrove.',
  ].join('\n')
}

const MAX_LIST = 12
const MAX_ITEM = 300

const strings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.trim().slice(0, MAX_ITEM))
        .filter(Boolean)
        .slice(0, MAX_LIST)
    : []

export function parseUpdateAssessment(raw: unknown): UpdateAssessment {
  const o = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const estimate = typeof o.estimate === 'string' ? o.estimate.trim().slice(0, 120) : ''
  if (!estimate) throw new Error('L’AI non ha restituito una stima: riprova.')
  const effort = EFFORTS.find((e) => e === o.effort) ?? 'medio'
  return {
    effort,
    estimate,
    risks: strings(o.risks),
    steps: strings(o.steps),
    notes: typeof o.notes === 'string' ? o.notes.trim().slice(0, 1000) : '',
  }
}
