import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Stato locale di un elemento in modifica con salvataggio automatico (con un breve ritardo) e salvataggio
 * immediato quando il componente si chiude. Il componente va usato con `key={item.id}`.
 */
export function useAutosave<T extends { id: string }>(
  item: T,
  onSave: (item: T) => Promise<unknown>,
  onError: (error: unknown) => void,
  delayMs = 600,
) {
  const [local, setLocal] = useState(item)
  const latest = useRef(item)
  const dirty = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const save = useRef(onSave)
  const fail = useRef(onError)
  save.current = onSave
  fail.current = onError

  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    if (!dirty.current) return
    dirty.current = false
    try {
      await save.current(latest.current)
    } catch (e) {
      dirty.current = true
      fail.current(e)
    }
  }, [])

  const update = useCallback(
    (patch: Partial<T>) => {
      latest.current = { ...latest.current, ...patch }
      dirty.current = true
      setLocal(latest.current)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), delayMs)
    },
    [flush, delayMs],
  )

  useEffect(
    () => () => {
      void flush()
    },
    [flush],
  )

  return { local, update, flush }
}
