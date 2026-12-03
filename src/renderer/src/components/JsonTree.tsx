import { ChevronDown, ChevronRight, Copy } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { btnSecondary, useToast } from './ui'

/** Quanti figli mostrare per volta in un oggetto o array grande. */
const PAGE = 100
const DEFAULT_DEPTH = 2

type Json = unknown

const isContainer = (v: Json): v is Record<string, Json> | Json[] => typeof v === 'object' && v !== null

const entriesOf = (v: Record<string, Json> | Json[]): [string, Json][] =>
  Array.isArray(v) ? v.map((x, i) => [String(i), x]) : Object.entries(v)

const summary = (v: Record<string, Json> | Json[]): string => {
  const n = Array.isArray(v) ? v.length : Object.keys(v).length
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

function Primitive({ value }: { value: Json }) {
  if (typeof value === 'string')
    return <span className="break-all text-[var(--tok-string)]">{JSON.stringify(value)}</span>
  if (typeof value === 'number') return <span className="text-[var(--tok-number)]">{String(value)}</span>
  if (typeof value === 'boolean') return <span className="text-[var(--tok-constant)]">{String(value)}</span>
  return <span className="text-[var(--tok-constant)]">null</span>
}

interface TreeState {
  baseDepth: number
  overrides: Map<string, boolean>
  limits: Map<string, number>
}

function Node({
  label,
  value,
  path,
  depth,
  inArray,
  state,
  setState,
}: {
  label: string | null
  value: Json
  path: string
  depth: number
  inArray: boolean
  state: TreeState
  setState: (fn: (s: TreeState) => TreeState) => void
}) {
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
  const children = entriesOf(value)
  const open = state.overrides.get(path) ?? depth < state.baseDepth
  const shown = state.limits.get(path) ?? PAGE
  const toggle = () => setState((s) => ({ ...s, overrides: new Map(s.overrides).set(path, !open) }))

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
        </span>
      </div>
      {open && (
        <>
          <div className="ml-[7px] border-slate-800 border-l pl-3">
            {children.slice(0, shown).map(([k, v]) => (
              <Node
                key={k}
                label={k}
                value={v}
                path={pathOf(path, k, isArray)}
                depth={depth + 1}
                inArray={isArray}
                state={state}
                setState={setState}
              />
            ))}
            {children.length > shown && (
              <button
                type="button"
                className="py-1 pl-5 text-emerald-400 text-xs hover:underline"
                onClick={() => setState((s) => ({ ...s, limits: new Map(s.limits).set(path, shown + PAGE) }))}
              >
                Mostra altri {Math.min(PAGE, children.length - shown)} di {children.length - shown}
              </button>
            )}
          </div>
          <div className="pl-5 text-slate-400">{closeBr}</div>
        </>
      )}
    </div>
  )
}

/** Albero JSON navigabile: oggetti e array si aprono e si chiudono, i valori sono colorati per tipo. */
export function JsonTree({ value }: { value: Json }) {
  const toast = useToast()
  const [state, setStateRaw] = useState<TreeState>({
    baseDepth: DEFAULT_DEPTH,
    overrides: new Map(),
    limits: new Map(),
  })
  const setState = useCallback((fn: (s: TreeState) => TreeState) => setStateRaw(fn), [])
  const text = useMemo(() => JSON.stringify(value, null, 2), [value])

  return (
    <section aria-label="Albero JSON" className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={btnSecondary}
          onClick={() =>
            setStateRaw((s) => ({ ...s, baseDepth: Number.POSITIVE_INFINITY, overrides: new Map() }))
          }
        >
          Espandi tutto
        </button>
        <button
          type="button"
          className={btnSecondary}
          onClick={() => setStateRaw((s) => ({ ...s, baseDepth: 1, overrides: new Map() }))}
        >
          Comprimi tutto
        </button>
        <button
          type="button"
          className={btnSecondary}
          onClick={() =>
            void navigator.clipboard
              .writeText(text)
              .then(() => toast('success', 'Copiato negli appunti.'))
              .catch(() => toast('error', 'Copia non riuscita.'))
          }
        >
          <Copy size={14} /> Copia
        </button>
      </div>
      <div className="max-h-[32rem] overflow-auto border border-slate-800 bg-slate-950/40 p-3">
        <Node
          label={null}
          value={value}
          path="$"
          depth={0}
          inArray={false}
          state={state}
          setState={setState}
        />
      </div>
    </section>
  )
}
