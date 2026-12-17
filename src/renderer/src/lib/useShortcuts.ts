import { DEFAULT_SHORTCUTS, type ShortcutSettings } from '@shared/shortcuts'
import { useAtomValue } from 'jotai'
import { settingsAtom } from '../store/atoms'

/** Le scorciatoie dell'app come impostate in Impostazioni → Scorciatoie. */
export function useShortcuts(): ShortcutSettings {
  // il fallback copre le finestre con impostazioni incomplete (es. test e mock)
  return useAtomValue(settingsAtom).shortcuts ?? DEFAULT_SHORTCUTS
}
