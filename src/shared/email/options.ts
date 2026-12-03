/** Opzioni di scrittura delle email: persona, tono, dettaglio, lingua, struttura. */
export interface EmailOption {
  id: string
  label: string
  /** Descrizione in inglese inviata al modello al posto dell'id. */
  prompt: string
}

export const PERSONAS: EmailOption[] = [
  { id: 'dev', label: 'Sviluppatore', prompt: 'a software developer' },
  { id: 'pm', label: 'Project Manager', prompt: 'a project manager' },
  { id: 'support', label: 'Supporto tecnico', prompt: 'a technical support specialist' },
  { id: 'sales', label: 'Sales / Account', prompt: 'a sales or account professional' },
  { id: 'it', label: 'Tecnico IT', prompt: 'an IT technician' },
]

export const TONES: EmailOption[] = [
  { id: 'friendly', label: 'Amichevole', prompt: 'friendly' },
  { id: 'formal', label: 'Formale', prompt: 'formal' },
  { id: 'technical', label: 'Tecnico', prompt: 'technical' },
  { id: 'persuasive', label: 'Persuasivo', prompt: 'persuasive' },
  { id: 'empathetic', label: 'Empatico', prompt: 'empathetic' },
  { id: 'concise', label: 'Conciso', prompt: 'concise' },
  { id: 'critical', label: 'Critico', prompt: 'critical but constructive' },
  { id: 'analytical', label: 'Analitico', prompt: 'analytical' },
  { id: 'reflective', label: 'Riflessivo', prompt: 'reflective' },
  { id: 'thoughtful', label: 'Premuroso', prompt: 'thoughtful and caring' },
]

export const DETAIL_LEVELS: EmailOption[] = [
  { id: 'brief', label: 'Sintetico', prompt: 'brief' },
  { id: 'balanced', label: 'Equilibrato', prompt: 'balanced' },
  { id: 'detailed', label: 'Dettagliato', prompt: 'detailed' },
]

export const STRUCTURES: EmailOption[] = [
  { id: 'paragraphs', label: 'Paragrafi', prompt: 'short plain paragraphs' },
  {
    id: 'bullets',
    label: 'Elenco puntato',
    prompt: 'a short intro followed by a bullet list of the key points',
  },
  { id: 'steps', label: 'Passi numerati', prompt: 'a short intro followed by a numbered list of steps' },
]

export const LANGUAGES: EmailOption[] = [
  { id: 'it', label: 'Italiano', prompt: 'Italian' },
  { id: 'en', label: 'English', prompt: 'English' },
  { id: 'fr', label: 'Français', prompt: 'French' },
  { id: 'es', label: 'Español', prompt: 'Spanish' },
  { id: 'de', label: 'Deutsch', prompt: 'German' },
  { id: 'pt', label: 'Português', prompt: 'Portuguese' },
]

const promptOf = (list: EmailOption[], id: string): string => list.find((o) => o.id === id)?.prompt ?? id

export const personaPrompt = (id: string) => promptOf(PERSONAS, id)
export const tonePrompt = (id: string) => promptOf(TONES, id)
export const detailPrompt = (id: string) => promptOf(DETAIL_LEVELS, id)
export const structurePrompt = (id: string) => promptOf(STRUCTURES, id)
export const languagePrompt = (id: string) => promptOf(LANGUAGES, id)
