/** Da una richiesta in linguaggio naturale a SQL o a codice JavaScript: prompt, tool e lettura. Codice puro. */

export const TEXT_PROMPT_MAX = 4_000
export const CODE_CONTEXT_MAX = 30_000

export type SqlDialect = 'sqlite' | 'postgres' | 'mysql' | 'mssql'

const DIALECT_LABEL: Record<SqlDialect, string> = {
  sqlite: 'SQLite',
  postgres: 'PostgreSQL',
  mysql: 'MySQL',
  mssql: 'SQL Server (T-SQL)',
}

export const SQL_SYSTEM = `Converti la richiesta dell'utente in UNA sola istruzione SQL valida per il dialetto indicato.
Usa solo tabelle e colonne dello schema fornito; se lo schema non basta, scrivi la query più ragionevole e dillo nelle note.
Preferisci query di lettura; per elenchi aggiungi un limite di righe sensato. Nessun testo fuori dal campo sql (al massimo un commento -- in testa).`

export const CODE_SYSTEM = `Scrivi codice JavaScript per Node.js (versione recente) che fa ciò che chiede l'utente: verrà eseguito come script a sé.
Usa solo moduli integrati di Node (node:fs, node:path, fetch globale…), niente pacchetti npm. Stampa i risultati con console.log.
Se c'è già del codice e la richiesta lo modifica, restituisci il file completo aggiornato. Commenti brevi in italiano solo dove servono.`

const notesProp = {
  type: 'array',
  items: { type: 'string' },
  description: 'Note brevi in italiano (ipotesi fatte, cosa controllare).',
}

export const SQL_TOOL = {
  name: 'submit_sql',
  description: "Restituisci l'istruzione SQL e le note.",
  input_schema: {
    type: 'object' as const,
    properties: { sql: { type: 'string', description: "Un'unica istruzione SQL." }, notes: notesProp },
    required: ['sql', 'notes'],
  },
}

export const CODE_TOOL = {
  name: 'submit_code',
  description: 'Restituisci il codice completo e le note.',
  input_schema: {
    type: 'object' as const,
    properties: { code: { type: 'string', description: 'Il codice JavaScript completo.' }, notes: notesProp },
    required: ['code', 'notes'],
  },
}

export interface GeneratedCode {
  text: string
  notes: string[]
}

export function sqlPrompt(input: {
  prompt: string
  dialect: SqlDialect
  schema: { name: string; columns: { name: string; type: string }[] }[]
}): string {
  const tables = input.schema
    .slice(0, 200)
    .map(
      (t) =>
        `- ${t.name}(${t.columns
          .slice(0, 80)
          .map((c) => `${c.name} ${c.type}`.trim())
          .join(', ')})`,
    )
    .join('\n')
  return `Dialetto: ${DIALECT_LABEL[input.dialect]}\n\nSchema:\n${tables || '(schema non disponibile)'}\n\nRichiesta: ${input.prompt}`
}

export const codePrompt = (input: { prompt: string; current: string }): string =>
  `${input.current.trim() ? `Codice attuale:\n\`\`\`js\n${input.current.slice(0, CODE_CONTEXT_MAX)}\n\`\`\`\n\n` : ''}Richiesta: ${input.prompt}`

const unfence = (s: string) => /^\s*```[a-zA-Z]*\n([\s\S]*?)\n```\s*$/.exec(s)?.[1] ?? s

/** Legge la risposta del tool (`sql` o `code`), toglie un eventuale blocco ``` e scarta le note non valide. */
export function parseGenerated(raw: unknown, field: 'sql' | 'code'): GeneratedCode {
  const o = (raw ?? {}) as Record<string, unknown>
  const text = unfence(typeof o[field] === 'string' ? (o[field] as string) : '').trim()
  if (!text) throw new Error('L’AI non ha restituito niente: riformula la richiesta.')
  const notes = (Array.isArray(o.notes) ? o.notes : [])
    .filter((n): n is string => typeof n === 'string' && n.trim() !== '')
    .map((n) => n.trim().slice(0, 400))
    .slice(0, 6)
  return { text, notes }
}

export const isSqlDialect = (v: unknown): v is SqlDialect =>
  v === 'sqlite' || v === 'postgres' || v === 'mysql' || v === 'mssql'
