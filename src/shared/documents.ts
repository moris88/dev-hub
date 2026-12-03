import type { Doc } from './types'

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

/** Nome file valido su Windows (senza estensione) ricavato dal titolo. */
export function safeFileName(title: string, fallback = 'documento'): string {
  const clean = title
    // biome-ignore lint/suspicious/noControlCharactersInRegex: si tolgono i caratteri di controllo dai nomi file
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|[. ]+$/g, '')
    .slice(0, 100)
    .trim()
  if (!clean) return fallback
  return RESERVED.test(clean) ? `_${clean}` : clean
}

/** Nomi file `.md` tutti diversi tra loro (anche ignorando maiuscole): i doppioni diventano "nome (2)". */
export function uniqueFileNames(titles: string[]): string[] {
  const used = new Set<string>()
  return titles.map((title) => {
    const base = safeFileName(title)
    let name = base
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} (${n})`
    used.add(name.toLowerCase())
    return `${name}.md`
  })
}

/** Titolo suggerito per un file importato: prima intestazione `# …`, altrimenti il nome del file. */
export function titleFromMarkdown(fileName: string, content: string): string {
  const heading = /^#\s+(.+?)\s*#*\s*$/m.exec(content)
  return heading?.[1]?.trim() || fileName.replace(/\.(md|markdown|txt)$/i, '').trim() || 'Documento importato'
}

export const docTitle = (d: Pick<Doc, 'title' | 'content'>): string =>
  d.title.trim() ||
  d.content
    .trim()
    .split('\n')[0]
    ?.replace(/^#+\s*/, '')
    .slice(0, 60) ||
  'Documento senza titolo'

/** Tag da una riga "a, b, c": senza vuoti né doppioni, al massimo 12. */
export function parseTags(text: string): string[] {
  return [
    ...new Set(
      text
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ].slice(0, 12)
}

/** Dimensione massima di un documento importato. */
export const MAX_DOC_BYTES = 2 * 1024 * 1024
