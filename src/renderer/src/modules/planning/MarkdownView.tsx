import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

/** Markdown scritto dall'AI a partire da file non fidati: niente immagini né collegamenti cliccabili. */
export function MarkdownView({ text }: { text: string }) {
  return (
    <div className="md text-slate-200 text-sm">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          img: ({ alt }) => <span>{alt}</span>,
          a: ({ children, href }) => (
            <span>
              {children} ({href})
            </span>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  )
}
