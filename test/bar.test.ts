import { describe, expect, it } from 'vitest'
import {
  BAR_SIZES,
  barModuleLabel,
  barRect,
  DEFAULT_BAR,
  isVerticalEdge,
  normalizeBar,
} from '../src/shared/bar'

const AREA = { x: 0, y: 0, width: 1920, height: 1040 }

describe('normalizeBar', () => {
  it('usa i valori predefiniti senza dati salvati', () => {
    expect(normalizeBar(null)).toEqual(DEFAULT_BAR)
    expect(DEFAULT_BAR.enabled).toBe(false)
  })

  it('scarta moduli sconosciuti e doppioni, mantiene l’ordine', () => {
    const bar = normalizeBar({
      enabled: true,
      modules: ['new-note', 'inventato', 'quick', 'new-note', 42],
    })
    expect(bar.enabled).toBe(true)
    expect(bar.modules).toEqual(['new-note', 'quick'])
  })

  it('una lista vuota resta vuota, un valore non valido torna al predefinito', () => {
    expect(normalizeBar({ modules: [] }).modules).toEqual([])
    const bar = normalizeBar({
      edge: 'centro',
      size: 'enorme',
      displayId: 1.5,
    })
    expect(bar.edge).toBe(DEFAULT_BAR.edge)
    expect(bar.size).toBe(DEFAULT_BAR.size)
    expect(bar.displayId).toBeNull()
  })

  it('accetta un numero intero come schermo', () => {
    expect(normalizeBar({ displayId: 2 }).displayId).toBe(2)
  })
})

describe('barRect', () => {
  it('sta sopra o sotto a tutta la larghezza', () => {
    expect(barRect(AREA, 'top', 'normal')).toEqual({
      x: 0,
      y: 0,
      width: 1920,
      height: BAR_SIZES.normal,
    })
    expect(barRect(AREA, 'bottom', 'thin')).toEqual({
      x: 0,
      y: 1040 - BAR_SIZES.thin,
      width: 1920,
      height: BAR_SIZES.thin,
    })
  })

  it('sta a sinistra o a destra a tutta l’altezza', () => {
    expect(barRect(AREA, 'left', 'large')).toEqual({
      x: 0,
      y: 0,
      width: BAR_SIZES.large,
      height: 1040,
    })
    expect(barRect(AREA, 'right', 'large')).toEqual({
      x: 1920 - BAR_SIZES.large,
      y: 0,
      width: BAR_SIZES.large,
      height: 1040,
    })
  })

  it('segue l’origine dell’area (schermo secondario)', () => {
    const second = { x: 1920, y: 40, width: 1280, height: 1000 }
    expect(barRect(second, 'top', 'normal').x).toBe(1920)
    expect(barRect(second, 'top', 'normal').y).toBe(40)
  })
})

describe('isVerticalEdge e barModuleLabel', () => {
  it('distingue i bordi verticali', () => {
    expect(isVerticalEdge('left')).toBe(true)
    expect(isVerticalEdge('top')).toBe(false)
  })

  it('restituisce l’etichetta del modulo', () => {
    expect(barModuleLabel('quick')).toBe('Menu veloce')
  })
})
