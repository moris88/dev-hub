import {
  mediaDecisionFor,
  mediaLabel,
  mediaOrigin,
  normalizeMediaPermissions,
  removeMediaDecision,
  setMediaDecision,
} from '@shared/browser-permissions'
import { describe, expect, it } from 'vitest'

describe('mediaOrigin', () => {
  it('accetta https e http solo su localhost', () => {
    expect(mediaOrigin('https://meet.google.com/abc?x=1')).toBe('https://meet.google.com')
    expect(mediaOrigin('http://localhost:5173/a')).toBe('http://localhost:5173')
    expect(mediaOrigin('http://example.com')).toBeNull()
    expect(mediaOrigin('file:///c:/x')).toBeNull()
    expect(mediaOrigin('nonsense')).toBeNull()
  })
})

describe('elenco dei permessi', () => {
  it('scarta voci non valide e tiene l’ultima scelta', () => {
    const list = normalizeMediaPermissions([
      { origin: 'https://a.dev', decision: 'deny' },
      { origin: 'https://a.dev', decision: 'allow' },
      { origin: 'https://b.dev/percorso', decision: 'allow' },
      { origin: 'http://c.dev', decision: 'allow' },
      { origin: 'https://d.dev', decision: 'forse' },
      null,
    ])
    expect(list).toEqual([{ origin: 'https://a.dev', decision: 'allow', updatedAt: '' }])
  })
  it('imposta, legge e toglie', () => {
    let list = setMediaDecision([], 'https://a.dev', 'allow', 't1')
    list = setMediaDecision(list, 'https://a.dev', 'deny', 't2')
    expect(mediaDecisionFor(list, 'https://a.dev')).toBe('deny')
    expect(list).toHaveLength(1)
    expect(removeMediaDecision(list, 'https://a.dev')).toEqual([])
    expect(mediaDecisionFor([], 'https://a.dev')).toBeNull()
  })
})

describe('mediaLabel', () => {
  it('descrive i dispositivi', () => {
    expect(mediaLabel(['audio'])).toBe('il microfono')
    expect(mediaLabel(['video'])).toBe('la webcam')
    expect(mediaLabel(['audio', 'video'])).toBe('microfono e webcam')
    expect(mediaLabel([])).toBe('microfono e webcam')
  })
})
