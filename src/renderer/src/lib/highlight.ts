import Prism from 'prismjs'

export interface Tok {
  text: string
  /** Classe di colore (`tok-<type>`); null = testo normale. */
  type: string | null
}

/** Oltre questa lunghezza il codice non viene colorato (resta leggibile ma senza costo). */
export const HIGHLIGHT_MAX_CHARS = 120_000

const CONTROL = new Set([
  'if',
  'else',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'default',
  'break',
  'continue',
  'return',
  'throw',
  'try',
  'catch',
  'finally',
  'await',
  'yield',
  'import',
  'export',
  'from',
])
const BUILTIN = new Set([
  'console',
  'process',
  'require',
  'module',
  'exports',
  'globalThis',
  'window',
  'document',
  'Math',
  'JSON',
  'Object',
  'Array',
  'String',
  'Number',
  'Boolean',
  'Date',
  'Promise',
  'Map',
  'Set',
  'RegExp',
  'Error',
  'Buffer',
  'Symbol',
  'URL',
  'fetch',
  'setTimeout',
  'setInterval',
  'clearTimeout',
  'clearInterval',
  'parseInt',
  'parseFloat',
  '__dirname',
  '__filename',
])

/** Tipo Prism → classe colore. */
function classFor(type: string, text: string): string | null {
  switch (type) {
    case 'keyword':
      return CONTROL.has(text) ? 'control' : 'keyword'
    case 'string':
    case 'template-string':
    case 'template-punctuation':
    case 'char':
      return 'string'
    case 'number':
      return 'number'
    case 'boolean':
    case 'constant':
    case 'null':
    case 'nil':
      return 'constant'
    case 'comment':
    case 'hashbang':
      return 'comment'
    case 'function':
    case 'function-variable':
    case 'method':
      return 'function'
    case 'class-name':
    case 'maybe-class-name':
    case 'known-class-name':
      return 'class'
    case 'regex':
    case 'regex-source':
    case 'regex-flags':
      return 'regex'
    case 'operator':
    case 'arrow':
    case 'spread':
      return 'operator'
    case 'punctuation':
    case 'interpolation-punctuation':
      return 'punct'
    case 'property':
    case 'literal-property':
      return 'property'
    case 'parameter':
    case 'variable':
      return 'variable'
    default:
      return null
  }
}

const IDENT = /[A-Za-z_$][\w$]*/g

/** Spezza il testo non riconosciuto da Prism in identificatori (variabili, proprietà, builtin) e resto. */
function splitPlain(text: string, previous: string): Tok[] {
  const out: Tok[] = []
  let last = 0
  let prev = previous
  for (const m of text.matchAll(IDENT)) {
    const start = m.index ?? 0
    if (start > last) {
      out.push({ text: text.slice(last, start), type: null })
      prev = text.slice(last, start)
    }
    const word = m[0]
    const afterDot = prev.trimEnd().endsWith('.')
    const type =
      BUILTIN.has(word) && !afterDot
        ? 'class'
        : afterDot
          ? 'property'
          : /^[A-Z]/.test(word)
            ? 'class'
            : 'variable'
    out.push({ text: word, type })
    last = start + word.length
    prev = word
  }
  if (last < text.length) out.push({ text: text.slice(last), type: null })
  return out
}

type Piece = string | Prism.Token

function flatten(pieces: Piece | Piece[], inherited: string | null, out: Tok[]): void {
  if (Array.isArray(pieces)) {
    for (const p of pieces) flatten(p, inherited, out)
    return
  }
  if (typeof pieces === 'string') {
    if (inherited) out.push({ text: pieces, type: inherited })
    else {
      const prev = out.length ? (out[out.length - 1]?.text ?? '') : ''
      out.push(...splitPlain(pieces, prev))
    }
    return
  }
  const text = Prism.util.type(pieces.content) === 'String' ? (pieces.content as string) : ''
  const own = classFor(pieces.type, text)
  flatten(pieces.content as Piece | Piece[], own ?? inherited, out)
}

/** Colora codice JavaScript in token piatti (nessun HTML: si renderizza come testo). */
export function highlightJs(code: string): Tok[] {
  if (!code || code.length > HIGHLIGHT_MAX_CHARS) return [{ text: code, type: null }]
  const grammar = Prism.languages.javascript
  if (!grammar) return [{ text: code, type: null }]
  const out: Tok[] = []
  flatten(Prism.tokenize(code, grammar) as Piece[], null, out)
  // Unisce token adiacenti dello stesso tipo: meno nodi nel DOM.
  const merged: Tok[] = []
  for (const t of out) {
    const last = merged[merged.length - 1]
    if (last && last.type === t.type) last.text += t.text
    else merged.push({ ...t })
  }
  return merged
}
