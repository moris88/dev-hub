import { describe, expect, it } from 'vitest'
import { createEstimatePrompt } from '../src/main/services/prompts'
import type { EstimateInput } from '../src/shared/types'

const base: EstimateInput = {
  techStack: 'React',
  scope: 'Frontend',
  projectType: 'new',
  experienceLevel: 'intermediate',
  testingEnabled: true,
  testingPercentage: 15,
  bufferEnabled: true,
  bufferPercentage: 20,
  changeRequestEnabled: true,
  changeRequestPercentage: 10,
  aiPercentage: 20,
  requirements: 'Un widget',
  notes: '',
  existingContext: '',
  previousEstimates: '',
  files: [],
}

describe('prompt di stima', () => {
  it('per il livello Senior applica il 20% in meno', () => {
    const prompt = createEstimatePrompt({ ...base, experienceLevel: 'experienced' })
    expect(prompt).toContain('"experienced", applica un coefficiente di complessità del 20% in meno')
  })

  it('usa la percentuale di AI inserita e non più riduzioni fisse', () => {
    const prompt = createEstimatePrompt({ ...base, aiPercentage: 35 })
    expect(prompt).toContain('Percentuale di AI nel progetto: 35%')
    expect(prompt).toContain('Diminuisci del 35%')
    expect(prompt).not.toContain('Riduci le ore del 40%')
    expect(createEstimatePrompt({ ...base, aiPercentage: 0 })).toContain('Non applicare riduzioni')
  })

  it('testing, buffer e richieste si escludono con le caselle', () => {
    const off = createEstimatePrompt({
      ...base,
      testingEnabled: false,
      bufferEnabled: false,
      changeRequestEnabled: false,
    })
    expect(off).toContain('NON incluso: non prevedere task di testing')
    expect(off).toContain('bufferHours = 0')
    expect(off).toContain('changeRequestHours = 0')
    const on = createEstimatePrompt(base)
    expect(on).toContain('Massimo 15% del totale ore')
    expect(on).toContain('buffer del 20%')
    // Stime salvate prima delle caselle: valgono come incluse.
    const old = { ...base, testingEnabled: undefined, bufferEnabled: undefined }
    expect(createEstimatePrompt(old)).toContain('Massimo 15% del totale ore')
  })

  it('con una stima simile allegata chiede di riprenderla e fare il merge', () => {
    const file = {
      id: 'a',
      name: 'vecchia.pdf',
      mime: 'application/pdf',
      size: 1,
      addedAt: '',
      field: 'similarEstimate' as const,
    }
    const prompt = createEstimatePrompt({ ...base, files: [file] })
    expect(prompt).toContain('STIMA DI RIFERIMENTO MOLTO SIMILE')
    expect(prompt).toContain('vecchia.pdf')
    expect(prompt).toContain('stesse ore')
    expect(createEstimatePrompt(base)).not.toContain('STIMA DI RIFERIMENTO MOLTO SIMILE')
  })

  it('elenca gli allegati dei campi di contesto', () => {
    const prompt = createEstimatePrompt({
      ...base,
      files: [
        { id: 'b', name: 'spec.md', mime: 'text/markdown', size: 1, addedAt: '', field: 'requirements' },
      ],
    })
    expect(prompt).toContain('requisiti funzionali e tecnici: «spec.md»')
  })
})
