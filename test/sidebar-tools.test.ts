import {
  isToolNavId,
  moveTool,
  normalizeSidebar,
  setToolPlacement,
  sidebarOrder,
  toolIdOf,
  toolNavId,
  toolsInTools,
} from '@shared/sidebar'
import { describe, expect, it } from 'vitest'

const ALL = [
  'dashboard',
  'board',
  'planner',
  'notes',
  'tools',
  'help',
  'settings',
  toolNavId('json'),
  toolNavId('regex'),
  toolNavId('qr'),
]

describe('id degli strumenti in sidebar', () => {
  it('prefisso e conversione avanti e indietro', () => {
    expect(toolNavId('json')).toBe('tool:json')
    expect(isToolNavId('tool:json')).toBe(true)
    expect(isToolNavId('planner')).toBe(false)
    expect(toolIdOf('tool:format-convert')).toBe('format-convert')
  })
})

describe('strumenti fuori dalla sidebar per default', () => {
  it('gli strumenti non compaiono nella sidebar finché non vengono spostati', () => {
    const prefs = normalizeSidebar(null, ALL)
    expect(prefs.order).toEqual(['planner', 'notes'])
    expect(sidebarOrder(prefs, ALL)).not.toContain('tool:json')
  })

  it('toolsInTools elenca tutti gli strumenti nell’ordine del catalogo', () => {
    const prefs = normalizeSidebar(null, ALL)
    expect(toolsInTools(prefs, ALL)).toEqual(['tool:json', 'tool:regex', 'tool:qr'])
  })
})

describe('spostamento tra sidebar e Strumenti', () => {
  it('uno strumento spostato in sidebar entra in fondo all’ordine e compare nella sidebar', () => {
    const prefs = setToolPlacement(normalizeSidebar(null, ALL), 'tool:regex', 'sidebar')
    expect(prefs.toolsInSidebar).toEqual(['tool:regex'])
    expect(prefs.order.at(-1)).toBe('tool:regex')
    expect(sidebarOrder(prefs, ALL)).toContain('tool:regex')
    expect(toolsInTools(prefs, ALL)).not.toContain('tool:regex')
  })

  it('riportare uno strumento in Strumenti lo toglie dalla sidebar e dall’ordine', () => {
    const inSidebar = setToolPlacement(normalizeSidebar(null, ALL), 'tool:regex', 'sidebar')
    const back = setToolPlacement(inSidebar, 'tool:regex', 'tools')
    expect(back.toolsInSidebar).toEqual([])
    expect(back.order).not.toContain('tool:regex')
    expect(sidebarOrder(back, ALL)).not.toContain('tool:regex')
    expect(toolsInTools(back, ALL)).toContain('tool:regex')
  })

  it('ignora lo spostamento di voci che non sono strumenti', () => {
    const prefs = normalizeSidebar(null, ALL)
    expect(setToolPlacement(prefs, 'planner', 'tools')).toBe(prefs)
  })

  it('uno strumento in sidebar si può riordinare con le altre sezioni', () => {
    let prefs = setToolPlacement(normalizeSidebar(null, ALL), 'tool:regex', 'sidebar')
    prefs = setToolPlacement(prefs, 'tool:qr', 'sidebar')
    prefs = { ...prefs, order: ['tool:qr', 'tool:regex', 'planner', 'notes'] }
    const visible = sidebarOrder(prefs, ALL).filter(
      (id) => !['dashboard', 'board', 'tools', 'help', 'settings'].includes(id),
    )
    expect(visible).toEqual(['tool:qr', 'tool:regex', 'planner', 'notes'])
  })
})

describe('ordine degli strumenti in Strumenti', () => {
  it('moveTool scambia con il vicino e non esce dai limiti', () => {
    const prefs = normalizeSidebar(null, ALL)
    const down = moveTool(prefs, 'tool:json', 1, ALL)
    expect(toolsInTools(down, ALL)).toEqual(['tool:regex', 'tool:json', 'tool:qr'])
    expect(moveTool(prefs, 'tool:json', -1, ALL)).toBe(prefs)
  })

  it('l’ordine salvato resta dopo una normalizzazione e ignora gli strumenti spostati in sidebar', () => {
    let prefs = normalizeSidebar(null, ALL)
    prefs = moveTool(prefs, 'tool:qr', -1, ALL) // qr prima di regex
    prefs = setToolPlacement(prefs, 'tool:json', 'sidebar')
    const again = normalizeSidebar(JSON.parse(JSON.stringify(prefs)), ALL)
    expect(toolsInTools(again, ALL)).toEqual(['tool:qr', 'tool:regex'])
  })

  it('nomi di strumenti sconosciuti vengono scartati dalla lettura', () => {
    const prefs = normalizeSidebar(
      { toolOrder: ['tool:inesistente', 'tool:qr'], toolsInSidebar: ['tool:x'] },
      ALL,
    )
    expect(prefs.toolOrder).toEqual(['tool:qr'])
    expect(prefs.toolsInSidebar).toBeUndefined()
  })
})
