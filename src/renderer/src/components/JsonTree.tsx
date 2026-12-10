import { ChevronDown, ChevronRight, Copy } from 'lucide-react'
import { memo, useState } from 'react'
import { btnSecondary, useToast } from './ui'

/** Figli mostrati per volta quando l'utente apre un nodo. */
const PAGE = 100
/** Figli mostrati nei nodi aperti in automatico (profondità iniziale o «Espandi»): pochi, per non bloccare. */
const AUTO_PAGE = 20
const DEFAULT_DEPTH = 2
/** «Espandi» apre al massimo questi livelli in più: oltre si apre a mano. */
const EXPAND_DEPTH = 5
/** Oltre questa lunghezza una stringa si mostra tagliata, con «mostra tutto». */
const STRING_PREVIEW = 300

type Json = unknown
type Container = Record<string, Json> | Json[]

const isContainer = (v: Json): v is Container => typeof v === 'object' && v !== null

const sizeOf = (v: Container): number => (Array.isArray(v) ? v.length : Object.keys(v).length)

/** Solo i primi `n` figli: non si scorre tutto l'oggetto o l'array per mostrarne una pagina. */
function firstEntries(v: Container, n: number): [string, Json][] {
  if (Array.isArray(v)) return v.slice(0, n).map((x, i) => [String(i), x])
  const out: [string, Json][] = []
  for (const k in v) {
    if (out.length >= n) break
    if (Object.hasOwn(v, k)) out.push([k, v[k]])
  }
  return out
}

const summary = (v: Container): string => {
  const n = sizeOf(v)
  return Array.isArray(v)
    ? `${n} ${n === 1 ? 'elemento' : 'elementi'}`
    : `${n} ${n === 1 ? 'chiave' : 'chiavi'}`
}

const pathOf = (parent: string, key: string, parentIsArray: boolean): string =>
  parentIsArray
    ? `${parent}[${key}]`
    : /^[A-Za-z_$][\w$]*$/.test(key)
      ? `${parent}.${key}`
      : `${parent}[${JSON.stringify(key)}]`

function LongString({ value }: { value: string }) {
  const [full, setFull] = useState(false)
  const text = JSON.stringify(full ? value : value.slice(0, STRING_PREVIEW))
  return (
    <span className="break-all text-[var(--tok-string)]">
      {full ? text : `${text.slice(0, -1)}…"`}
      <button
        type="button"
        className="ml-2 text-emerald-400 text-xs hover:underline"
        onClick={() => setFull(!full)}
      >
        {full ? 'riduci' : `mostra tutto (${value.length.toLocaleString('it-IT')} caratteri)`}
      </button>
    </span>
  )
}

function Primitive({ value }: { value: Json }) {
  if (typeof value === 'string')
    return value.length > STRING_PREVIEW ? (
      <LongString value={value} />
    ) : (
      <span className="break-all text-[var(--tok-string)]">{JSON.stringify(value)}</span>
    )
  if (typeof value === 'number') return <span className="text-[var(--tok-number)]">{String(value)}</span>
  if (typeof value === 'boolean') return <span className="text-[var(--tok-constant)]">{String(value)}</span>
  return <span className="text-[var(--tok-constant)]">null</span>
}

interface NodeProps {
  label: string | null
  value: Json
  path: string
  depth: number
  inArray: boolean
  /** Profondità fino a cui i nodi partono aperti. */
  openDepth: number
}

/** Ogni nodo tiene il proprio stato: aprirne uno ridisegna solo il suo ramo. */
const Node = memo(function Node({ label, value, path, depth, inArray, openDepth }: NodeProps) {
  const auto = depth < openDepth
  const [open, setOpen] = useState(auto)
  const [shown, setShown] = useState(auto ? AUTO_PAGE : PAGE)
  // Un nodo aperto a mano fa partire i figli dal livello successivo come «chiusi».
  const [childDepth, setChildDepth] = useState(openDepth)

  const key =
    label === null ? null : (
      <>
        <span className={inArray ? 'text-slate-500' : 'text-[var(--tok-variable)]'}>
          {inArray ? label : JSON.stringify(label)}
        </span>
        <span className="text-slate-500">: </span>
      </>
    )

  if (!isContainer(value))
    return (
      <div className="py-px pl-5 font-mono text-sm" title={path}>
        {key}
        <Primitive value={value} />
      </div>
    )

  const isArray = Array.isArray(value)
  const [openBr, closeBr] = isArray ? ['[', ']'] : ['{', '}']
  const total = sizeOf(value)
  const toggle = () => {
    if (!open && shown < PAGE) setShown(PAGE)
    if (!open) setChildDepth(depth + 1)
    setOpen(!open)
  }

  return (
    <div className="font-mono text-sm">
      <div className="flex items-start py-px" title={path}>
        <button
          type="button"
          className="mt-0.5 mr-1 shrink-0 text-slate-400 hover:text-white"
          aria-expanded={open}
          aria-label={`${open ? 'Chiudi' : 'Apri'} ${label ?? 'radice'}`}
          onClick={toggle}
        >
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>
        <span>
          {key}
          <span className="text-slate-400">{openBr}</span>
          {!open && (
            <>
              <span className="text-slate-500"> … </span>
              <span className="text-slate-400">{closeBr}</span>
            </>
          )}
          <span className="ml-2 text-slate-500 text-xs">{summary(value)}</span>
          {open && total > 0 && depth + 1 >= childDepth && (
            <button
              type="button"
              className="ml-2 text-emerald-400 text-xs hover:underline"
              onClick={() => setChildDepth(depth + 1 + EXPAND_DEPTH)}
            >
              espandi
            </button>
          )}
        </span>
      </div>
      {open && (
        <>
          <div className="ml-[7px] border-slate-800 border-l pl-3">
            {firstEntries(value, shown).map(([k, v]) => (
              <Node
                key={`${k}:${childDepth}`}
                label={k}
                value={v}
                path={pathOf(path, k, isArray)}
                depth={depth + 1}
                inArray={isArray}
                openDepth={childDepth}
              />
            ))}
            {total > shown && (
              <button
                type="button"
                className="py-1 pl-5 text-emerald-400 text-xs hover:underline"
                onClick={() => setShown(shown + PAGE)}
              >
                Mostra altri {Math.min(PAGE, total - shown)} di {total - shown}
              </button>
            )}
          </div>
          <div className="pl-5 text-slate-400">{closeBr}</div>
        </>
      )}
    </div>
  )
})

/** Albero JSON navigabile: oggetti e array si aprono e si chiudono, i valori sono colorati per tipo. */
export function JsonTree({ value }: { value: Json }) {
  const toast = useToast()
  // Cambiare profondità ricrea l'albero (chiave nuova): ogni nodo riparte dal suo stato iniziale.
  const [view, setView] = useState({ depth: DEFAULT_DEPTH, gen: 0 })

  return (
    <section aria-label="Albero JSON" className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={btnSecondary}
          title={`Apre ${EXPAND_DEPTH} livelli; i nodi più profondi si aprono a mano`}
          onClick={() => setView((v) => ({ depth: EXPAND_DEPTH, gen: v.gen + 1 }))}
        >
          Espandi {EXPAND_DEPTH} livelli
        </button>
        <button
          type="button"
          className={btnSecondary}
          onClick={() => setView((v) => ({ depth: 1, gen: v.gen + 1 }))}
        >
          Comprimi tutto
        </button>
        <button
          type="button"
          className={btnSecondary}
          onClick={() =>
            // Il testo si genera solo qui: per un JSON grande farlo a ogni render rallenterebbe.
            void navigator.clipboard
              .writeText(JSON.stringify(value, null, 2))
              .then(() => toast('success', 'Copiato negli appunti.'))
              .catch(() => toast('error', 'Copia non riuscita.'))
          }
        >
          <Copy size={14} /> Copia
        </button>
      </div>
      <div className="max-h-[32rem] overflow-auto border border-slate-800 bg-slate-950/40 p-3">
        <Node
          key={view.gen}
          label={null}
          value={value}
          path="$"
          depth={0}
          inArray={false}
          openDepth={view.depth}
        />
      </div>
    </section>
  )
}
