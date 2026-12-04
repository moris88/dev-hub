/** Regole di `.gitignore`: elenco, aggiunta e rimozione senza toccare il resto del file. */

export const MAX_GITIGNORE_BYTES = 256 * 1024
export const MAX_IGNORE_LIST = 200

export interface IgnoreRule {
  /** Riga nel file, da 0. */
  line: number
  pattern: string
  /** Inizia con `!`: riammette ciò che una regola precedente escludeva. */
  negated: boolean
}

export interface IgnoreInfo {
  exists: boolean
  content: string
  /** File non tracciati e non ignorati (le cartelle finiscono con `/`). */
  untracked: string[]
  /** File già tracciati che una regola vorrebbe ignorare. */
  trackedIgnored: string[]
}

export interface IgnoreCheck {
  ignored: boolean
  /** File e regola che decidono, se ce n'è una. */
  source: string
  line: number
  pattern: string
}

export const IGNORE_PRESETS: { label: string; patterns: string[] }[] = [
  { label: 'Dipendenze', patterns: ['node_modules/'] },
  { label: 'Build', patterns: ['dist/', 'build/', 'out/', '.next/', '*.tsbuildinfo'] },
  { label: 'File .env', patterns: ['.env', '.env.*', '!.env.example'] },
  { label: 'Log', patterns: ['logs/', '*.log'] },
  { label: 'Test', patterns: ['coverage/'] },
  { label: 'Editor', patterns: ['.vscode/', '.idea/'] },
  { label: 'Sistema', patterns: ['.DS_Store', 'Thumbs.db'] },
]

export function parseIgnore(text: string): IgnoreRule[] {
  return text.split('\n').flatMap((raw, line) => {
    const pattern = raw
      .replace(/^﻿/, '')
      .replace(/\r$/, '')
      .replace(/(?<!\\)\s+$/, '')
    if (!pattern || pattern.startsWith('#')) return []
    return [{ line, pattern, negated: pattern.startsWith('!') }]
  })
}

export function ignorePatternProblem(pattern: string): string {
  const p = pattern.trim()
  if (!p) return 'Scrivi un percorso o un modello.'
  if (p.length > 300) return 'La regola è troppo lunga.'
  if (/[\r\n\0]/.test(p)) return 'Una regola sta su una riga sola.'
  if (p.startsWith('#')) return 'Una riga che inizia con «#» è un commento.'
  return ''
}

/** Aggiunge in fondo le regole che mancano; restituisce il testo invariato se ci sono tutte. */
export function addIgnorePatterns(text: string, patterns: string[]): string {
  const have = new Set(parseIgnore(text).map((r) => r.pattern))
  const missing: string[] = []
  for (const raw of patterns) {
    const problem = ignorePatternProblem(raw)
    if (problem) throw new Error(problem)
    const p = raw.trim()
    if (!have.has(p)) {
      have.add(p)
      missing.push(p)
    }
  }
  if (!missing.length) return text
  const head = text && !text.endsWith('\n') ? `${text}\n` : text
  return `${head}${missing.join('\n')}\n`
}

export function removeIgnoreLine(text: string, line: number): string {
  if (!parseIgnore(text).some((r) => r.line === line)) return text
  const lines = text.split('\n')
  lines.splice(line, 1)
  return lines.join('\n')
}

/** La regola che ignora esattamente quel percorso (dalla radice), caratteri speciali compresi. */
export const pathPattern = (path: string): string =>
  `/${path.replace(/[\\*?[]/g, '\\$&').replace(/ $/, '\\ ')}`
