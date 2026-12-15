import {
  type KeyboardEvent,
  memo,
  type PointerEvent,
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import { highlightJs, highlightYaml, type Tok } from '../lib/highlight'

const FONT = 'font-mono text-sm leading-5'
/** A capo solo a video: le righe lunghe si spezzano senza aggiungere `\n` al testo. */
const WRAP = 'whitespace-pre-wrap wrap-break-word'
/** Rapporto tra la minimappa e il testo; oltre MINIMAP_MAX_CHARS la minimappa non si disegna. */
const MAP_SCALE = 0.14
const MINIMAP_MAX_CHARS = 300_000

/** Divide i token per riga logica: un token su più righe (commento, stringa) viene spezzato. */
function tokenLines(tokens: Tok[]): Tok[][] {
  const lines: Tok[][] = [[]]
  for (const t of tokens) {
    const parts = t.text.split('\n')
    parts.forEach((text, i) => {
      if (i > 0) lines.push([])
      if (text) lines[lines.length - 1]?.push({ text, type: t.type })
    })
  }
  return lines
}

const renderTokens = (line: Tok[]) =>
  line.map((t, i) =>
    t.type ? (
      <span key={i} className={`tok-${t.type}`}>
        {t.text}
      </span>
    ) : (
      t.text
    ),
  )

/** Firma di una riga: se non cambia, React non la ridisegna (scrivere tocca una riga sola). */
const signature = (line: Tok[]) => line.map((t) => `${t.type ?? ''}\u0001${t.text}`).join('\u0000')

/** Riga con un errore o un avviso (numero colorato e sfondo leggero). */
export type LineMark = 'error' | 'warning'

/** Numero di riga (da 1) in cui cade la posizione del cursore. */
const lineOf = (text: string, pos: number): number => {
  let n = 1
  for (let i = 0; i < pos && i < text.length; i++) if (text.charCodeAt(i) === 10) n++
  return n
}

const EditorLine = memo(
  function EditorLine({
    line,
    n,
    gutter,
    mark,
    active,
    found,
  }: {
    line: Tok[]
    n: number
    gutter: string
    sig: string
    mark?: LineMark
    /** Riga dove si trova il cursore: sfondo leggero. */
    active?: boolean
    /** Riga trovata dalla ricerca nel file: evidenziata in ambra. */
    found?: boolean
  }) {
    const tone =
      mark === 'error'
        ? 'bg-red-500/10'
        : mark === 'warning'
          ? 'bg-amber-400/10'
          : found
            ? 'bg-amber-400/25'
            : active
              ? 'bg-slate-800/60'
              : ''
    return (
      <div className={`relative min-h-5 ${WRAP} ${tone}`}>
        <span
          className={`absolute top-0 select-none pr-3 text-right ${
            mark === 'error'
              ? 'font-bold text-red-400'
              : mark === 'warning'
                ? 'font-bold text-amber-400'
                : 'text-slate-500'
          }`}
          style={{ left: `calc(-1rem - ${gutter})`, width: gutter }}
        >
          {n}
        </span>
        {renderTokens(line)}
      </div>
    )
  },
  (a, b) =>
    a.sig === b.sig &&
    a.n === b.n &&
    a.gutter === b.gutter &&
    a.mark === b.mark &&
    a.active === b.active &&
    a.found === b.found,
)

const MapLine = memo(
  function MapLine({ line }: { line: Tok[]; sig: string }) {
    return <div className="min-h-5">{renderTokens(line)}</div>
  },
  (a, b) => a.sig === b.sig,
)

/**
 * Editor di codice: una textarea trasparente sopra un livello colorato (stile VS Code). Le righe
 * lunghe vanno a capo a video; ogni riga logica ha il suo numero, allineato anche quando si spezza.
 */
export function CodeEditor({
  value,
  onChange,
  onKeyDown,
  textareaRef,
  placeholder,
  ariaLabel = 'Codice',
  language = 'javascript',
  minimap = false,
  marks,
  caretAt,
  onCaret,
  reveal,
}: {
  value: string
  onChange: (v: string) => void
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void
  textareaRef?: Ref<HTMLTextAreaElement>
  placeholder?: string
  ariaLabel?: string
  language?: 'javascript' | 'yaml' | 'plain'
  /** Anteprima rimpicciolita del file sul lato destro, come in VS Code. */
  minimap?: boolean
  /** Righe (da 1) con errori o avvisi. */
  marks?: ReadonlyMap<number, LineMark>
  /** Posizione del cursore da ripristinare al primo disegno (es. tornando dalla sezione). */
  caretAt?: number
  /** Chiamato a ogni spostamento del cursore. */
  onCaret?: (pos: number) => void
  /** Corrispondenza da mostrare (ricerca nel file): si seleziona, si porta al centro e si evidenzia la riga. */
  reveal?: { start: number; end: number }
}) {
  const area = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(textareaRef, () => area.current as HTMLTextAreaElement)
  const layer = useRef<HTMLDivElement>(null)
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInner = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ top: 0, height: 1, total: 1 })
  // Larghezza della barra di scorrimento della textarea: il livello colorato deve andare a capo allo stesso punto.
  const [scrollbar, setScrollbar] = useState(0)
  const [mapContent, setMapContent] = useState(0)
  const [caret, setCaret] = useState(caretAt ?? 0)
  const restored = useRef(false)
  const activeLine = useMemo(() => lineOf(value, caret), [value, caret])

  const syncCaret = (el: HTMLTextAreaElement) => {
    setCaret(el.selectionStart)
    onCaret?.(el.selectionStart)
  }
  // Il cursore salvato si ripristina una sola volta: dopo, lo muove solo chi scrive.
  useEffect(() => {
    const el = area.current
    if (!el || restored.current || caretAt === undefined) return
    restored.current = true
    el.setSelectionRange(caretAt, caretAt)
    // Stima della riga: con le righe a capo la posizione è approssimata.
    el.scrollTop = Math.max(0, (lineOf(value, caretAt) - 5) * 20)
  })

  // Corrispondenza della ricerca: il focus resta nella barra di ricerca, la riga va al centro e si evidenzia.
  const [found, setFound] = useState(0)
  // biome-ignore lint/correctness/useExhaustiveDependencies: si rivela solo quando cambia la corrispondenza
  useEffect(() => {
    const el = area.current
    if (!reveal || !el) return
    el.setSelectionRange(reveal.start, reveal.end)
    syncCaret(el)
    const line = lineOf(value, reveal.start)
    setFound(line)
    // ogni riga logica è un blocco del livello colorato: stessa altezza e padding della textarea
    const block = layer.current?.children[line - 1]
    if (block instanceof HTMLElement) el.scrollTop = Math.max(0, block.offsetTop - el.clientHeight / 2)
    measure()
  }, [reveal])

  const lines = useMemo(() => {
    const tokens: Tok[] =
      language === 'plain'
        ? [{ text: value, type: null }]
        : language === 'yaml'
          ? highlightYaml(value)
          : highlightJs(value)
    return tokenLines(tokens)
  }, [value, language])
  const gutter = `${String(lines.length).length + 3}ch`
  const sigs = useMemo(() => lines.map(signature), [lines])
  // Liste memorizzate: scorrendo cambia solo la posizione, non si ridisegnano le righe.
  const editorLines = useMemo(
    () =>
      lines.map((line, i) => (
        <EditorLine
          key={i}
          line={line}
          n={i + 1}
          gutter={gutter}
          sig={sigs[i] ?? ''}
          mark={marks?.get(i + 1)}
          active={i + 1 === activeLine}
          found={i + 1 === found}
        />
      )),
    [lines, sigs, gutter, marks, activeLine, found],
  )
  const mapLines = useMemo(
    () => lines.map((line, i) => <MapLine key={i} line={line} sig={sigs[i] ?? ''} />),
    [lines, sigs],
  )
  const padLeft = `calc(${gutter} + 1rem)`
  const showMap = minimap && value.length <= MINIMAP_MAX_CHARS

  /** Rilegge scorrimento, altezze e barra: aggiorna lo stato solo se qualcosa è cambiato (niente cicli). */
  const measure = useCallback(() => {
    const el = area.current
    if (!el) return
    if (layer.current) layer.current.style.transform = `translateY(${-el.scrollTop}px)`
    setView((v) =>
      v.top === el.scrollTop && v.height === el.clientHeight && v.total === el.scrollHeight
        ? v
        : {
            top: el.scrollTop,
            height: el.clientHeight,
            total: el.scrollHeight,
          },
    )
    setScrollbar(el.offsetWidth - el.clientWidth)
    if (mapInner.current) setMapContent(mapInner.current.offsetHeight * MAP_SCALE)
  }, [])

  useEffect(() => {
    const el = area.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [measure])
  // Dopo ogni disegno (testo cambiato, a capo diversi) si rimisura; lo stato cambia solo se serve.
  useEffect(() => {
    measure()
  })

  const mapHeight = mapRef.current?.clientHeight ?? 0
  const ratio = view.total ? mapContent / view.total : 0
  const range = Math.max(0, view.total - view.height)
  // Se la minimappa è più alta del riquadro scorre anche lei, in proporzione al testo.
  const mapOffset = range ? (view.top / range) * Math.max(0, mapContent - mapHeight) : 0
  const scrollFromMap = (e: PointerEvent<HTMLDivElement>) => {
    const el = area.current
    const box = mapRef.current?.getBoundingClientRect()
    if (!el || !box || !ratio) return
    const y = (e.clientY - box.top + mapOffset) / ratio
    el.scrollTop = Math.max(0, y - el.clientHeight / 2)
  }

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden bg-transparent">
      <div className="relative min-w-0 flex-1">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 border-slate-800 border-r"
          style={{ width: gutter }}
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            ref={layer}
            className={`${FONT} py-4 text-slate-200`}
            style={{
              paddingLeft: padLeft,
              paddingRight: `calc(1rem + ${scrollbar}px)`,
              tabSize: 2,
            }}
          >
            {editorLines}
          </div>
        </div>
        <textarea
          ref={area}
          aria-label={ariaLabel}
          spellCheck={false}
          wrap="soft"
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          className={`${FONT} ${WRAP} absolute inset-0 h-full w-full resize-none overflow-y-auto overflow-x-hidden border-0 bg-transparent py-4 pr-4 text-transparent outline-none placeholder:text-slate-500`}
          style={{
            caretColor: 'var(--c-text)',
            tabSize: 2,
            paddingLeft: padLeft,
          }}
          placeholder={placeholder}
          value={value}
          onChange={(e) => {
            syncCaret(e.currentTarget)
            onChange(e.target.value)
          }}
          onSelect={(e) => syncCaret(e.currentTarget)}
          onKeyDown={onKeyDown}
          onScroll={measure}
        />
      </div>
      {showMap && (
        <div
          ref={mapRef}
          aria-hidden="true"
          className="relative w-28 shrink-0 cursor-pointer select-none overflow-hidden border-slate-800 border-l"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            scrollFromMap(e)
          }}
          onPointerMove={(e) => e.buttons === 1 && scrollFromMap(e)}
        >
          <div
            ref={mapInner}
            className={`${FONT} pointer-events-none origin-top-left whitespace-pre px-4 pt-4 text-slate-300 opacity-80`}
            style={{
              transform: `translateY(${-mapOffset}px) scale(${MAP_SCALE})`,
              width: `${100 / MAP_SCALE}%`,
            }}
          >
            {mapLines}
          </div>
          {view.total > view.height && (
            <div
              className="pointer-events-none absolute inset-x-0 bg-slate-400/15"
              style={{
                top: view.top * ratio - mapOffset,
                height: Math.max(8, view.height * ratio),
              }}
            />
          )}
        </div>
      )}
    </div>
  )
}
