import { DEFAULT_TRAY, normalizeTray, TRAY_ITEMS } from '@shared/tray'
import { describe, expect, it, vi } from 'vitest'
import { buildTrayMenu } from '../src/main/tray-menu'

describe('voci del menu dell’area di notifica', () => {
  it('senza valore valido torna al predefinito', () => {
    expect(normalizeTray(undefined)).toEqual(DEFAULT_TRAY)
    expect(normalizeTray({ items: 'x' })).toEqual(DEFAULT_TRAY)
  })
  it('scarta id sconosciuti e doppioni, tiene l’ordine; la lista vuota è valida', () => {
    const [a, b] = TRAY_ITEMS
    expect(normalizeTray({ items: [b?.id, 'boh', a?.id, b?.id, 3] }).items).toEqual([b?.id, a?.id])
    expect(normalizeTray({ items: [] }).items).toEqual([])
  })
  it('il menu ha le voci scelte e poi «Esci»', () => {
    const run = vi.fn()
    const quit = vi.fn()
    const menu = buildTrayMenu(['quick', 'inesistente', 'open-app'], run, quit)
    expect(menu.map((m) => m.label ?? m.type)).toEqual([
      TRAY_ITEMS.find((i) => i.id === 'quick')?.label,
      'Apri Dev Hub',
      'separator',
      'Esci',
    ])
    menu[1]?.click?.(undefined as never, undefined, undefined as never)
    expect(run).toHaveBeenCalledWith('open-app')
    expect(buildTrayMenu([], run, quit).map((m) => m.label)).toEqual(['Esci'])
  })
})

describe('voci «Apri …»', () => {
  it('ogni sezione ha una voce nel menu con un id univoco', async () => {
    const { TRAY_SECTIONS } = await import('@shared/tray')
    const ids = TRAY_ITEMS.map((i) => i.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const s of TRAY_SECTIONS) expect(ids).toContain(s.id)
    expect(normalizeTray({ items: ['open-git', 'open-docs'] }).items).toEqual(['open-git', 'open-docs'])
  })
})
