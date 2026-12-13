/** Risultato dell'inserimento: testo nuovo e posizione del cursore dopo l'inserimento. */
export type DebuggerInsert = { content: string; caret: number }

/**
 * Inserisce `debugger` su una riga propria sopra la riga del cursore, con la stessa indentazione.
 * Il cursore resta sulla stessa parola di prima (si sposta di quanto è stato aggiunto).
 */
export function insertDebuggerAt(content: string, caret: number): DebuggerInsert {
  const pos = Math.min(Math.max(0, caret), content.length)
  const lineStart = content.slice(0, pos).lastIndexOf('\n') + 1
  const indent = /^[ \t]*/.exec(content.slice(lineStart))?.[0] ?? ''
  const text = `${indent}debugger\n`
  return {
    content: content.slice(0, lineStart) + text + content.slice(lineStart),
    caret: pos + text.length,
  }
}
