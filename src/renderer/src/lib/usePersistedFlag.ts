import { type Dispatch, type SetStateAction, useEffect, useState } from 'react'

/** Booleano ricordato in localStorage (es. un pannello aperto o chiuso); senza localStorage vale per la sessione. */
export function usePersistedFlag(
  key: string,
  fallback: boolean,
): [boolean, Dispatch<SetStateAction<boolean>>] {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? fallback : raw === '1'
    } catch {
      return fallback
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, value ? '1' : '0')
    } catch {
      // nulla da fare: lo stato resta in memoria
    }
  }, [key, value])
  return [value, setValue]
}
