import { type Season, seasonOn } from '@shared/seasons'
import { THEME_STORAGE_KEY, type ThemePrefs } from '@shared/theme'
import { useEffect, useState } from 'react'
import { loadTheme, THEME_CHANGED_EVENT } from './theme'

/** Stagione in corso per il tema stagionale dell'utente, o null. Si aggiorna al cambio preferenze e ogni ora. */
export function useSeason(): Season | null {
  const [season, setSeason] = useState<Season | null>(() => currentSeason())

  useEffect(() => {
    const refresh = () => setSeason(currentSeason())
    const onStorage = (e: StorageEvent) => e.key === THEME_STORAGE_KEY && refresh()
    window.addEventListener('storage', onStorage)
    window.addEventListener(THEME_CHANGED_EVENT, refresh)
    const timer = window.setInterval(refresh, 60 * 60 * 1000)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(THEME_CHANGED_EVENT, refresh)
      window.clearInterval(timer)
    }
  }, [])

  return season
}

function currentSeason(): Season | null {
  const prefs: ThemePrefs = loadTheme()
  return prefs.seasonal ? seasonOn(new Date()) : null
}
