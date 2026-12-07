import { DEFAULT_SIGNATURE_HTML } from '@shared/email/signature'

/** Preferenze della sezione Email, valide per questo computer (localStorage). */
export interface EmailPrefs {
  /** Istruzioni aggiuntive inviate all'AI a ogni generazione (firma, stile, regole fisse). */
  extraPrompt: string
  /** Termini da evitare, separati da virgola: i controlli segnalano se compaiono nel testo. */
  forbiddenTerms: string
  /** Firma HTML aggiunta alle email inviate (non va mai all'AI). */
  signatureHtml: string
  /** Casella mostrata per prima in Posta (vuota = la prima della lista). */
  defaultMailAccountId: string
  /** Aggiornamento automatico della posta, in minuti (0 = disattivato). */
  autoRefreshMinutes: number
  /** Notifica di Windows quando arrivano nuove email. */
  notifyNewMail: boolean
}

const KEY = 'devhub.emailPrefs'
/** Intervalli ammessi per l'aggiornamento automatico (minuti, 0 = off). */
export const AUTO_REFRESH_OPTIONS = [0, 5, 10, 15, 30, 60]
const EMPTY: EmailPrefs = {
  extraPrompt: '',
  forbiddenTerms: '',
  signatureHtml: DEFAULT_SIGNATURE_HTML,
  defaultMailAccountId: '',
  autoRefreshMinutes: 0,
  notifyNewMail: true,
}

export function loadEmailPrefs(): EmailPrefs {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<EmailPrefs>
    return {
      extraPrompt: typeof raw.extraPrompt === 'string' ? raw.extraPrompt : '',
      forbiddenTerms: typeof raw.forbiddenTerms === 'string' ? raw.forbiddenTerms : '',
      signatureHtml: typeof raw.signatureHtml === 'string' ? raw.signatureHtml : DEFAULT_SIGNATURE_HTML,
      defaultMailAccountId: typeof raw.defaultMailAccountId === 'string' ? raw.defaultMailAccountId : '',
      autoRefreshMinutes: AUTO_REFRESH_OPTIONS.includes(Number(raw.autoRefreshMinutes))
        ? Number(raw.autoRefreshMinutes)
        : 0,
      notifyNewMail: typeof raw.notifyNewMail === 'boolean' ? raw.notifyNewMail : true,
    }
  } catch {
    return EMPTY
  }
}

export function saveEmailPrefs(prefs: EmailPrefs): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    /* archivio non disponibile: le preferenze valgono solo per questa sessione */
  }
}

export const parseTerms = (raw: string): string[] =>
  raw
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
