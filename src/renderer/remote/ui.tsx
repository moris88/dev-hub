// Stili e piccoli componenti della SPA remota (stesso stile quadrato dell'app, pensato per il tocco).
import { type ReactNode, useCallback, useEffect, useState } from 'react'

export const btn =
  'inline-flex min-h-10 items-center justify-center gap-2 border border-slate-700 px-3 py-2 text-sm text-slate-200 active:bg-slate-800 disabled:opacity-40'
export const btnPrimary =
  'inline-flex min-h-10 items-center justify-center gap-2 bg-emerald-500 px-3 py-2 text-sm font-medium text-slate-950 active:bg-emerald-400 disabled:opacity-40'
export const btnDanger =
  'inline-flex min-h-10 items-center justify-center gap-2 border border-red-900 px-3 py-2 text-sm text-red-300 active:bg-red-950/50'
export const field =
  'w-full border border-slate-700 bg-slate-900 px-3 py-2 text-base text-slate-100 outline-none focus:border-emerald-500'
export const row =
  'flex w-full items-center gap-3 border-slate-800 border-b px-3 py-3 text-left active:bg-slate-900'

export const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** Carica un dato dall'API e lo ricarica a richiesta. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(() => {
    setError(null)
    load()
      .then(setData)
      .catch((e: unknown) => setError(errorText(e)))
  }, [load])
  useEffect(reload, [reload])
  return { data, error, reload }
}

export function Message({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'error' }) {
  return (
    <p
      className={
        tone === 'error'
          ? 'm-3 border border-red-800 bg-red-950/40 p-3 text-red-300 text-sm'
          : 'p-6 text-center text-slate-500 text-sm'
      }
    >
      {children}
    </p>
  )
}

/** Barra in cima a un dettaglio: indietro + azioni. */
export function DetailBar({ onBack, children }: { onBack: () => void; children?: ReactNode }) {
  return (
    <div className="sticky top-0 z-10 flex items-center gap-2 border-slate-800 border-b bg-slate-950 p-2">
      <button type="button" className={btn} onClick={onBack}>
        ← Indietro
      </button>
      <div className="ml-auto flex gap-2">{children}</div>
    </div>
  )
}

export function Label({ text, children }: { text: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-slate-400 text-sm">
      <span className="block">{text}</span>
      {children}
    </label>
  )
}
