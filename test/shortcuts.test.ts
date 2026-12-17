import { describe, expect, it } from 'vitest'
import {
  checkShortcut,
  DEFAULT_QUICK_SHORTCUT,
  DEFAULT_SHORTCUTS,
  matchesShortcut,
  normalizeShortcut,
  parseShortcut,
  SHORTCUT_ACTIONS,
  shortcutFromEvent,
  shortcutLabel,
} from '../src/shared/shortcuts'

const ev = (
  key: string,
  mods: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', boolean>> = {},
) => ({
  key,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...mods,
})

describe('scorciatoie', () => {
  it('accetta Ctrl o Alt con un tasto e restituisce la forma canonica', () => {
    expect(checkShortcut('ctrl+k')).toEqual({ ok: true, value: 'CommandOrControl+K' })
    expect(checkShortcut('Alt+Shift+n')).toEqual({ ok: true, value: 'Alt+Shift+N' })
    expect(checkShortcut('CommandOrControl+Alt+N')).toEqual({ ok: true, value: 'CommandOrControl+Alt+N' })
  })

  it('rifiuta combinazioni senza Ctrl o Alt, tasti sconosciuti e modificatori Win/Cmd', () => {
    expect(checkShortcut('Shift+K').ok).toBe(false)
    expect(checkShortcut('F5').ok).toBe(false)
    expect(checkShortcut('Super+K').ok).toBe(false)
    expect(checkShortcut('Ctrl+Foo').ok).toBe(false)
    expect(checkShortcut('Ctrl+').ok).toBe(false)
  })

  it('rifiuta le combinazioni riservate', () => {
    expect(checkShortcut('Ctrl+C').ok).toBe(false)
    expect(checkShortcut('Ctrl+Z').ok).toBe(false)
  })

  it('riconosce tasti speciali e F-keys', () => {
    expect(parseShortcut('Ctrl+Space')?.key).toBe('Space')
    expect(parseShortcut('Ctrl+F12')?.key).toBe('F12')
    expect(parseShortcut('Ctrl+F25')).toBeNull()
  })

  it('normalizeShortcut torna null per valori non validi', () => {
    expect(normalizeShortcut('Ctrl+P')).toBe('CommandOrControl+P')
    expect(normalizeShortcut(42)).toBeNull()
    expect(normalizeShortcut('Shift+P')).toBeNull()
  })

  it('confronta un evento di tastiera con l’accelerator', () => {
    expect(matchesShortcut(ev('k', { ctrlKey: true }), 'CommandOrControl+K')).toBe(true)
    expect(matchesShortcut(ev('K', { ctrlKey: true }), 'CommandOrControl+K')).toBe(true)
    expect(matchesShortcut(ev('k', { ctrlKey: true, shiftKey: true }), 'CommandOrControl+K')).toBe(false)
    expect(matchesShortcut(ev('k', { ctrlKey: true, metaKey: true }), 'CommandOrControl+K')).toBe(false)
    expect(matchesShortcut(ev('ArrowUp', { altKey: true }), 'Alt+Up')).toBe(true)
  })

  it('riconosce Ctrl+Shift+F, Ctrl+F e Ctrl+Spazio senza confonderli', () => {
    expect(matchesShortcut(ev('F', { ctrlKey: true, shiftKey: true }), 'CommandOrControl+Shift+F')).toBe(true)
    expect(matchesShortcut(ev('f', { ctrlKey: true }), 'CommandOrControl+F')).toBe(true)
    expect(matchesShortcut(ev('f', { ctrlKey: true, shiftKey: true }), 'CommandOrControl+F')).toBe(false)
    expect(matchesShortcut(ev(' ', { ctrlKey: true }), 'CommandOrControl+Space')).toBe(true)
  })

  it('ricava l’accelerator dalla pressione, ignora i soli modificatori', () => {
    expect(shortcutFromEvent(ev('Control', { ctrlKey: true }))).toBeNull()
    expect(shortcutFromEvent(ev('n', { ctrlKey: true, altKey: true }))).toBe('CommandOrControl+Alt+N')
  })

  it('mostra la forma leggibile', () => {
    expect(shortcutLabel('CommandOrControl+Alt+N')).toBe('Ctrl+Alt+N')
  })

  it('i default sono tutti validi e distinti, cattura rapida compresa', () => {
    const values = [...Object.values(DEFAULT_SHORTCUTS), DEFAULT_QUICK_SHORTCUT]
    for (const v of values) expect(checkShortcut(v).ok).toBe(true)
    expect(new Set(values).size).toBe(values.length)
    expect(SHORTCUT_ACTIONS.map((a) => a.id).sort()).toEqual(Object.keys(DEFAULT_SHORTCUTS).sort())
  })

  it('Ctrl+S è ammesso come salvataggio dell’editor', () => {
    expect(checkShortcut('Ctrl+S').ok).toBe(true)
  })
})
