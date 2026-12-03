import { markdownToPlainText, preserveLineBreaks } from '@shared/email/text'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

/** Copia l'email con formattazione (HTML) e come testo semplice: incollando nel client di posta restano grassetti ed elenchi. */
export async function copyEmail(markdown: string): Promise<void> {
  const html = renderToStaticMarkup(
    createElement(ReactMarkdown, { remarkPlugins: [remarkGfm] }, preserveLineBreaks(markdown)),
  )
  const plain = markdownToPlainText(markdown)
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      }),
    ])
  } catch {
    await navigator.clipboard.writeText(plain)
  }
}
