import { EMAIL_PATTERN } from './git'

/** Dove salvare nome ed email: per tutte le repo del computer oppure solo per una. */
export type IdentityScope = 'global' | 'local'

export interface GitIdentity {
  name: string
  email: string
}

export interface IdentityInput extends GitIdentity {
  scope: IdentityScope
}

/** Identità vista da una repo: quella effettiva e da dove viene. */
export interface RepoIdentity {
  global: GitIdentity
  local: GitIdentity
}

export const MAX_IDENTITY_LENGTH = 200

/** Legge l'input dal renderer senza fidarsi della forma. */
export function parseIdentityInput(raw: unknown): IdentityInput {
  const i = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const s = (v: unknown) => (typeof v === 'string' ? v.slice(0, MAX_IDENTITY_LENGTH + 1).trim() : '')
  return { name: s(i.name), email: s(i.email), scope: i.scope === 'local' ? 'local' : 'global' }
}

/** Messaggio d'errore in italiano, oppure null se nome ed email vanno bene. */
export function validateIdentity(input: GitIdentity): string | null {
  if (!input.name) return 'Scrivi il nome da usare nei commit.'
  if (!input.email) return 'Scrivi l’email da usare nei commit.'
  if (input.name.length > MAX_IDENTITY_LENGTH || input.email.length > MAX_IDENTITY_LENGTH)
    return 'Nome o email troppo lunghi.'
  // un a capo o un carattere nullo finirebbero nel file di configurazione di git
  if (/[\r\n\0]/.test(input.name)) return 'Il nome non è valido.'
  if (!EMAIL_PATTERN.test(input.email)) return 'L’email non è valida.'
  return null
}

/** Vero se l'errore di git è «identità sconosciuta» (testo originale di git o quello tradotto dall'app). */
export const isIdentityError = (message: string): boolean =>
  /Author identity unknown|please tell me who you are|unable to auto-detect email|Git non conosce la tua identità/i.test(
    message,
  )
