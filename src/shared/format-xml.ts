/**
 * XML ↔ valori JavaScript (Strumenti → Conversione formati). Parser e scrittore propri, senza dipendenze.
 * Convenzione (come fast-xml-parser): attributi in `@_nome`, testo del nodo in `#text`,
 * elementi ripetuti come array. Il nodo radice diventa la chiave esterna dell'oggetto.
 */
import type { Result } from './devtools'

export const XML_ATTR = '@_'
export const XML_TEXT = '#text'

const NAME = /^[A-Za-z_][\w.:-]*$/
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
/** Un tag di apertura (anche autochiuso) letto dalla posizione `lastIndex`. */
const START_TAG = /<([A-Za-z_][\w.:-]*)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y
const ATTRIBUTE = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g

export const isXmlName = (name: string): boolean => NAME.test(name)

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

export function decodeEntities(raw: string): string {
  return raw.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (match, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10)
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : match
    }
    return ENTITIES[body] ?? match
  })
}

interface Node {
  name: string
  attrs: Record<string, string>
  children: Node[]
  text: string
}

const lineOf = (src: string, pos: number): number => {
  let line = 1
  for (let i = 0; i < pos; i++) if (src.charCodeAt(i) === 10) line++
  return line
}

/** Struttura ad albero del documento; errori con il numero di riga. */
function readTree(src: string): Result<Node> {
  const root: Node = { name: '', attrs: {}, children: [], text: '' }
  const stack: Node[] = [root]
  const fail = (pos: number, message: string): Result<Node> => ({
    ok: false,
    error: `riga ${lineOf(src, pos)}: ${message}`,
  })
  const current = (): Node => stack[stack.length - 1] ?? root
  let i = 0
  while (i < src.length) {
    const lt = src.indexOf('<', i)
    const textEnd = lt === -1 ? src.length : lt
    if (textEnd > i) current().text += decodeEntities(src.slice(i, textEnd))
    if (lt === -1) break
    if (src.startsWith('<!--', lt)) {
      const end = src.indexOf('-->', lt + 4)
      if (end === -1) return fail(lt, 'commento non chiuso')
      i = end + 3
    } else if (src.startsWith('<![CDATA[', lt)) {
      const end = src.indexOf(']]>', lt + 9)
      if (end === -1) return fail(lt, 'sezione CDATA non chiusa')
      current().text += src.slice(lt + 9, end)
      i = end + 3
    } else if (src.startsWith('<?', lt) || src.startsWith('<!', lt)) {
      const end = src.indexOf(src.startsWith('<?', lt) ? '?>' : '>', lt + 2)
      if (end === -1) return fail(lt, 'dichiarazione non chiusa')
      i = end + (src.startsWith('<?', lt) ? 2 : 1)
    } else if (src[lt + 1] === '/') {
      const end = src.indexOf('>', lt)
      if (end === -1) return fail(lt, 'tag di chiusura non chiuso')
      const name = src.slice(lt + 2, end).trim()
      const open = stack.length > 1 ? stack.pop() : undefined
      if (!open) return fail(lt, `chiusura </${name}> senza apertura`)
      if (open.name !== name) return fail(lt, `</${name}> non corrisponde a <${open.name}>`)
      i = end + 1
    } else {
      START_TAG.lastIndex = lt
      const m = START_TAG.exec(src)
      if (!m) return fail(lt, 'tag non valido')
      const attrs: Record<string, string> = {}
      for (const a of (m[2] ?? '').matchAll(ATTRIBUTE)) attrs[a[1] ?? ''] = decodeEntities(a[2] ?? a[3] ?? '')
      const node: Node = { name: m[1] ?? '', attrs, children: [], text: '' }
      current().children.push(node)
      if (m[3] !== '/') stack.push(node)
      i = START_TAG.lastIndex
    }
  }
  if (stack.length > 1) return fail(src.length, `<${current().name}> non chiuso`)
  return { ok: true, value: root }
}

/** Valore di un nodo: testo semplice, oppure oggetto con attributi, figli e `#text`. */
function nodeValue(node: Node): unknown {
  const text = node.text.trim()
  const attrNames = Object.keys(node.attrs)
  if (attrNames.length === 0 && node.children.length === 0) return text
  const obj: Record<string, unknown> = {}
  for (const name of attrNames) obj[XML_ATTR + name] = node.attrs[name]
  const groups = new Map<string, unknown[]>()
  for (const child of node.children) {
    const list = groups.get(child.name) ?? []
    list.push(nodeValue(child))
    groups.set(child.name, list)
  }
  for (const [name, list] of groups) obj[name] = list.length === 1 ? list[0] : list
  if (text) obj[XML_TEXT] = text
  return obj
}

/** XML → valori: `{ radice: … }`. Rifiuta documenti vuoti o con più radici. */
export function parseXml(src: string): Result<unknown> {
  const tree = readTree(src)
  if (!tree.ok) return tree
  const elements = tree.value.children
  if (elements.length === 0) return { ok: false, error: 'XML vuoto: manca l’elemento radice.' }
  if (elements.length > 1)
    return { ok: false, error: 'XML con più elementi radice: serve un solo elemento radice.' }
  const root = elements[0] as Node
  return { ok: true, value: { [root.name]: nodeValue(root) } }
}

const escapeXml = (s: string, attribute = false): string => {
  const base = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return attribute ? base.replace(/"/g, '&quot;') : base
}

class XmlWriteError extends Error {}

/** Testo di un valore scalare; oggetti e array dove serve testo non sono ammessi. */
function scalar(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'object')
    throw new XmlWriteError('valore complesso dove serve solo testo (attributo o #text).')
  return String(value)
}

/** Elemento XML per un valore: array = elementi ripetuti, oggetto = attributi, figli e testo. */
function element(name: string, value: unknown): string {
  if (!isXmlName(name)) throw new XmlWriteError(`nome non valido per XML: "${name}".`)
  if (Array.isArray(value)) return value.map((item) => element(name, item)).join('')
  if (isPlainObject(value)) {
    let attrs = ''
    let text = ''
    let inner = ''
    for (const [key, v] of Object.entries(value)) {
      if (key.startsWith(XML_ATTR)) {
        const attrName = key.slice(XML_ATTR.length)
        if (!isXmlName(attrName)) throw new XmlWriteError(`nome di attributo non valido: "${attrName}".`)
        attrs += ` ${attrName}="${escapeXml(scalar(v), true)}"`
      } else if (key === XML_TEXT) text += scalar(v)
      else inner += element(key, v)
    }
    if (!text && !inner) return `<${name}${attrs}/>`
    return `<${name}${attrs}>${escapeXml(text)}${inner}</${name}>`
  }
  if (value === null || value === undefined) return `<${name}/>`
  return `<${name}>${escapeXml(scalar(value))}</${name}>`
}

/**
 * Valori → XML. Un oggetto con una sola chiave usa quella come radice; altrimenti la radice è `rootName`.
 * Un array di primi livello diventa elementi `<item>` dentro la radice.
 */
export function toXml(value: unknown, rootName: string): Result<string> {
  try {
    let name = rootName
    let content: unknown = value
    if (isPlainObject(value)) {
      const keys = Object.keys(value)
      const only = keys[0]
      const onlyValue = only === undefined ? undefined : value[only]
      // Un array sotto la chiave unica non può fare da radice: darebbe più elementi radice.
      if (
        keys.length === 1 &&
        only !== undefined &&
        !only.startsWith(XML_ATTR) &&
        only !== XML_TEXT &&
        !Array.isArray(onlyValue)
      ) {
        name = only
        content = value[only]
      }
    } else if (Array.isArray(value)) content = { item: value }
    if (!isXmlName(name)) return { ok: false, error: `nome della radice non valido: "${name}".` }
    return { ok: true, value: `<?xml version="1.0" encoding="UTF-8"?>${element(name, content)}` }
  } catch (e) {
    if (e instanceof XmlWriteError) return { ok: false, error: e.message }
    throw e
  }
}
