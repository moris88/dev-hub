/** Validatori di YAML, XML, HTML e SQL: controllano la sintassi e indicano riga e colonna degli errori. */
import { parseAllDocuments } from 'yaml'

export interface Issue {
  severity: 'error' | 'warning'
  message: string
  line?: number
  column?: number
}

export interface Validation {
  valid: boolean
  issues: Issue[]
  /** Versione riformattata (YAML, XML) quando il testo è valido. */
  formatted?: string
  /** Riassunto di cosa è stato trovato. */
  info?: string
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

const result = (issues: Issue[], extra: Partial<Validation> = {}): Validation => ({
  valid: !issues.some((i) => i.severity === 'error'),
  issues,
  ...extra,
})

// ───────── YAML ─────────

export function validateYaml(text: string): Validation {
  const docs = parseAllDocuments(text)
  const list = Array.isArray(docs) ? docs : [docs]
  const issues: Issue[] = []
  for (const d of list) {
    for (const e of d.errors)
      issues.push({
        severity: 'error',
        message: e.message.split('\n')[0] ?? e.message,
        line: e.linePos?.[0].line,
        column: e.linePos?.[0].col,
      })
    for (const w of d.warnings)
      issues.push({
        severity: 'warning',
        message: w.message.split('\n')[0] ?? w.message,
        line: w.linePos?.[0].line,
        column: w.linePos?.[0].col,
      })
  }
  if (issues.some((i) => i.severity === 'error')) return result(issues)
  return result(issues, {
    formatted: list.map((d) => d.toString()).join('---\n'),
    info: plural(list.length, 'documento', 'documenti'),
  })
}

// ───────── Marcatori (XML e HTML) ─────────

type Pos = { line: number; column: number }

interface Attr {
  name: string
  value: string | null
  quoted: boolean
}

type Token =
  | { kind: 'start'; name: string; attrs: Attr[]; selfClosing: boolean; at: number }
  | { kind: 'end'; name: string; at: number }
  | { kind: 'text'; text: string; at: number }
  | { kind: 'comment'; text: string; at: number }
  | { kind: 'cdata'; text: string; at: number }
  | { kind: 'pi'; text: string; at: number }
  | { kind: 'doctype'; text: string; at: number }

const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title'])

function locator(text: string): (offset: number) => Pos {
  const starts = [0]
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1)
  return (offset) => {
    let lo = 0
    let hi = starts.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if ((starts[mid] as number) <= offset) lo = mid
      else hi = mid - 1
    }
    return { line: lo + 1, column: offset - (starts[lo] as number) + 1 }
  }
}

const NAME_START = /[A-Za-z_:]/
const NAME_CHAR = /[\w:.-]/

/** Divide il testo in token. Gli errori di forma (tag non terminato, commento aperto…) vanno in `issues`. */
function tokenize(text: string, html: boolean, at: (o: number) => Pos, issues: Issue[]): Token[] {
  const tokens: Token[] = []
  const err = (offset: number, message: string, severity: Issue['severity'] = 'error') =>
    issues.push({ severity, message, ...at(offset) })
  let i = 0
  let textStart = 0
  const flushText = (end: number) => {
    if (end > textStart) tokens.push({ kind: 'text', text: text.slice(textStart, end), at: textStart })
  }
  while (i < text.length) {
    if (text[i] !== '<') {
      i++
      continue
    }
    const start = i
    if (text.startsWith('<!--', i)) {
      flushText(i)
      const end = text.indexOf('-->', i + 4)
      if (end < 0) {
        err(i, 'Commento non chiuso: manca «-->».')
        i = text.length
      } else {
        tokens.push({ kind: 'comment', text: text.slice(i + 4, end), at: start })
        i = end + 3
      }
      textStart = i
    } else if (!html && text.startsWith('<![CDATA[', i)) {
      flushText(i)
      const end = text.indexOf(']]>', i + 9)
      if (end < 0) {
        err(i, 'Sezione CDATA non chiusa: manca «]]>».')
        i = text.length
      } else {
        tokens.push({ kind: 'cdata', text: text.slice(i + 9, end), at: start })
        i = end + 3
      }
      textStart = i
    } else if (text.startsWith('<?', i)) {
      flushText(i)
      const end = text.indexOf('?>', i + 2)
      if (end < 0) {
        err(i, 'Istruzione «<?…» non chiusa: manca «?>».')
        i = text.length
      } else {
        tokens.push({ kind: 'pi', text: text.slice(i + 2, end), at: start })
        i = end + 2
      }
      textStart = i
    } else if (text.startsWith('<!', i)) {
      flushText(i)
      const end = text.indexOf('>', i)
      if (end < 0) {
        err(i, 'Dichiarazione «<!…» non chiusa: manca «>».')
        i = text.length
      } else {
        tokens.push({ kind: 'doctype', text: text.slice(i + 2, end), at: start })
        i = end + 1
      }
      textStart = i
    } else if (text[i + 1] === '/') {
      flushText(i)
      const m = /^<\/([^\s>]*)\s*>/.exec(text.slice(i, i + 300))
      if (!m) {
        const end = text.indexOf('>', i)
        err(i, 'Tag di chiusura non valido.')
        i = end < 0 ? text.length : end + 1
      } else {
        tokens.push({ kind: 'end', name: m[1] as string, at: start })
        i += m[0].length
      }
      textStart = i
    } else if (NAME_START.test(text[i + 1] ?? '')) {
      flushText(i)
      i++
      let name = ''
      while (i < text.length && NAME_CHAR.test(text[i] as string)) name += text[i++]
      const attrs: Attr[] = []
      let selfClosing = false
      let closed = false
      while (i < text.length) {
        while (i < text.length && /\s/.test(text[i] as string)) i++
        const c = text[i]
        if (c === '>') {
          i++
          closed = true
          break
        }
        if (c === '/' && text[i + 1] === '>') {
          selfClosing = true
          i += 2
          closed = true
          break
        }
        if (c === '/') {
          i++
          continue
        }
        if (c === undefined || c === '<') break
        const aStart = i
        let an = ''
        while (i < text.length && !/[\s=>/]/.test(text[i] as string)) an += text[i++]
        if (!an) {
          err(aStart, `Carattere inatteso «${c}» nel tag <${name}>.`)
          i++
          continue
        }
        while (i < text.length && /\s/.test(text[i] as string)) i++
        let value: string | null = null
        let quoted = false
        if (text[i] === '=') {
          i++
          while (i < text.length && /\s/.test(text[i] as string)) i++
          const q = text[i]
          if (q === '"' || q === "'") {
            const end = text.indexOf(q, i + 1)
            if (end < 0) {
              err(i, `Valore dell'attributo «${an}» non chiuso: manca ${q}.`)
              value = text.slice(i + 1)
              i = text.length
            } else {
              value = text.slice(i + 1, end)
              i = end + 1
            }
            quoted = true
          } else {
            let v = ''
            while (
              i < text.length &&
              !/[\s>]/.test(text[i] as string) &&
              !(text[i] === '/' && text[i + 1] === '>')
            )
              v += text[i++]
            value = v
          }
        }
        if (attrs.some((a) => (html ? a.name.toLowerCase() === an.toLowerCase() : a.name === an)))
          err(aStart, `Attributo «${an}» ripetuto nel tag <${name}>.`)
        attrs.push({ name: an, value, quoted })
      }
      if (!closed) {
        err(start, `Tag <${name}> non chiuso: manca «>».`)
        i = Math.min(i, text.length)
      }
      tokens.push({ kind: 'start', name, attrs, selfClosing, at: start })
      if (html && !selfClosing && closed && RAW_TEXT.has(name.toLowerCase())) {
        const re = new RegExp(`</${name}\\s*>`, 'i')
        const m = re.exec(text.slice(i))
        const end = m ? i + m.index : text.length
        if (end > i) tokens.push({ kind: 'text', text: text.slice(i, end), at: i })
        i = end
      }
      textStart = i
    } else {
      // «<» seguito da altro: per l'HTML è testo, per l'XML è un errore
      if (!html) err(i, 'Carattere «<» non valido nel testo: usa «&lt;».')
      i++
    }
  }
  flushText(text.length)
  return tokens
}

const BAD_AMP = /&(?!(?:[a-zA-Z][\w.-]*|#\d+|#x[0-9a-fA-F]+);)/g

function checkAmpersands(
  tokens: Token[],
  at: (o: number) => Pos,
  issues: Issue[],
  severity: Issue['severity'],
): void {
  for (const t of tokens) {
    if (t.kind !== 'text') continue
    for (const m of t.text.matchAll(BAD_AMP))
      issues.push({
        severity,
        message: "Carattere «&» non valido: usa «&amp;» (o un'entità come «&nbsp;»).",
        ...at(t.at + (m.index ?? 0)),
      })
  }
}

// ───────── XML ─────────

interface XmlNode {
  name: string
  attrs: Attr[]
  children: (XmlNode | { text: string } | { raw: string })[]
}

const xmlEscape = (s: string): string =>
  s.replace(/&(?!(?:[a-zA-Z][\w.-]*|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;').replace(/</g, '&lt;')

function serializeXml(node: XmlNode, depth: number, indent: string): string {
  const pad = indent.repeat(depth)
  const attrs = node.attrs.map((a) => ` ${a.name}="${(a.value ?? '').replace(/"/g, '&quot;')}"`).join('')
  if (node.children.length === 0) return `${pad}<${node.name}${attrs}/>`
  const onlyText = node.children.every((c) => 'text' in c)
  if (onlyText) {
    const t = node.children
      .map((c) => (c as { text: string }).text)
      .join('')
      .trim()
    return t ? `${pad}<${node.name}${attrs}>${xmlEscape(t)}</${node.name}>` : `${pad}<${node.name}${attrs}/>`
  }
  const inner = node.children
    .map((c) => {
      if ('name' in c) return serializeXml(c, depth + 1, indent)
      if ('raw' in c) return `${indent.repeat(depth + 1)}${c.raw}`
      const t = c.text.trim()
      return t ? `${indent.repeat(depth + 1)}${xmlEscape(t)}` : ''
    })
    .filter(Boolean)
    .join('\n')
  return `${pad}<${node.name}${attrs}>\n${inner}\n${pad}</${node.name}>`
}

export function validateXml(text: string): Validation {
  const at = locator(text)
  const issues: Issue[] = []
  const tokens = tokenize(text, false, at, issues)
  const err = (offset: number, message: string) => issues.push({ severity: 'error', message, ...at(offset) })
  const prolog: string[] = []
  const root: XmlNode = { name: '#root', attrs: [], children: [] }
  const stack: { node: XmlNode; at: number }[] = [{ node: root, at: 0 }]
  let roots = 0
  let seenContent = false
  for (const t of tokens) {
    const top = stack[stack.length - 1] as { node: XmlNode; at: number }
    const atRoot = stack.length === 1
    if (t.kind === 'pi') {
      if (/^xml(\s|$)/i.test(t.text)) {
        if (/^\s*$/.test(text.slice(0, t.at)) && !seenContent) prolog.push(`<?${t.text.trim()}?>`)
        else err(t.at, "La dichiarazione <?xml …?> deve stare all'inizio del documento.")
      } else top.node.children.push({ raw: `<?${t.text.trim()}?>` })
      seenContent = true
    } else if (t.kind === 'doctype') {
      seenContent = true
      prolog.push(`<!${t.text.trim()}>`)
    } else if (t.kind === 'comment') {
      if (t.text.includes('--')) err(t.at, 'Un commento non può contenere «--».')
      top.node.children.push({ raw: `<!--${t.text}-->` })
      seenContent = true
    } else if (t.kind === 'cdata') {
      if (atRoot) err(t.at, "CDATA fuori dall'elemento radice.")
      top.node.children.push({ raw: `<![CDATA[${t.text}]]>` })
      seenContent = true
    } else if (t.kind === 'text') {
      if (atRoot && t.text.trim())
        err(t.at + (t.text.length - t.text.trimStart().length), "Testo fuori dall'elemento radice.")
      else top.node.children.push({ text: t.text })
      if (t.text.trim()) seenContent = true
    } else if (t.kind === 'start') {
      seenContent = true
      if (atRoot && ++roots > 1)
        err(t.at, `Più di un elemento radice: <${t.name}> è fuori dal documento (ne serve uno solo).`)
      for (const a of t.attrs)
        if (!a.quoted)
          err(
            t.at,
            a.value === null
              ? `Attributo «${a.name}» senza valore (in XML serve ${a.name}="…").`
              : `Il valore di «${a.name}» deve stare tra virgolette.`,
          )
      const node: XmlNode = { name: t.name, attrs: t.attrs, children: [] }
      top.node.children.push(node)
      if (!t.selfClosing) stack.push({ node, at: t.at })
    } else if (t.kind === 'end') {
      if (atRoot) err(t.at, `Tag di chiusura </${t.name}> senza apertura.`)
      else if (top.node.name !== t.name)
        err(
          t.at,
          `Tag di chiusura </${t.name}> non corrisponde a <${top.node.name}> aperto a riga ${at(top.at).line}.`,
        )
      else stack.pop()
    }
  }
  for (const open of stack.slice(1))
    err(open.at, `Tag <${open.node.name}> mai chiuso: manca </${open.node.name}>.`)
  checkAmpersands(tokens, at, issues, 'error')
  if (roots === 0 && text.trim()) err(0, 'Nessun elemento radice.')
  const first = root.children.find((c): c is XmlNode => 'name' in c)
  issues.sort((a, b) => (a.line ?? 0) - (b.line ?? 0) || (a.column ?? 0) - (b.column ?? 0))
  if (issues.some((i) => i.severity === 'error') || !first) return result(issues)
  const before = root.children.filter((c) => 'raw' in c).map((c) => (c as { raw: string }).raw)
  return result(issues, {
    formatted: [...prolog, ...before, serializeXml(first, 0, '  ')].join('\n'),
    info: `Elemento radice: <${first.name}>`,
  })
}

// ───────── HTML ─────────

const VOID = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
])
/** Elementi che il browser chiude da solo: non è un errore non chiuderli. */
const OPTIONAL_END = new Set([
  'p',
  'li',
  'dt',
  'dd',
  'tr',
  'td',
  'th',
  'thead',
  'tbody',
  'tfoot',
  'option',
  'optgroup',
  'colgroup',
  'head',
  'body',
  'html',
])
const CLOSES_P = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'div',
  'dl',
  'fieldset',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'main',
  'nav',
  'ol',
  'p',
  'pre',
  'section',
  'table',
  'ul',
])
const IMPLICIT_SIBLING: Record<string, string[]> = {
  li: ['li'],
  dt: ['dt', 'dd'],
  dd: ['dt', 'dd'],
  tr: ['tr'],
  td: ['td', 'th'],
  th: ['td', 'th'],
  option: ['option'],
}

export function validateHtml(text: string): Validation {
  const at = locator(text)
  const issues: Issue[] = []
  const tokens = tokenize(text, true, at, issues)
  const add = (severity: Issue['severity'], offset: number, message: string) =>
    issues.push({ severity, message, ...at(offset) })
  const stack: { name: string; at: number }[] = []
  const ids = new Map<string, number>()
  let elements = 0
  let hasDoctype = false
  let hasHtml = false
  let hasTitle = false
  const popTo = (idx: number) => {
    for (const skipped of stack.splice(idx + 1).reverse())
      if (!OPTIONAL_END.has(skipped.name))
        add('error', skipped.at, `Tag <${skipped.name}> mai chiuso: manca </${skipped.name}>.`)
    stack.pop()
  }
  for (const t of tokens) {
    if (t.kind === 'doctype') hasDoctype ||= /^doctype/i.test(t.text.trim())
    else if (t.kind === 'start') {
      const name = t.name.toLowerCase()
      elements++
      if (name === 'html') hasHtml = true
      if (name === 'title') hasTitle = true
      const top = stack[stack.length - 1]
      if (top?.name === 'p' && CLOSES_P.has(name)) stack.pop()
      else if (top && IMPLICIT_SIBLING[name]?.includes(top.name)) stack.pop()
      for (const a of t.attrs) {
        if (a.name.toLowerCase() === 'id' && a.value) {
          if (ids.has(a.value))
            add(
              'warning',
              t.at,
              `id «${a.value}» duplicato (già usato a riga ${at(ids.get(a.value) as number).line}).`,
            )
          else ids.set(a.value, t.at)
        }
      }
      if (name === 'img' && !t.attrs.some((a) => a.name.toLowerCase() === 'alt'))
        add('warning', t.at, "Immagine senza attributo alt (serve per l'accessibilità).")
      if (!t.selfClosing && !VOID.has(name)) stack.push({ name, at: t.at })
    } else if (t.kind === 'end') {
      const name = t.name.toLowerCase()
      if (VOID.has(name)) add('error', t.at, `<${name}> non si chiude: elimina </${name}>.`)
      else {
        let idx = -1
        for (let k = stack.length - 1; k >= 0; k--)
          if (stack[k]?.name === name) {
            idx = k
            break
          }
        if (idx < 0) add('error', t.at, `Tag di chiusura </${name}> senza apertura.`)
        else popTo(idx)
      }
    }
  }
  for (const open of stack)
    if (!OPTIONAL_END.has(open.name))
      add('error', open.at, `Tag <${open.name}> mai chiuso: manca </${open.name}>.`)
  checkAmpersands(tokens, at, issues, 'warning')
  if (hasHtml && !hasDoctype)
    add('warning', 0, "Manca <!DOCTYPE html> all'inizio: il browser userà la modalità di compatibilità.")
  if (hasHtml && !hasTitle) add('warning', 0, "Manca l'elemento <title> nell'<head>.")
  issues.sort((a, b) => (a.line ?? 0) - (b.line ?? 0) || (a.column ?? 0) - (b.column ?? 0))
  return result(issues, { info: plural(elements, 'elemento', 'elementi') })
}

// ───────── SQL ─────────

export type SqlDialect = 'mysql' | 'mariadb' | 'postgresql' | 'sqlite' | 'transactsql'

export const SQL_DIALECTS: { id: SqlDialect; label: string }[] = [
  { id: 'mysql', label: 'MySQL' },
  { id: 'mariadb', label: 'MariaDB' },
  { id: 'postgresql', label: 'PostgreSQL' },
  { id: 'sqlite', label: 'SQLite' },
  { id: 'transactsql', label: 'SQL Server' },
]

/** Controlla la sintassi SQL per il dialetto scelto. Il parser si carica solo alla prima richiesta (pesa parecchio). */
export async function validateSql(text: string, dialect: SqlDialect): Promise<Validation> {
  const mod = await import('node-sql-parser')
  const parser = new (mod.Parser ?? mod.default.Parser)()
  try {
    const parsed = parser.parse(text, { database: dialect }) as {
      tableList: string[]
      ast: { type?: string } | { type?: string }[]
    }
    const asts = Array.isArray(parsed.ast) ? parsed.ast : [parsed.ast]
    const tables = [
      ...new Set(
        parsed.tableList.map((t) => t.split('::')[2]).filter((t): t is string => !!t && t !== 'null'),
      ),
    ]
    const kinds = asts.map((a) => (a.type ?? '?').toUpperCase())
    return result([], {
      info: `${plural(asts.length, 'istruzione', 'istruzioni')} (${kinds.join(', ')})${tables.length ? ` · tabelle: ${tables.join(', ')}` : ''}`,
    })
  } catch (e) {
    const err = e as {
      message?: string
      location?: { start?: { line?: number; column?: number } }
      found?: string | null
    }
    const found = err.found ? ` Trovato «${err.found}».` : ''
    return result([
      {
        severity: 'error',
        message: `Sintassi non valida per ${SQL_DIALECTS.find((d) => d.id === dialect)?.label ?? dialect}.${found}`,
        line: err.location?.start?.line,
        column: err.location?.start?.column,
      },
    ])
  }
}
