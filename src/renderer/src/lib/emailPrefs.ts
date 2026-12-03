/** Preferenze della sezione Email, valide per questo computer (localStorage). */
export interface EmailPrefs {
  /** Istruzioni aggiuntive inviate all'AI a ogni generazione (firma, stile, regole fisse). */
  extraPrompt: string
  /** Termini da evitare, separati da virgola: i controlli segnalano se compaiono nel testo. */
  forbiddenTerms: string
}

const KEY = 'devhub.emailPrefs'
const EMPTY: EmailPrefs = { extraPrompt: '', forbiddenTerms: '' }

export function loadEmailPrefs(): EmailPrefs {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<EmailPrefs>
    return {
      extraPrompt: typeof raw.extraPrompt === 'string' ? raw.extraPrompt : '',
      forbiddenTerms: typeof raw.forbiddenTerms === 'string' ? raw.forbiddenTerms : '',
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
