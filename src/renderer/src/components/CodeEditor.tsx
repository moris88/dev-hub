import { type KeyboardEvent, type Ref, useMemo, useRef } from 'react'
import { highlightJs, highlightYaml, type Tok } from '../lib/highlight'

const TEXT = 'font-mono text-sm leading-5 whitespace-pre'

/**
 * Editor di codice JavaScript: una textarea trasparente sopra un livello colorato (stile VS Code),
 * con numeri di riga. Niente a capo automatico, così i due livelli restano allineati.
 */
export function CodeEditor({
  value,
  onChange,
  onKeyDown,
  textareaRef,
  placeholder,
  ariaLabel = 'Codice',
  language = 'javascript',
}: {
  value: string
  onChange: (v: string) => void
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void
  textareaRef?: Ref<HTMLTextAreaElement>
  placeholder?: string
  ariaLabel?: string
  language?: 'javascript' | 'yaml' | 'plain'
}) {
  const layer = useRef<HTMLDivElement>(null)
  const gutter = useRef<HTMLDivElement>(null)
  const tokens = useMemo(
    (): Tok[] =>
      language === 'plain'
        ? [{ text: value, type: null }]
        : language === 'yaml'
          ? highlightYaml(value)
          : highlightJs(value),
    [value, language],
  )
  const lines = useMemo(() => value.split('\n').length, [value])
  const digits = String(lines).length

  const sync = (el: HTMLTextAreaElement) => {
    const move = `translate(${-el.scrollLeft}px, ${-el.scrollTop}px)`
    if (layer.current) layer.current.style.transform = move
    if (gutter.current) gutter.current.style.transform = `translateY(${-el.scrollTop}px)`
  }

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden bg-transparent">
      <div
        aria-hidden="true"
        className="shrink-0 select-none overflow-hidden border-slate-800 border-r py-4 text-right text-slate-500"
        style={{ width: `${digits + 3}ch` }}
      >
        <div ref={gutter} className={`${TEXT} pr-3`}>
          {Array.from({ length: lines }, (_, i) => i + 1).join('\n')}
        </div>
      </div>
      <div className="relative min-w-0 flex-1">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden p-4">
          <div ref={layer} className={`${TEXT} inline-block min-w-full text-slate-200`}>
            {tokens.map((t, i) =>
              t.type ? (
                <span key={i} className={`tok-${t.type}`}>
                  {t.text}
                </span>
              ) : (
                t.text
              ),
            )}
            {'\n'}
          </div>
        </div>
        <textarea
          ref={textareaRef}
          aria-label={ariaLabel}
          spellCheck={false}
          wrap="off"
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          className={`${TEXT} absolute inset-0 h-full w-full resize-none overflow-auto border-0 bg-transparent p-4 text-transparent outline-none placeholder:text-slate-500`}
          style={{ caretColor: 'var(--c-text)', tabSize: 2 }}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onScroll={(e) => sync(e.currentTarget)}
        />
      </div>
    </div>
  )
}
