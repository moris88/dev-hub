// Logica pura della sezione Prompt: tipi, variabili {{nome}}, normalizzazione e controlli. Testata.

import { cleanTags } from './tags'
import type { Prompt, PromptKind } from './types'

export const PROMPT_TITLE_MAX = 120
export const PROMPT_TEXT_MAX = 50_000
export const PROMPT_VARIABLES_MAX = 40
export const PROMPT_VARIABLE_NAME_MAX = 40

export const PROMPT_KIND_LABEL: Record<PromptKind, string> = {
  review: 'Revisione codice',
  estimate: 'Stima',
  email: 'Email',
  document: 'Documento',
  debug: 'Debug',
  summary: 'Riassunto',
  other: 'Altro',
}

export const PROMPT_KIND_LIST = Object.keys(PROMPT_KIND_LABEL) as PromptKind[]

export const isPromptKind = (value: unknown): value is PromptKind =>
  typeof value === 'string' && (PROMPT_KIND_LIST as string[]).includes(value)

/** Variabile: solo lettere (anche accentate), cifre e trattino basso. */
const VARIABLE_NAME = /^[\p{L}\p{N}_]+$/u
const TOKEN = /\{\{\s*([^{}]*?)\s*\}\}/g

export const isVariableName = (name: string): boolean =>
  name.length > 0 && name.length <= PROMPT_VARIABLE_NAME_MAX && VARIABLE_NAME.test(name)

export interface VariableScan {
  /** Nomi validi usati nel testo, nell'ordine di comparsa, senza doppioni. */
  names: string[]
  /** Segnaposto con un nome non valido (es. {{a b}}): non vengono sostituiti. */
  invalid: string[]
}

export function extractVariables(text: string): VariableScan {
  const names: string[] = []
  const invalid: string[] = []
  for (const match of text.matchAll(TOKEN)) {
    const name = match[1] ?? ''
    if (!isVariableName(name)) {
      if (!invalid.includes(name)) invalid.push(name)
      continue
    }
    if (!names.includes(name)) names.push(name)
  }
  return { names, invalid }
}

/** Sostituisce le variabili con i valori. Quelle senza valore restano nel testo e vengono elencate. */
export function fillVariables(
  text: string,
  values: Record<string, string>,
): { text: string; missing: string[] } {
  const missing: string[] = []
  const out = text.replace(TOKEN, (whole: string, raw: string) => {
    if (!isVariableName(raw)) return whole
    const value = values[raw]
    if (value === undefined || value === '') {
      if (!missing.includes(raw)) missing.push(raw)
      return whole
    }
    return value
  })
  return { text: out, missing }
}

/** Dichiarate ma non usate, usate ma non dichiarate, nomi non validi. */
export function variableWarnings(text: string, declared: string[]): string[] {
  const { names, invalid } = extractVariables(text)
  const warnings: string[] = []
  for (const d of declared)
    if (!names.includes(d)) warnings.push(`{{${d}}} è dichiarata ma non compare nel testo.`)
  for (const n of names)
    if (!declared.includes(n)) warnings.push(`{{${n}}} compare nel testo ma non è dichiarata.`)
  for (const i of invalid)
    warnings.push(`«{{${i}}}» non è un nome valido: usa solo lettere, cifre e trattino basso.`)
  return warnings
}

/** Elenco di variabili dichiarate: solo nomi validi, senza doppioni, con un tetto. */
export function cleanVariableList(raw: unknown): string[] {
  const out: string[] = []
  for (const item of Array.isArray(raw) ? raw : []) {
    if (typeof item !== 'string') continue
    const name = item.trim()
    if (!isVariableName(name) || out.includes(name)) continue
    out.push(name)
    if (out.length >= PROMPT_VARIABLES_MAX) break
  }
  return out
}

export function normalizePrompt(raw: Partial<Prompt>): Prompt {
  const text = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback)
  const created = text(raw.createdAt, new Date(0).toISOString())
  return {
    id: text(raw.id, ''),
    title: text(raw.title, '').slice(0, PROMPT_TITLE_MAX),
    kind: isPromptKind(raw.kind) ? raw.kind : 'other',
    tags: cleanTags(raw.tags),
    text: text(raw.text, '').slice(0, PROMPT_TEXT_MAX),
    variables: cleanVariableList(raw.variables),
    createdAt: created,
    updatedAt: text(raw.updatedAt, created),
    deletedAt: typeof raw.deletedAt === 'string' ? raw.deletedAt : null,
  }
}

/** Titolo mostrato: quello scritto, altrimenti la prima riga del testo. */
export function promptTitle(p: Pick<Prompt, 'title' | 'text'>): string {
  if (p.title.trim()) return p.title.trim()
  const first = p.text.split('\n').find((line) => line.trim())
  return first?.trim().slice(0, 60) || 'Senza titolo'
}
