// Completamento del codice dell'IDE: parole chiave, identificatori del file e membri dopo il punto.
// Codice puro e senza un vero analizzatore: copre i casi comuni e tace quando non è sicuro.

export type CompletionKind = 'keyword' | 'variable' | 'function' | 'property' | 'class'

export interface CompletionItem {
  label: string
  kind: CompletionKind
}

export interface Completion {
  /** Inizio della parola da sostituire (il prefisso già scritto). */
  from: number
  items: CompletionItem[]
}

export const MAX_COMPLETIONS = 60

export const JS_KEYWORDS = [
  'async',
  'await',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'debugger',
  'default',
  'delete',
  'do',
  'else',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'from',
  'function',
  'if',
  'import',
  'in',
  'instanceof',
  'let',
  'new',
  'null',
  'of',
  'return',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'undefined',
  'var',
  'void',
  'while',
  'yield',
]

const IDENT_CHAR = /[\w$]/
const IDENT = /^[A-Za-z_$][\w$]*$/

const fn = (names: string): CompletionItem[] => names.split(' ').map((label) => ({ label, kind: 'function' }))

// Membri dei tipi integrati più usati, per il completamento dopo il punto.
const BUILTINS: Record<string, CompletionItem[]> = {
  Array: [
    ...fn(
      'at concat every filter find findIndex flat flatMap forEach includes indexOf join map pop push reduce reverse shift slice some sort splice unshift',
    ),
    { label: 'length', kind: 'property' },
  ],
  String: [
    ...fn(
      'at charAt concat endsWith includes indexOf lastIndexOf localeCompare match padEnd padStart repeat replace replaceAll slice split startsWith substring toLowerCase toUpperCase trim trimEnd trimStart',
    ),
    { label: 'length', kind: 'property' },
  ],
  Number: fn('toFixed toLocaleString toPrecision toString'),
  Object: fn('assign create defineProperty entries freeze fromEntries getOwnPropertyNames keys values'),
  Math: fn('abs ceil floor max min pow random round sqrt trunc'),
  JSON: fn('parse stringify'),
  console: fn('debug error info log table warn'),
  Promise: fn('all allSettled any race reject resolve'),
  Map: fn('clear delete entries forEach get has keys set values'),
  Set: fn('add clear delete entries forEach has values'),
}

/** Tipo ricavato dal valore dopo `=`, solo nei casi riconoscibili con certezza. */
function typeOfValue(rhs: string): string | null {
  const ctor = /^new\s+([A-Za-z_$][\w$]*)/.exec(rhs)
  if (ctor?.[1]) return ctor[1]
  if (rhs.startsWith('[')) return 'Array'
  if (/^['"`]/.test(rhs)) return 'String'
  if (/^\d/.test(rhs)) return 'Number'
  return null
}

/** Testo tra la `{` in posizione `open` e la sua `}` (le graffe nelle stringhe non sono gestite). */
function bodyOf(text: string, open: number): { body: string; end: number } {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    const c = text[i]
    if (c === '{') depth++
    else if (c === '}') {
      depth--
      if (depth === 0) return { body: text.slice(open + 1, i), end: i }
    }
  }
  return { body: text.slice(open + 1), end: text.length }
}

const METHOD =
  /^\s*(?:(?:static|async|get|set|public|private|protected|readonly|override)\s+)*([A-Za-z_$][\w$]*)\s*\(/
const FIELD = /^\s*(?:(?:static|public|private|protected|readonly)\s+)*([A-Za-z_$][\w$]*)\s*[=:;]/
const KEY = /^\s*([A-Za-z_$][\w$]*)\s*(?:[:,(]|$)/

/** Membri di una classe o di un oggetto: solo le righe a livello 0 del corpo. */
function membersOf(body: string, object: boolean): CompletionItem[] {
  const out: CompletionItem[] = []
  let depth = 0
  for (const line of body.split('\n')) {
    if (depth === 0) {
      const method = METHOD.exec(line)
      const field = object ? KEY.exec(line) : FIELD.exec(line)
      const name = method?.[1] ?? field?.[1]
      if (name && name !== 'constructor' && !JS_KEYWORDS.includes(name)) {
        out.push({ label: name, kind: method ? 'function' : 'property' })
      }
    }
    for (const c of line) {
      if (c === '{') depth++
      else if (c === '}') depth = Math.max(0, depth - 1)
    }
  }
  return out
}

interface ClassInfo {
  name: string
  start: number
  end: number
  members: CompletionItem[]
}

function classesOf(text: string): ClassInfo[] {
  const out: ClassInfo[] = []
  for (const m of text.matchAll(/\bclass\s+([A-Za-z_$][\w$]*)[^{]*\{/g)) {
    const open = (m.index ?? 0) + m[0].length - 1
    const { body, end } = bodyOf(text, open)
    out.push({
      name: m[1] ?? '',
      start: open,
      end,
      members: membersOf(body, false),
    })
  }
  return out
}

/** Membri del receiver (`this`, `console`, `Array`, una variabile) alla posizione del cursore. */
function membersOfReceiver(text: string, caret: number, receiver: string): CompletionItem[] {
  const classes = classesOf(text)
  if (receiver === 'this') {
    const inside = classes.filter((c) => c.start < caret && caret <= c.end)
    return inside[inside.length - 1]?.members ?? []
  }
  const declared = classes.find((c) => c.name === receiver)
  if (declared) return declared.members
  if (BUILTINS[receiver]) return BUILTINS[receiver]

  // ultima dichiarazione `const|let|var nome = ...` prima del cursore
  const decl = new RegExp(
    `\\b(?:const|let|var)\\s+${receiver.replace(/\$/g, '\\$')}\\s*(?::[^=\\n]+)?=\\s*(\\{|[^;\\n]*)`,
    'g',
  )
  let last: { at: number; end: number; rhs: string } | null = null
  for (const m of text.slice(0, caret).matchAll(decl)) {
    last = {
      at: m.index ?? 0,
      end: (m.index ?? 0) + m[0].length,
      rhs: m[1] ?? '',
    }
  }
  if (!last) return []
  if (last.rhs === '{') {
    // oggetto letterale: le chiavi stanno tra la `{` (ultimo carattere della dichiarazione) e la sua `}`
    return membersOf(bodyOf(text, last.end - 1).body, true)
  }
  const type = typeOfValue(last.rhs)
  if (!type) return []
  const cls = classes.find((c) => c.name === type)
  return cls ? cls.members : (BUILTINS[type] ?? [])
}

/** Parola che precede il cursore: inizio e testo già scritto. */
export function prefixAt(text: string, caret: number): { start: number; prefix: string } {
  let start = caret
  while (start > 0 && IDENT_CHAR.test(text[start - 1] ?? '')) start--
  return { start, prefix: text.slice(start, caret) }
}

/** Identificatore prima del punto `dot` (anche dopo `?.`); null per catene lunghe come `a.b.`. */
function receiverBefore(text: string, dot: number): string | null {
  let d = dot
  if (text[d - 1] === '?') d--
  let s = d
  while (s > 0 && IDENT_CHAR.test(text[s - 1] ?? '')) s--
  const word = text.slice(s, d)
  if (!IDENT.test(word) || text[s - 1] === '.') return null
  return word
}

const startsWithIgnoreCase = (label: string, prefix: string): boolean =>
  label.toLowerCase().startsWith(prefix.toLowerCase())

/** Completamenti alla posizione del cursore; `force` (Ctrl+Spazio) mostra anche senza prefisso. */
export function completionsAt(text: string, caret: number, force = false): Completion {
  const lineStart = text.lastIndexOf('\n', caret - 1) + 1
  // niente suggerimenti dentro un commento di riga
  if (text.slice(lineStart, caret).includes('//')) return { from: caret, items: [] }
  const { start, prefix } = prefixAt(text, caret)

  // dopo il punto: i membri del receiver
  if (text[start - 1] === '.') {
    const receiver = receiverBefore(text, start - 1)
    if (!receiver) return { from: start, items: [] }
    const items = membersOfReceiver(text, caret, receiver)
      .filter((i) => startsWithIgnoreCase(i.label, prefix))
      .sort((a, b) => a.label.localeCompare(b.label))
    return { from: start, items: items.slice(0, MAX_COMPLETIONS) }
  }

  if (prefix.length === 0 && !force) return { from: start, items: [] }
  if (prefix && !/^[A-Za-z_$]/.test(prefix)) return { from: start, items: [] }

  const keywords: CompletionItem[] = JS_KEYWORDS.filter((k) => startsWithIgnoreCase(k, prefix)).map(
    (label) => ({ label, kind: 'keyword' }),
  )
  const seen = new Set(keywords.map((k) => k.label))
  const names: CompletionItem[] = []
  for (const m of text.matchAll(/[A-Za-z_$][\w$]{1,}/g)) {
    const word = m[0]
    if (seen.has(word) || word === prefix || !startsWithIgnoreCase(word, prefix)) continue
    seen.add(word)
    names.push({
      label: word,
      kind: /^[A-Z]/.test(word) ? 'class' : 'variable',
    })
    if (names.length >= MAX_COMPLETIONS) break
  }
  return {
    from: start,
    items: [...keywords, ...names].slice(0, MAX_COMPLETIONS),
  }
}

/** Testo dopo aver inserito `label` al posto del prefisso, con la nuova posizione del cursore. */
export function applyCompletion(
  text: string,
  caret: number,
  from: number,
  label: string,
): { text: string; caret: number } {
  return {
    text: text.slice(0, from) + label + text.slice(caret),
    caret: from + label.length,
  }
}
