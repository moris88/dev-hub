import type { EstimateInput } from '@shared/types'

/** Parametri iniziali di una nuova stima (anche di quelle manuali). */
export const DEFAULT_INPUT: EstimateInput = {
  techStack: '',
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
  requirements: '',
  notes: '',
  existingContext: '',
  previousEstimates: '',
  files: [],
}
