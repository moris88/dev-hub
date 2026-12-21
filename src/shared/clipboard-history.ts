/** Cronologia degli appunti (puro): ordine, doppioni, limiti, riconoscimento di URL e colori, ricerca. */

/** Tipo di voce: il testo generico, un URL o un colore esadecimale riconosciuti. */
export type ClipKind = 'text' | 'url' | 'color'

export interface ClipEntry {
  id: string
  kind: ClipKind
  text: string
  /** Ultima volta che il testo è stato copiato (ISO). */
  at: string
  pinned: boolean
}

export interface ClipHistory {
  entries: ClipEntry[]
  /** Pausa: gli appunti non vengono registrati finché è attiva. */
  paused: boolean
  /** Non registra i testi che sembrano password. */
  ignorePasswords: boolean
  /** Numero massimo di voci non fissate. */
  max: number
}

/** Valori ammessi per il limite di voci. */
export const CLIP_MAX_OPTIONS = [25, 50, 100, 200] as const
export const CLIP_DEFAULT_MAX = 50
/** Testi più lunghi non vengono registrati (copie di file o pagine intere). */
export const CLIP_MAX_CHARS = 20000

const URL_RE = /^https?:\/\/\S+$/i
const COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i

/** Riconosce il tipo di un testo copiato. */
export function classifyClip(text: string): ClipKind {
  const t = text.trim()
  if (URL_RE.test(t)) return 'url'
  if (COLOR_RE.test(t)) return 'color'
  return 'text'
}

/** Formati riconoscibili di token e chiavi (una sola parola, senza spazi). */
const SECRET_PATTERNS: RegExp[] = [
  /^gh[pousr]_[A-Za-z0-9]{20,}$/, // GitHub: personal, OAuth, server, refresh
  /^github_pat_[A-Za-z0-9_]{20,}$/, // GitHub fine-grained
  /^1000\.[0-9a-f]{20,}\.[0-9a-f]{20,}$/i, // Zoho: token OAuth
  /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/, // JWT
  /^sk-[A-Za-z0-9_-]{20,}$/, // OpenAI, Anthropic (sk-ant-…)
  /^AIza[0-9A-Za-z_-]{35}$/, // Google (Gemini, API key)
  /^hf_[A-Za-z0-9]{30,}$/, // Hugging Face
  /^gsk_[A-Za-z0-9]{20,}$/, // Groq
  /^xai-[A-Za-z0-9]{20,}$/, // xAI
  /^(AKIA|ASIA)[0-9A-Z]{16}$/, // AWS access key
  /^xox[abposr]-[A-Za-z0-9-]{10,}$/, // Slack
  /^(sk|pk|rk)_(live|test)_[A-Za-z0-9]{16,}$/, // Stripe
  /^npm_[A-Za-z0-9]{36}$/, // npm
  /^glpat-[A-Za-z0-9_-]{20}$/, // GitLab
  /^\d{10,}$/, // ID numerici lunghi
]

/** Token casuali: 20-128 caratteri alfanumerici (con - _ + / =), con maiuscole, minuscole e cifre. */
const RANDOM_TOKEN_RE = /^[A-Za-z0-9_\-+/=]{20,128}$/

/**
 * Riconosce i testi che sembrano credenziali: token di GitHub, Zoho, JWT, chiavi di AI e cloud,
 * ID numerici lunghi, token casuali e password. Non è una garanzia: è un filtro prudente.
 */
export function looksLikeSecret(text: string): boolean {
  const t = text.trim()
  if (!t || /\s/.test(t)) return false
  if (SECRET_PATTERNS.some((re) => re.test(t))) return true
  if (RANDOM_TOKEN_RE.test(t) && /[a-z]/.test(t) && /[A-Z]/.test(t) && /\d/.test(t)) return true
  // Password: 8-64 caratteri con minuscole, maiuscole, cifre e simboli.
  return (
    t.length >= 8 &&
    t.length <= 64 &&
    /[a-z]/.test(t) &&
    /[A-Z]/.test(t) &&
    /\d/.test(t) &&
    /[^A-Za-z0-9]/.test(t)
  )
}

export function emptyClipHistory(): ClipHistory {
  return {
    entries: [],
    paused: false,
    ignorePasswords: true,
    max: CLIP_DEFAULT_MAX,
  }
}

const isKind = (v: unknown): v is ClipKind => v === 'text' || v === 'url' || v === 'color'

/** Legge il file salvato: scarta voci malformate, doppioni e l'eccesso oltre il limite. */
export function normalizeClipHistory(raw: unknown): ClipHistory {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const max = CLIP_MAX_OPTIONS.includes(obj.max as (typeof CLIP_MAX_OPTIONS)[number])
    ? (obj.max as number)
    : CLIP_DEFAULT_MAX
  const seen = new Set<string>()
  const entries: ClipEntry[] = []
  if (Array.isArray(obj.entries)) {
    for (const e of obj.entries as unknown[]) {
      if (!e || typeof e !== 'object') continue
      const r = e as Record<string, unknown>
      if (typeof r.id !== 'string' || typeof r.text !== 'string' || typeof r.at !== 'string') continue
      if (seen.has(r.id) || !r.text.trim() || r.text.length > CLIP_MAX_CHARS) continue
      seen.add(r.id)
      entries.push({
        id: r.id,
        kind: isKind(r.kind) ? r.kind : classifyClip(r.text),
        text: r.text,
        at: r.at,
        pinned: r.pinned === true,
      })
    }
  }
  const history: ClipHistory = {
    entries,
    paused: obj.paused === true,
    ignorePasswords: obj.ignorePasswords !== false,
    max,
  }
  return trimClipHistory(history)
}

/** Toglie le voci non fissate più vecchie oltre il limite (le fissate restano sempre). */
export function trimClipHistory(history: ClipHistory): ClipHistory {
  const unpinned = history.entries.filter((e) => !e.pinned)
  if (unpinned.length <= history.max) return history
  const drop = new Set(unpinned.slice(history.max).map((e) => e.id))
  return {
    ...history,
    entries: history.entries.filter((e) => !drop.has(e.id)),
  }
}

/**
 * Registra un testo copiato. Un testo già presente sale in cima (senza duplicarlo).
 * Testi vuoti, troppo lunghi o (se attivo il filtro) password non entrano.
 */
export function addClip(
  history: ClipHistory,
  text: string,
  id: string,
  now: string,
  options: { skipPasswords?: boolean } = {},
): ClipHistory {
  if (!text.trim() || text.length > CLIP_MAX_CHARS) return history
  if (options.skipPasswords && looksLikeSecret(text)) return history
  const existing = history.entries.find((e) => e.text === text)
  const rest = history.entries.filter((e) => e.text !== text)
  const entry: ClipEntry = existing
    ? { ...existing, at: now }
    : { id, kind: classifyClip(text), text, at: now, pinned: false }
  return trimClipHistory({ ...history, entries: [entry, ...rest] })
}

/** Fissa o sblocca una voce. */
export function togglePin(history: ClipHistory, id: string): ClipHistory {
  return {
    ...history,
    entries: history.entries.map((e) => (e.id === id ? { ...e, pinned: !e.pinned } : e)),
  }
}

export function removeClip(history: ClipHistory, id: string): ClipHistory {
  return { ...history, entries: history.entries.filter((e) => e.id !== id) }
}

/** Svuota la cronologia: le voci fissate restano. */
export function clearClips(history: ClipHistory): ClipHistory {
  return { ...history, entries: history.entries.filter((e) => e.pinned) }
}

/** Ricerca nel testo; le voci fissate salgono in cima, poi l'ordine di copia. */
export function filterClips(entries: ClipEntry[], query: string): ClipEntry[] {
  const q = query.trim().toLowerCase()
  const shown = q ? entries.filter((e) => e.text.toLowerCase().includes(q)) : entries
  return [...shown.filter((e) => e.pinned), ...shown.filter((e) => !e.pinned)]
}

/** Anteprima di una voce su una riga, tagliata. */
export function clipPreview(text: string, max = 160): string {
  const one = text.replace(/\s+/g, ' ').trim()
  return one.length > max ? `${one.slice(0, max)}…` : one
}
