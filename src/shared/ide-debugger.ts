/** Risultato dell'inserimento: testo nuovo e posizione del cursore dopo l'inserimento. */
export type DebuggerInsert = { content: string; caret: number }

/** Riga di log per il debug veloce: si inserisce con il pulsante «Log» dell'IDE. */
export const DEBUG_LOG_LINE = "console.log('[DEBUG]')"

/**
 * Inserisce `line` su una riga propria sopra la riga del cursore, con la stessa indentazione.
 * Il cursore resta sulla stessa parola di prima (si sposta di quanto è stato aggiunto).
 */
export function insertLineAt(content: string, caret: number, line: string): DebuggerInsert {
  const pos = Math.min(Math.max(0, caret), content.length)
  const lineStart = content.slice(0, pos).lastIndexOf('\n') + 1
  const indent = /^[ \t]*/.exec(content.slice(lineStart))?.[0] ?? ''
  const text = `${indent}${line}\n`
  return {
    content: content.slice(0, lineStart) + text + content.slice(lineStart),
    caret: pos + text.length,
  }
}

/** Inserisce `debugger` sopra la riga del cursore. */
export function insertDebuggerAt(content: string, caret: number): DebuggerInsert {
  return insertLineAt(content, caret, 'debugger')
}

/** Inserisce `console.log('[DEBUG]')` sopra la riga del cursore. */
export function insertDebugLogAt(content: string, caret: number): DebuggerInsert {
  return insertLineAt(content, caret, DEBUG_LOG_LINE)
}
