import { useSetAtom } from 'jotai'
import { ArrowLeft, Trash2, X } from 'lucide-react'
import { type ComponentType, type ReactNode, useCallback, useEffect, useState } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { type Toast, toastsAtom } from '../store/atoms'

export const field =
  'w-full border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-emerald-400 disabled:opacity-40'
/** Come `field` ma senza larghezza piena: da usare con una larghezza fissa (w-36, w-48…). */
export const fieldFixed = field.replace('w-full ', '')
export const btnPrimary =
  'press inline-flex items-center justify-center gap-2 bg-emerald-400 px-4 py-2 text-sm font-semibold text-on-accent hover:brightness-110 disabled:opacity-40'
/** Torna dal dettaglio a tutta larghezza alla lista da cui si è aperto. */
export function BackToList({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className={btnSecondary} onClick={onClick}>
      <ArrowLeft size={14} /> {label}
    </button>
  )
}

export const btnSecondary =
  'press inline-flex items-center justify-center gap-2 border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:border-emerald-400 hover:text-white disabled:opacity-40'
export const btnDanger =
  'press inline-flex items-center justify-center gap-2 border border-red-900 px-3 py-2 text-sm text-red-300 hover:bg-red-950/50 disabled:opacity-40'
export const iconBtn = 'press p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-40'
export const iconBtnDanger =
  'press p-1.5 text-slate-500 hover:bg-red-950/40 hover:text-red-300 disabled:opacity-40'

/** Voce di un menu verticale (barra laterale, categorie delle impostazioni, strumenti). */
export const navItem = (active: boolean): string =>
  `flex w-full items-center gap-2.5 border-l-2 px-3 py-2 text-left text-sm ${
    active
      ? 'nav-active border-emerald-400 bg-slate-800 text-white'
      : 'border-transparent text-slate-400 hover:bg-slate-900 hover:text-slate-100'
  }`

/** Riquadro selezionabile di un elenco (documenti, conversazioni…). */
export const listItem = (active: boolean): string =>
  `border ${
    active
      ? 'border-emerald-700 bg-emerald-950/40 text-white'
      : 'border-slate-800 text-slate-300 hover:border-slate-600'
  }`

/** Pulsante a scelta (filtri, modalità): evidenziato quando è attivo. */
/** Contenitore di ogni lista di elementi: stesso bordo in tutte le sezioni. */
export const listBox = 'list-stagger border border-slate-800'

/** Riga di una lista: selezione a sinistra, azioni (icone) a destra, stesso hover e stesso cestino ovunque. */
export function ListRow({
  active = false,
  leading,
  title,
  subtitle,
  onSelect,
  actions,
  onDelete,
  deleteDisabled = false,
  deleteLabel = 'Sposta nel cestino',
  wrap = false,
}: {
  active?: boolean
  /** Elemento a sinistra della riga (es. una casella di selezione). */
  leading?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  /** Se presente il titolo diventa un pulsante che seleziona la riga. */
  onSelect?: () => void
  /** Altre icone prima del cestino (es. modifica). */
  actions?: ReactNode
  onDelete?: () => void
  deleteDisabled?: boolean
  deleteLabel?: string
  /** Titolo e sottotitolo su più righe invece di troncarli (menu stretti). */
  wrap?: boolean
}) {
  const body = (
    <>
      <span className={`block ${wrap ? 'wrap-break-word' : 'truncate'}`}>{title}</span>
      {subtitle !== undefined && (
        <span className={`block text-slate-500 text-xs ${wrap ? 'wrap-break-word' : 'truncate'}`}>
          {subtitle}
        </span>
      )}
    </>
  )
  return (
    <li
      className={`flex items-center gap-1 border-slate-800 border-b last:border-b-0 ${
        active ? 'bg-slate-800' : 'hover:bg-slate-900'
      }`}
    >
      {leading && <span className="flex shrink-0 items-center pl-3">{leading}</span>}
      {onSelect ? (
        <button
          type="button"
          onClick={onSelect}
          aria-current={active ? 'true' : undefined}
          className={`min-w-0 flex-1 px-3 py-2 text-left text-sm ${active ? 'text-slate-100' : 'text-slate-300'}`}
        >
          {body}
        </button>
      ) : (
        <div className="min-w-0 flex-1 px-3 py-2 text-sm text-slate-300">{body}</div>
      )}
      {actions}
      {onDelete && (
        <button
          type="button"
          className={iconBtnDanger}
          title={deleteLabel}
          aria-label={typeof title === 'string' ? `${deleteLabel}: ${title}` : deleteLabel}
          disabled={deleteDisabled}
          onClick={onDelete}
        >
          <Trash2 size={15} />
        </button>
      )}
    </li>
  )
}

/** Cestino da una riga di lista: chiede conferma con il nome dell'elemento, poi esegue l'azione. */
export function confirmTrash(kind: string, name: string, action: () => void): void {
  void askConfirm({
    title: `Spostare ${kind} «${name}» nel cestino?`,
    text: 'Potrai ripristinarlo dal Cestino.',
    confirmLabel: 'Sposta nel cestino',
    danger: true,
  }).then((ok) => {
    if (ok) action()
  })
}

export const chip = (active: boolean, small = false): string =>
  `border ${small ? 'px-2 py-0.5 text-xs' : 'px-3 py-1.5 text-sm'} ${
    active
      ? 'border-emerald-400 bg-emerald-400/10 text-white'
      : 'border-slate-700 text-slate-300 hover:border-emerald-400'
  }`

/** Link e immagini ammessi nel Markdown: SVG incorporati e allegati `devhub-att:<proprietario>/<id>`. */
export function markdownUrl(url: string): string {
  if (url.startsWith('data:image/svg+xml;base64,') || url.startsWith('devhub-att:')) return url
  return /^(https?:|mailto:|tel:|#|\/|[^:]*$)/.test(url) ? url : ''
}

/** Immagine allegata a un task, nota o altro elemento: legge i byte dal main e li mostra come blob. */
function AttachedImage({ src, alt }: { src: string; alt?: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const [owner, id] = src.slice('devhub-att:'.length).split('/')
    if (!owner || !id) return
    let objectUrl: string | null = null
    let cancelled = false
    void window.desktop.attachments
      .read(owner, id)
      .then((bytes) => {
        if (cancelled) return
        const head = new TextDecoder().decode(bytes.slice(0, 64)).trimStart()
        objectUrl = URL.createObjectURL(
          new Blob([bytes as BlobPart], {
            type: head.startsWith('<') ? 'image/svg+xml' : '',
          }),
        )
        setUrl(objectUrl)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [src])
  if (!url) return <span className="text-slate-500 text-xs">{alt || 'Immagine'}</span>
  return <img src={url} alt={alt ?? ''} className="max-w-full" />
}

export const markdownComponents: Components = {
  // I link esterni si aprono nel browser di sistema: la finestra dell'app non naviga mai via.
  a: ({ href, children }) =>
    href && /^https?:/.test(href) ? (
      <a href={href} target="_blank" rel="noreferrer">
        {children}
      </a>
    ) : (
      <a href={href}>{children}</a>
    ),
  img: ({ src, alt }) =>
    src?.startsWith('devhub-att:') ? (
      <AttachedImage src={src} alt={alt} />
    ) : (
      <img src={src} alt={alt ?? ''} className="max-w-full" />
    ),
}

export function Markdown({ children, className = '' }: { children: string; className?: string }) {
  return (
    <div className={`md ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} urlTransform={markdownUrl} components={markdownComponents}>
        {children}
      </ReactMarkdown>
    </div>
  )
}

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide = false,
  xl = false,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
  /** Finestra quasi a tutto schermo (per i campi di testo ingranditi). */
  xl?: boolean
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="veil-in fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`pop-in flex max-h-[90vh] w-full flex-col border border-slate-700 bg-slate-900 shadow-2xl ${xl ? 'h-[90vh] max-w-6xl' : wide ? 'max-w-3xl' : 'max-w-lg'}`}
      >
        <div className="flex items-center justify-between border-slate-800 border-b px-5 py-3">
          <h2 className="font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Chiudi" className={iconBtn}>
            <X size={18} />
          </button>
        </div>
        <div
          className={`min-h-0 min-w-0 flex-1 px-5 py-4 ${xl ? 'flex flex-col overflow-hidden' : 'overflow-x-hidden overflow-y-auto'}`}
        >
          {children}
        </div>
        {footer && <div className="flex justify-end gap-2 border-slate-800 border-t px-5 py-3">{footer}</div>}
      </section>
    </div>
  )
}

export function Confirm({
  title,
  text,
  confirmLabel = 'Conferma',
  danger = false,
  onConfirm,
  onClose,
}: {
  title: string
  text: ReactNode
  confirmLabel?: string
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
          <button
            type="button"
            className={danger ? btnDanger : btnPrimary}
            onClick={() => {
              onConfirm()
              onClose()
            }}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="text-slate-300 text-sm">{text}</div>
    </Modal>
  )
}

export function Label({
  text,
  children,
  className = '',
}: {
  text: string
  children: ReactNode
  className?: string
}) {
  return (
    <label className={`block font-medium text-slate-400 text-xs ${className}`}>
      {text}
      <div className="mt-1.5 font-normal">{children}</div>
    </label>
  )
}

export function Badge({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <span
      className="inline-flex items-center gap-1 border border-slate-700 px-1.5 py-0.5 font-medium text-[11px] text-slate-300"
      style={color ? { borderColor: `${color}88`, color } : undefined}
    >
      {children}
    </span>
  )
}

/** Tag (#etichetta): colore derivato dal primario ma spostato di tonalità, per distinguersi dai bottoni. */
export function Tag({ children, onNote = false }: { children: ReactNode; onNote?: boolean }) {
  return (
    <span
      className={`${onNote ? 'tag-on-note' : 'tag'} inline-flex items-center px-1.5 py-0.5 font-medium text-[11px]`}
    >
      {children}
    </span>
  )
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="font-semibold text-slate-200">{children}</h2>
}

export interface TabItem<T extends string> {
  id: T
  label: string
  icon?: ComponentType<{ size?: number }>
  /** Un numero diventa una pillola (nascosta a zero, «99+» oltre il limite); altrimenti il nodo è mostrato com'è. */
  badge?: ReactNode
  /** Etichetta accessibile della pillola numerica (es. «3 file modificati»). */
  badgeLabel?: string
  /** Scheda non selezionabile finché la condizione non è vera. */
  disabled?: boolean
  /** Suggerimento mostrato sulla scheda disabilitata. */
  disabledTitle?: string
}

/**
 * Colori dei diff: verde = riga aggiunta, rosso = riga tolta. Fissi: non usano `emerald-*`,
 * che segue il colore primario scelto nelle impostazioni (con un primario rosso si confonderebbero).
 */
export const diffTone = {
  add: 'bg-green-500/15 text-green-300',
  del: 'bg-red-500/15 text-red-300',
  addText: 'text-green-300',
  delText: 'text-red-300',
}

/** Schede orizzontali: stesso aspetto in Progetti e task, Planner e Stime. `inline` = dentro un contenuto. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  inline = false,
}: {
  tabs: TabItem<T>[]
  value: T
  onChange: (id: T) => void
  label?: string
  inline?: boolean
}) {
  return (
    <nav
      aria-label={label}
      className={`flex shrink-0 gap-1 overflow-x-auto border-slate-800 border-b ${inline ? '' : 'bg-slate-900 px-6'}`}
    >
      {tabs.map(({ id, label: text, icon: Icon, badge, badgeLabel, disabled, disabledTitle }) => (
        <button
          key={id}
          type="button"
          disabled={disabled}
          title={disabled ? disabledTitle : undefined}
          aria-current={value === id ? 'page' : undefined}
          onClick={() => onChange(id)}
          className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-40 ${
            value === id
              ? 'border-emerald-400 text-white'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          {Icon && <Icon size={16} />}
          {text}
          {typeof badge === 'number'
            ? badge > 0 && (
                <span
                  key={badge}
                  role="img"
                  aria-label={badgeLabel}
                  className="badge-pop ml-0.5 min-w-5 rounded-full bg-emerald-400/20 px-1.5 text-center font-medium text-emerald-300 text-xs tabular-nums"
                >
                  {badge > 99 ? '99+' : badge}
                </span>
              )
            : badge}
        </button>
      ))}
    </nav>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rise-in border border-slate-800 border-dashed px-4 py-8 text-center text-slate-500 text-sm">
      {children}
    </p>
  )
}

export function PageHeader({
  title,
  text,
  children,
}: {
  title: string
  text?: string
  children?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-slate-800 border-b pb-4">
      <div>
        <h1 className="font-semibold text-xl">{title}</h1>
        {text && <p className="mt-1 text-slate-400 text-sm">{text}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}

/** Mostra un avviso temporaneo in basso a destra. */
export function useToast() {
  const setToasts = useSetAtom(toastsAtom)
  return useCallback(
    (kind: Toast['kind'], text: string) =>
      setToasts((all) => [...all, { id: crypto.randomUUID(), kind, text }]),
    [setToasts],
  )
}

const TOAST_TONE: Record<Toast['kind'], string> = {
  info: 'border-sky-400 bg-sky-950/90 text-sky-100',
  success: 'border-emerald-400 bg-emerald-950/90 text-emerald-100',
  error: 'border-red-400 bg-red-950/90 text-red-100',
}

export function Toaster({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: string) => void }) {
  useEffect(() => {
    if (!toasts.length) return
    const timers = toasts.map((t) => setTimeout(() => dismiss(t.id), t.kind === 'error' ? 9000 : 4500))
    return () => timers.forEach(clearTimeout)
  }, [toasts, dismiss])
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-60 flex w-96 max-w-[90vw] flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`toast-in pointer-events-auto flex items-start gap-3 border-l-2 px-4 py-3 text-sm shadow-xl ${TOAST_TONE[t.kind]}`}
        >
          <span className="flex-1">{t.text}</span>
          <button type="button" aria-label="Chiudi avviso" onClick={() => dismiss(t.id)}>
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}

interface DialogRequest {
  title: string
  text: ReactNode
  confirmLabel?: string
  danger?: boolean
  /** Solo un pulsante «OK»: è un avviso, non una domanda. */
  notice?: boolean
  /** Terzo pulsante, oltre a conferma e «Annulla» (es. «Chiudi app»). */
  altLabel?: string
  altDanger?: boolean
  resolve: (answer: DialogAnswer) => void
}

/** «confirm» = pulsante di conferma, «alt» = terzo pulsante, «cancel» = Annulla o chiusura. */
export type DialogAnswer = 'confirm' | 'alt' | 'cancel'
let openDialog: ((request: DialogRequest) => void) | null = null
/** Richieste arrivate prima del DialogHost: restano in coda, senza ricorrere a window.confirm/alert. */
const waitingDialogs: DialogRequest[] = []

function showDialog(request: DialogRequest): void {
  if (openDialog) openDialog(request)
  else waitingDialogs.push(request)
}

/** Chiede conferma con lo stesso popup dell'app (al posto di window.confirm). */
export function askConfirm(options: {
  title: string
  text: ReactNode
  confirmLabel?: string
  danger?: boolean
}): Promise<boolean> {
  return new Promise((resolve) =>
    showDialog({
      ...options,
      resolve: (answer) => resolve(answer === 'confirm'),
    }),
  )
}

/** Popup con tre scelte: conferma, terzo pulsante e Annulla. */
export function askChoice(options: {
  title: string
  text: ReactNode
  confirmLabel: string
  altLabel: string
  altDanger?: boolean
}): Promise<DialogAnswer> {
  return new Promise((resolve) => showDialog({ ...options, resolve }))
}

/** Mostra un avviso con lo stesso popup dell'app (al posto di window.alert). */
export function showAlert(title: string, text: ReactNode): Promise<void> {
  return new Promise((resolve) =>
    showDialog({
      title,
      text,
      notice: true,
      confirmLabel: 'OK',
      resolve: () => resolve(),
    }),
  )
}

/** Va montato una volta per finestra: mostra i popup richiesti con askConfirm e showAlert. */
export function DialogHost() {
  const [queue, setQueue] = useState<DialogRequest[]>([])
  useEffect(() => {
    openDialog = (request) => setQueue((all) => [...all, request])
    for (const request of waitingDialogs.splice(0)) openDialog(request)
    return () => {
      openDialog = null
    }
  }, [])
  const current = queue[0]
  if (!current) return null
  const finish = (answer: DialogAnswer) => {
    current.resolve(answer)
    setQueue((all) => all.slice(1))
  }
  return (
    <Modal
      key={queue.length}
      title={current.title}
      onClose={() => finish('cancel')}
      footer={
        <>
          {!current.notice && (
            <button type="button" className={btnSecondary} onClick={() => finish('cancel')}>
              Annulla
            </button>
          )}
          {current.altLabel && (
            <button
              type="button"
              className={current.altDanger ? btnDanger : btnSecondary}
              onClick={() => finish('alt')}
            >
              {current.altLabel}
            </button>
          )}
          <button
            type="button"
            className={current.danger ? btnDanger : btnPrimary}
            onClick={() => finish('confirm')}
          >
            {current.confirmLabel ?? 'Conferma'}
          </button>
        </>
      }
    >
      <div className="text-slate-300 text-sm">{current.text}</div>
    </Modal>
  )
}
