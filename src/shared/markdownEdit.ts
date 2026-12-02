export type MarkdownAction =
  | 'bold'
  | 'italic'
  | 'strike'
  | 'code'
  | 'heading'
  | 'bullet'
  | 'numbered'
  | 'task'
  | 'quote'
  | 'link'

export interface EditResult {
  text: string
  start: number
  end: number
}

/** Racchiude la selezione tra due marcatori (o li toglie se già presenti). Senza selezione inserisce un segnaposto. */
function wrap(text: string, start: number, end: number, marker: string, placeholder: string): EditResult {
  const len = marker.length
  const selected = text.slice(start, end)
  if (selected.length >= len * 2 && selected.startsWith(marker) && selected.endsWith(marker)) {
    const inner = selected.slice(len, selected.length - len)
    return { text: text.slice(0, start) + inner + text.slice(end), start, end: start + inner.length }
  }
  if (text.slice(start - len, start) === marker && text.slice(end, end + len) === marker) {
    return {
      text: text.slice(0, start - len) + selected + text.slice(end + len),
      start: start - len,
      end: end - len,
    }
  }
  const body = selected || placeholder
  const next = text.slice(0, start) + marker + body + marker + text.slice(end)
  return { text: next, start: start + len, end: start + len + body.length }
}

const LINE_PREFIX: Record<'heading' | 'bullet' | 'numbered' | 'task' | 'quote', (index: number) => string> = {
  heading: () => '## ',
  bullet: () => '- ',
  numbered: (i) => `${i + 1}. `,
  task: () => '- [ ] ',
  quote: () => '> ',
}

const ANY_PREFIX = /^(#{1,6} |- \[[ xX]\] |[-*+] |\d+\. |> )/

/** Applica (o rimuove) un prefisso a tutte le righe toccate dalla selezione. */
function prefixLines(text: string, start: number, end: number, kind: keyof typeof LINE_PREFIX): EditResult {
  const from = text.lastIndexOf('\n', start - 1) + 1
  const nl = text.indexOf('\n', end)
  const to = nl === -1 ? text.length : nl
  const lines = text.slice(from, to).split('\n')
  const make = LINE_PREFIX[kind]
  const sample = make(0)
  const allHave = lines.every((l) => (kind === 'numbered' ? /^\d+\. /.test(l) : l.startsWith(sample)))
  const out = lines.map((line, i) => {
    if (allHave) return line.replace(kind === 'numbered' ? /^\d+\. / : sample, '')
    return make(i) + line.replace(ANY_PREFIX, '')
  })
  const block = out.join('\n')
  return { text: text.slice(0, from) + block + text.slice(to), start: from, end: from + block.length }
}

export function applyMarkdown(text: string, start: number, end: number, action: MarkdownAction): EditResult {
  switch (action) {
    case 'bold':
      return wrap(text, start, end, '**', 'testo in grassetto')
    case 'italic':
      return wrap(text, start, end, '_', 'testo in corsivo')
    case 'strike':
      return wrap(text, start, end, '~~', 'testo barrato')
    case 'code': {
      if (text.slice(start, end).includes('\n')) {
        const block = `\`\`\`\n${text.slice(start, end)}\n\`\`\``
        return { text: text.slice(0, start) + block + text.slice(end), start, end: start + block.length }
      }
      return wrap(text, start, end, '`', 'codice')
    }
    case 'link': {
      const label = text.slice(start, end) || 'testo del link'
      const url = 'https://'
      const next = `${text.slice(0, start)}[${label}](${url})${text.slice(end)}`
      const urlStart = start + label.length + 3
      return { text: next, start: urlStart, end: urlStart + url.length }
    }
    default:
      return prefixLines(text, start, end, action)
  }
}
