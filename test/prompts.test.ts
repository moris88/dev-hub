import { PROMPT_MAX_QUESTIONS, parseDraft, parseImproved, parseQuestions } from '@shared/prompt-ai'
import {
  cleanVariableList,
  extractVariables,
  fillVariables,
  isVariableName,
  normalizePrompt,
  promptTitle,
  variableWarnings,
} from '@shared/prompts'
import { describe, expect, it } from 'vitest'

describe('variabili {{nome}}', () => {
  it('accetta lettere, cifre e trattino basso, anche accentate', () => {
    expect(isVariableName('nome_1')).toBe(true)
    expect(isVariableName('città')).toBe(true)
    expect(isVariableName('a b')).toBe(false)
    expect(isVariableName('')).toBe(false)
    expect(isVariableName('a-b')).toBe(false)
  })

  it('estrae i nomi validi senza doppioni e segnala quelli non validi', () => {
    const scan = extractVariables('Ciao {{nome}}, {{ nome }}, {{codice}} e {{a b}}')
    expect(scan.names).toEqual(['nome', 'codice'])
    expect(scan.invalid).toEqual(['a b'])
  })

  it('riempie solo le variabili con valore e riporta le mancanti', () => {
    const out = fillVariables('{{a}} e {{b}} e {{c}}', { a: 'uno', b: '' })
    expect(out.text).toBe('uno e {{b}} e {{c}}')
    expect(out.missing).toEqual(['b', 'c'])
  })

  it('non tocca i segnaposto con nome non valido', () => {
    expect(fillVariables('{{a b}}', { 'a b': 'x' }).text).toBe('{{a b}}')
  })

  it('avvisa di variabili dichiarate e non usate, usate e non dichiarate', () => {
    const w = variableWarnings('Testo {{usata}} e {{mai}}', ['usata', 'vecchia'])
    expect(w.join('\n')).toContain('{{vecchia}} è dichiarata ma non compare')
    expect(w.join('\n')).toContain('{{mai}} compare nel testo ma non è dichiarata')
    expect(w.some((x) => x.includes('usata'))).toBe(false)
  })

  it('pulisce l’elenco delle variabili dichiarate', () => {
    expect(cleanVariableList(['a', 'a', ' b ', 'x y', 3, ''])).toEqual(['a', 'b'])
  })
})

describe('normalizzazione e titolo', () => {
  it('ripara campi mancanti o non validi', () => {
    const p = normalizePrompt({ id: 'p1', kind: 'boh' as never, tags: ['#x', 'x'], variables: 'no' as never })
    expect(p.kind).toBe('other')
    expect(p.tags).toEqual(['x'])
    expect(p.variables).toEqual([])
    expect(p.deletedAt).toBeNull()
    expect(p.text).toBe('')
  })

  it('tronca titolo e testo oltre i limiti', () => {
    const p = normalizePrompt({ id: 'p2', title: 'x'.repeat(500), text: 'y'.repeat(60_000) })
    expect(p.title.length).toBe(120)
    expect(p.text.length).toBe(50_000)
  })

  it('usa la prima riga del testo se manca il titolo', () => {
    expect(promptTitle({ title: '', text: '\n  Revisione del codice\naltro' })).toBe('Revisione del codice')
    expect(promptTitle({ title: '', text: '' })).toBe('Senza titolo')
  })
})

describe('risposte del modello', () => {
  it('accetta domande, al massimo tre, e scarta voci non valide', () => {
    const q = parseQuestions({ questions: ['a', 3, ' ', 'b', 'c', 'd'] })
    expect(q).toEqual(['a', 'b', 'c'])
    expect(q.length).toBeLessThanOrEqual(PROMPT_MAX_QUESTIONS)
    expect(parseQuestions(null)).toEqual([])
  })

  it('rifiuta una bozza senza testo o troppo lunga', () => {
    expect(() => parseDraft({ title: 'x', text: '   ', variables: [] })).toThrow('non ha restituito il testo')
    expect(() => parseDraft({ text: 'x'.repeat(50_001), variables: [] })).toThrow('troppo lungo')
  })

  it('legge la bozza e il miglioramento con variabili pulite', () => {
    expect(parseDraft({ title: ' Titolo ', text: 'ok {{a}}', variables: ['a', 'a'] })).toEqual({
      title: 'Titolo',
      text: 'ok {{a}}',
      variables: ['a'],
    })
    expect(parseImproved({ text: 'nuovo', variables: [] })).toEqual({ text: 'nuovo', variables: [] })
  })
})
