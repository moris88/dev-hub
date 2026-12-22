import { type ChartColors, chartColors, isDarkPrefs, type ThemePrefs } from '@shared/theme'
import { useEffect, useMemo, useState } from 'react'
import { loadTheme, THEME_CHANGED_EVENT } from './theme'

const systemQuery = () =>
  typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null

/** Colori delle serie dei grafici, dal primario scelto in Aspetto; si aggiornano al cambio di tema. */
export function useChartColors(): ChartColors {
  const [prefs, setPrefs] = useState<ThemePrefs>(loadTheme)
  const [systemDark, setSystemDark] = useState(() => systemQuery()?.matches ?? true)

  useEffect(() => {
    const query = systemQuery()
    const syncPrefs = () => setPrefs(loadTheme())
    const syncSystem = () => setSystemDark(query?.matches ?? true)
    window.addEventListener(THEME_CHANGED_EVENT, syncPrefs)
    window.addEventListener('storage', syncPrefs)
    query?.addEventListener?.('change', syncSystem)
    return () => {
      window.removeEventListener(THEME_CHANGED_EVENT, syncPrefs)
      window.removeEventListener('storage', syncPrefs)
      query?.removeEventListener?.('change', syncSystem)
    }
  }, [])

  return useMemo(() => chartColors(prefs, new Date(), isDarkPrefs(prefs, systemDark)), [prefs, systemDark])
}
