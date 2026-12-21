import { slideStylePlugin } from '@shared/slide-style'
import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import remarkGfm from 'remark-gfm'
import { markdownComponents, markdownUrl } from '../../components/ui'

/** Dimensione di progetto di una slide (16:9). Il contenuto si scala per riempire lo spazio disponibile. */
export const SLIDE_WIDTH = 1280
export const SLIDE_HEIGHT = 720

/**
 * HTML consentito nelle slide (`<div class="grid …">`, `<p class="…">` e `style` dei deck convertiti da pptx).
 * Gli stili passano da `slideStylePlugin` (solo proprietà sicure); niente script o eventi.
 */
const SLIDE_SCHEMA = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    '*': [...(defaultSchema.attributes?.['*'] ?? []), 'className', 'style'],
  },
}

/** Classi per il `layout:` del frontmatter di una slide (o del deck, per la prima). */
const LAYOUT_CLASS: Record<string, string> = {
  cover: 'justify-center [&_h1]:text-8xl [&_h1]:leading-none',
  section: 'justify-center',
  center: 'justify-center text-center',
  end: 'justify-center text-center',
}

/** Stili delle slide: più grandi di quelli dell'app, con le classi arbitrarie di Tailwind sui tag Markdown. */
const SLIDE_TYPE =
  '[&_h1]:mb-8 [&_h1]:font-bold [&_h1]:text-7xl [&_h1]:leading-tight [&_h2]:mb-6 [&_h2]:font-semibold [&_h2]:text-5xl [&_h3]:mb-4 [&_h3]:font-semibold [&_h3]:text-4xl [&_p]:my-4 [&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-12 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-12 [&_li]:my-2 [&_pre]:my-6 [&_pre]:overflow-hidden [&_pre]:bg-canvas [&_pre]:p-6 [&_pre]:text-3xl [&_code]:text-emerald-300 [&_blockquote]:my-6 [&_blockquote]:border-emerald-400 [&_blockquote]:border-l-4 [&_blockquote]:pl-8 [&_table]:my-6 [&_table]:text-3xl [&_th]:border [&_th]:border-slate-700 [&_th]:px-4 [&_th]:py-2 [&_td]:border [&_td]:border-slate-700 [&_td]:px-4 [&_td]:py-2'

/**
 * Una slide in formato 16:9, scalata per stare nel contenitore. Lo stesso componente serve al pubblico,
 * all'editor e all'anteprima del presentatore.
 */
export function SlideStage({
  markdown,
  layout = null,
  label,
}: {
  markdown: string
  layout?: string | null
  label?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.5)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const { width, height } = el.getBoundingClientRect()
      if (width > 0 && height > 0) setScale(Math.min(width / SLIDE_WIDTH, height / SLIDE_HEIGHT))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={box}
      className="relative min-h-0 min-w-0 flex-1 overflow-hidden"
      role="region"
      aria-label={label ?? 'Slide'}
    >
      <div
        className="absolute top-1/2 left-1/2 overflow-hidden border border-slate-800 bg-panel text-slate-100 shadow-lg"
        style={{
          width: SLIDE_WIDTH,
          height: SLIDE_HEIGHT,
          transform: `translate(-50%, -50%) scale(${scale})`,
        }}
      >
        <div
          className={`flex h-full flex-col overflow-hidden p-20 text-4xl leading-relaxed ${LAYOUT_CLASS[layout ?? ''] ?? ''} ${SLIDE_TYPE}`}
        >
          {markdown.trim() ? (
            <div className="md slide-deck">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[rehypeRaw, slideStylePlugin, [rehypeSanitize, SLIDE_SCHEMA]]}
                urlTransform={markdownUrl}
                components={markdownComponents}
              >
                {markdown}
              </ReactMarkdown>
            </div>
          ) : (
            <p className="text-slate-500">Slide vuota</p>
          )}
        </div>
      </div>
    </div>
  )
}
