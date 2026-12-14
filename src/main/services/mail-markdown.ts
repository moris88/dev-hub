// Corpo HTML delle email → Markdown, con le immagini incorporate (cid:) puntate agli allegati dell'app.
import { MAIL_TEXT_MAX } from '@shared/mail'
import TurndownService from 'turndown'

/**
 * Converte l'HTML di un'email in Markdown. `images` collega il Content-ID di un'immagine incorporata
 * all'URL `devhub-att:<proprietario>/<id>` del file già salvato. Le immagini remote non si caricano:
 * diventano un link, così chi scrive non sa che l'email è stata aperta (pixel di tracciamento).
 * Con `loadImages` falso le immagini incorporate non salvate diventano un segnaposto: il file resta
 * scaricabile dagli allegati dell'email.
 */
export function htmlToMarkdown(html: string, images: ReadonlyMap<string, string>, loadImages = true): string {
  const td = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
  })
  td.remove(['style', 'script', 'head', 'title', 'meta', 'link'])
  td.addRule('immagini', {
    filter: 'img',
    replacement: (_content, node) => {
      const el = node as HTMLElement
      const src = el.getAttribute('src')?.trim() ?? ''
      const alt = (el.getAttribute('alt') ?? '').replace(/[[\]\n]/g, ' ').trim()
      if (src.toLowerCase().startsWith('cid:')) {
        const url = images.get(src.slice(4).replace(/^<|>$/g, ''))
        if (url) return `![${alt || 'immagine'}](${url})`
        if (!loadImages) return `[immagine non scaricata${alt ? `: ${alt}` : ''}]`
        return alt ? `[immagine: ${alt}]` : ''
      }
      if (/^https?:\/\//i.test(src))
        return `[immagine esterna${alt ? `: ${alt}` : ''}](${src.replace(/[()\s]/g, encodeURIComponent)})`
      return alt ? `[immagine: ${alt}]` : ''
    },
  })
  return td
    .turndown(html)
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAIL_TEXT_MAX)
}
