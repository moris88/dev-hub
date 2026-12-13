/** Nomi dei rami con prefisso di tipo (come i Conventional Commits). Codice puro. */

/** Prefissi ammessi per i nuovi rami; il trattino è aggiunto al momento della composizione. */
export const BRANCH_PREFIXES = ['feat', 'fix', 'patch', 'docs', 'chore'] as const

export type BranchPrefix = (typeof BRANCH_PREFIXES)[number]

/** Solo lettere ASCII, cifre, «-» e «_»: niente spazi, accenti o altri simboli. */
const SLUG_PATTERN = /^[A-Za-z0-9_-]+$/

/** Errore sulla parte del nome scritta dall'utente (dopo il prefisso), o null se è valida. */
export function validateBranchSlug(slug: string): string | null {
  if (!slug) return 'Indica il nome del ramo.'
  if (!SLUG_PATTERN.test(slug)) return 'Usa solo lettere senza accenti, numeri, «-» o «_» (niente spazi).'
  return null
}

/** Nome completo del ramo, per esempio feat-login. */
export function composeBranchName(prefix: BranchPrefix, slug: string): string {
  return `${prefix}-${slug}`
}
