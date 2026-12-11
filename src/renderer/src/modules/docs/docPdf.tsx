import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

const CSS = `body{font-family:'Segoe UI',Arial,sans-serif;color:#111;line-height:1.55;font-size:11pt;margin:0}
h1{font-size:20pt;margin:0 0 12pt}h2{font-size:15pt;margin:18pt 0 8pt}h3{font-size:12.5pt;margin:14pt 0 6pt}
pre{background:#f4f4f5;padding:8pt;white-space:pre-wrap;font-size:9.5pt}code{font-family:Consolas,monospace}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:4pt 6pt;text-align:left}
blockquote{border-left:3px solid #ccc;margin:0;padding-left:10pt;color:#444}a{color:#1d4ed8}
@page{margin:18mm}`

/** HTML stampabile del documento: Markdown come in lettura, immagini sostituite dal testo alternativo. */
export function docToHtml(title: string, content: string): string {
  const body = renderToStaticMarkup(
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{ img: ({ alt }) => <em>[immagine{alt ? `: ${alt}` : ''}]</em> }}
    >
      {content}
    </ReactMarkdown>,
  )
  const safeTitle = title.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c,
  )
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>${safeTitle}</title><style>${CSS}</style></head><body><h1>${safeTitle}</h1>${body}</body></html>`
}
