import { DEFAULT_MODEL, modelsFromApi } from '@shared/models'
import { describe, expect, it } from 'vitest'

describe('modelsFromApi', () => {
  it('usa il nome leggibile, scarta voci non valide e doppioni', () => {
    const list = modelsFromApi(
      [
        { id: 'claude-x-9', display_name: 'Claude X 9' },
        { id: 'claude-x-9', display_name: 'doppione' },
        { id: '', display_name: 'vuoto' },
        { display_name: 'senza id' },
        { id: 'claude-y-1' },
      ],
      'claude-x-9',
    )
    expect(list).toEqual([
      { id: 'claude-x-9', label: 'Claude X 9' },
      { id: 'claude-y-1', label: 'claude-y-1' },
    ])
  })
  it('tiene il modello scelto anche se non è più elencato', () => {
    expect(modelsFromApi([], 'vecchio')).toEqual([{ id: 'vecchio', label: 'vecchio (non più elencato)' }])
  })
  it('segna il modello consigliato', () => {
    expect(modelsFromApi([{ id: DEFAULT_MODEL, display_name: 'Nome' }], '')[0].label).toBe(
      'Nome (consigliato)',
    )
  })
})
