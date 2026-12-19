import {
  accentScale,
  CUSTOM_PALETTE_VARS,
  customPalette,
  DEFAULT_THEME,
  effectiveAccent,
  isDarkBase,
  normalizeTheme,
  resolveDark,
  THEME_STORAGE_KEY,
  type ThemePrefs,
  TITLE_BAR,
  tagColors,
} from '@shared/theme'

const darkQuery = () =>
  typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null

/** Preferenze salvate su questo computer (localStorage: valgono per tutte le finestre dell'app). */
export function loadTheme(): ThemePrefs {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY)
    return raw ? normalizeTheme(JSON.parse(raw)) : DEFAULT_THEME
  } catch {
    return DEFAULT_THEME
  }
}

/** Evento della stessa finestra: l'evento `storage` non arriva a chi ha salvato. */
export const THEME_CHANGED_EVENT = 'devhub:theme-changed'

export function saveTheme(prefs: ThemePrefs): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    /* archivio non disponibile: il tema vale solo per questa sessione */
  }
  window.dispatchEvent(new Event(THEME_CHANGED_EVENT))
}

/** Applica tema e accent a <html>: classe dark/light + variabili CSS della scala dell'accent. */
export function applyTheme(prefs: ThemePrefs, syncTitleBar = false): void {
  const custom = prefs.mode === 'custom'
  const dark = custom ? isDarkBase(prefs.customBg) : resolveDark(prefs.mode, darkQuery()?.matches ?? true)
  const root = document.documentElement
  root.classList.toggle('dark', dark)
  root.classList.toggle('light', !dark)
  root.classList.toggle('night', prefs.mode === 'night')
  root.style.colorScheme = dark ? 'dark' : 'light'
  // Le variabili del tema personalizzato stanno inline: vanno tolte appena si esce da quel tema.
  for (const name of CUSTOM_PALETTE_VARS) root.style.removeProperty(name)
  if (custom)
    for (const [name, value] of Object.entries(customPalette(prefs.customBg)))
      root.style.setProperty(name, value)
  const accent = effectiveAccent(prefs, new Date())
  const { shades, onAccent } = accentScale(accent, dark)
  for (const [step, value] of Object.entries(shades)) root.style.setProperty(`--color-emerald-${step}`, value)
  root.style.setProperty('--accent', shades['400'])
  root.style.setProperty('--accent-soft', shades['300'])
  root.style.setProperty('--accent-fg', onAccent)
  const tag = tagColors(accent, dark)
  root.style.setProperty('--tag', tag.fg)
  root.style.setProperty('--tag-ink', tag.ink)
  if (syncTitleBar) {
    const bar = custom
      ? { color: prefs.customBg, symbols: dark ? TITLE_BAR.dark.symbols : TITLE_BAR.light.symbols }
      : prefs.mode === 'night'
        ? TITLE_BAR.night
        : dark
          ? TITLE_BAR.dark
          : TITLE_BAR.light
    void window.desktop?.app?.setTitleBar?.(bar.color, bar.symbols)?.catch?.(() => undefined)
  }
}

/**
 * Applica il tema e lo tiene aggiornato: cambio del tema di sistema e modifiche fatte da un'altra
 * finestra. Va chiamata una volta all'avvio; restituisce la funzione per smettere di ascoltare.
 */
export function startTheme(syncTitleBar: boolean): () => void {
  applyTheme(loadTheme(), syncTitleBar)
  const query = darkQuery()
  const reapply = () => applyTheme(loadTheme(), syncTitleBar)
  const onStorage = (e: StorageEvent) => e.key === THEME_STORAGE_KEY && reapply()
  query?.addEventListener?.('change', reapply)
  window.addEventListener('storage', onStorage)
  // Il periodo di festa può cambiare a mezzanotte: ricontrolla ogni ora.
  const timer = window.setInterval(reapply, 60 * 60 * 1000)
  return () => {
    query?.removeEventListener?.('change', reapply)
    window.removeEventListener('storage', onStorage)
    window.clearInterval(timer)
  }
}
