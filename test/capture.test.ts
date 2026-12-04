import {
  captureFileName,
  MIN_REGION_SIDE,
  normalizeRect,
  parseCaptureMode,
  screenLabel,
  selectionRect,
} from '@shared/capture'
import { describe, expect, it } from 'vitest'

describe('cattura dello schermo', () => {
  it('accetta solo le modalità note', () => {
    expect(parseCaptureMode({ kind: 'all' })).toEqual({ kind: 'all' })
    expect(parseCaptureMode({ kind: 'region', extra: 1 })).toEqual({ kind: 'region' })
    expect(parseCaptureMode({ kind: 'screen', id: '2528732444' })).toEqual({
      kind: 'screen',
      id: '2528732444',
    })
    expect(parseCaptureMode({ kind: 'screen', id: '../x' })).toBeNull()
    expect(parseCaptureMode({ kind: 'screen' })).toBeNull()
    expect(parseCaptureMode({ kind: 'altro' })).toBeNull()
    expect(parseCaptureMode(null)).toBeNull()
    expect(parseCaptureMode('all')).toBeNull()
  })

  it('il rettangolo resta dentro l’immagine e scarta le selezioni minuscole', () => {
    expect(normalizeRect({ x: 10.4, y: 20.6, width: 100, height: 50 }, 1920, 1080)).toEqual({
      x: 10,
      y: 21,
      width: 100,
      height: 50,
    })
    expect(normalizeRect({ x: 1900, y: 1000, width: 500, height: 500 }, 1920, 1080)).toEqual({
      x: 1900,
      y: 1000,
      width: 20,
      height: 80,
    })
    expect(normalizeRect({ x: -50, y: -5, width: 100, height: 100 }, 1920, 1080)).toMatchObject({
      x: 0,
      y: 0,
    })
    expect(normalizeRect({ x: 5, y: 5, width: MIN_REGION_SIDE - 1, height: 100 }, 800, 600)).toBeNull()
    expect(normalizeRect({ x: 5000, y: 5, width: 100, height: 100 }, 800, 600)).toBeNull()
    expect(normalizeRect({ x: 'a', y: 0, width: 10, height: 10 }, 800, 600)).toBeNull()
    expect(normalizeRect({ x: Number.NaN, y: 0, width: 10, height: 10 }, 800, 600)).toBeNull()
    expect(normalizeRect(undefined, 800, 600)).toBeNull()
  })

  it('porta la trascinata in pixel CSS ai pixel reali, in qualsiasi verso', () => {
    // schermo 1920×1080 con zoom 150%: la finestra è 1280×720 px CSS
    const view = { width: 1280, height: 720 }
    const image = { width: 1920, height: 1080 }
    const r = selectionRect({ x: 100, y: 50 }, { x: 300, y: 150 }, view, image)
    expect(r).toEqual({ x: 150, y: 75, width: 300, height: 150 })
    expect(selectionRect({ x: 300, y: 150 }, { x: 100, y: 50 }, view, image)).toEqual(r)
    expect(selectionRect({ x: 10, y: 10 }, { x: 11, y: 11 }, view, image)).toBeNull()
    expect(selectionRect({ x: 0, y: 0 }, { x: 5000, y: 5000 }, view, image)).toEqual({
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
    })
    expect(selectionRect({ x: 0, y: 0 }, { x: 50, y: 50 }, { width: 0, height: 0 }, image)).toBeNull()
  })

  it('dà nomi leggibili a schermi e file', () => {
    expect(screenLabel(0, 1920, 1080, true)).toBe('Schermo 1 (1920×1080) · principale')
    expect(screenLabel(1, 2560, 1440, false)).toBe('Schermo 2 (2560×1440)')
    expect(captureFileName(new Date(2026, 11, 4, 9, 5, 7), 'porzione')).toBe(
      'schermata-2026-12-04-090507-porzione.png',
    )
  })
})
