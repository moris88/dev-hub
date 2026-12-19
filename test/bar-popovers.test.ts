import { describe, expect, it } from 'vitest'
import { isBarSection, isNotifyRoute, mascotPatchFor, notifyRouteOf } from '../src/shared/bar-popovers'

describe('isBarSection', () => {
  it('accetta solo le sezioni aperte dai menu della barra', () => {
    expect(isBarSection('git')).toBe(true)
    expect(isBarSection('clipboard')).toBe(true)
    expect(isBarSection('planner')).toBe(true)
    expect(isBarSection('settings')).toBe(true)
    // «board» ora è una sezione del catalogo «Tutte le sezioni».
    expect(isBarSection('board')).toBe(true)
    expect(isBarSection('nonEsiste')).toBe(false)
    expect(isBarSection(42)).toBe(false)
  })
})

describe('notifyRouteOf e mascotPatchFor', () => {
  it('legge il percorso dai due interruttori del robottino', () => {
    expect(notifyRouteOf({ notifications: false, bubbleInApp: true })).toBe('off')
    expect(notifyRouteOf({ notifications: true, bubbleInApp: false })).toBe('system')
    expect(notifyRouteOf({ notifications: true, bubbleInApp: true })).toBe('bubble')
  })

  it('scrive gli interruttori coerenti con ogni percorso', () => {
    for (const route of ['off', 'system', 'bubble'] as const) {
      expect(notifyRouteOf(mascotPatchFor(route))).toBe(route)
    }
  })

  it('riconosce solo i percorsi noti', () => {
    expect(isNotifyRoute('bubble')).toBe(true)
    expect(isNotifyRoute('email')).toBe(false)
  })
})
