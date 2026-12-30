import { describe, expect, it } from 'vitest'
import { isLocalEngine, parseAiEngine } from '../src/shared/ai-engine'
import {
  buildChatBody,
  estimateLocalTokens,
  LM_STUDIO_DEFAULT_CONTEXT,
  LM_STUDIO_DEFAULT_URL,
  LM_STUDIO_MAX_CONTEXT,
  LM_STUDIO_MIN_CONTEXT,
  localDiffBudget,
  normalizeLmStudioContext,
  normalizeLmStudioUrl,
  parseChatResponse,
  parseModelList,
  parseStructured,
} from '../src/shared/lmstudio'

describe('motore AI', () => {
  it('riconosce il motore llama come locale', () => {
    expect(parseAiEngine('llama')).toBe('llama')
    expect(parseAiEngine('lmstudio')).toBe('lmstudio')
    expect(parseAiEngine('qualcosa')).toBe('api')
    expect(isLocalEngine('llama')).toBe(true)
    expect(isLocalEngine('lmstudio')).toBe(true)
    expect(isLocalEngine('api')).toBe(false)
    expect(isLocalEngine('claude-code')).toBe(false)
  })
})

describe('indirizzo e contesto', () => {
  it('accetta solo http/https senza credenziali né query', () => {
    expect(normalizeLmStudioUrl('http://192.168.1.10:1234/v1/')).toBe('http://192.168.1.10:1234/v1')
    expect(normalizeLmStudioUrl('ftp://x')).toBe(LM_STUDIO_DEFAULT_URL)
    expect(normalizeLmStudioUrl('http://u:p@x')).toBe(LM_STUDIO_DEFAULT_URL)
    expect(normalizeLmStudioUrl('http://x/v1?k=1')).toBe(LM_STUDIO_DEFAULT_URL)
    expect(normalizeLmStudioUrl(undefined)).toBe(LM_STUDIO_DEFAULT_URL)
  })

  it('limita la finestra di contesto', () => {
    expect(normalizeLmStudioContext('nope')).toBe(LM_STUDIO_DEFAULT_CONTEXT)
    expect(normalizeLmStudioContext(10)).toBe(LM_STUDIO_MIN_CONTEXT)
    expect(normalizeLmStudioContext(9_999_999)).toBe(LM_STUDIO_MAX_CONTEXT)
  })
})

describe('richiesta e risposta', () => {
  it('include lo schema solo quando serve', () => {
    const plain = buildChatBody({ model: 'm', messages: [], maxTokens: 10 })
    expect(plain).not.toHaveProperty('response_format')
    const structured = buildChatBody({
      model: 'm',
      messages: [{ role: 'user', content: 'ciao' }],
      maxTokens: 10,
      schema: { name: 'submit_x', schema: { type: 'object' } },
    })
    expect(structured.response_format).toEqual({
      type: 'json_schema',
      json_schema: { name: 'submit_x', schema: { type: 'object' } },
    })
  })

  it('legge testo, motivo di fine e consumo', () => {
    const r = parseChatResponse({
      choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 12, completion_tokens: 3 },
    })
    expect(r).toEqual({ text: 'ok', finishReason: 'stop', inputTokens: 12, outputTokens: 3, hasUsage: true })
  })

  it('una risposta vuota o malformata non fa crash', () => {
    const r = parseChatResponse({})
    expect(r.text).toBe('')
    expect(r.hasUsage).toBe(false)
    expect(parseChatResponse(null).text).toBe('')
  })

  it('estrae il JSON anche con recinzioni o testo attorno', () => {
    expect(parseStructured('```json\n{"a":1}\n```')).toEqual({ a: 1 })
    expect(parseStructured('Ecco: {"a":"x"} grazie')).toEqual({ a: 'x' })
    expect(() => parseStructured('niente json')).toThrow(/JSON valido/)
  })

  it('elenca i modelli senza doppioni', () => {
    expect(parseModelList({ data: [{ id: 'a' }, { id: 'a' }, { id: 'b' }, {}] })).toEqual(['a', 'b'])
    expect(parseModelList({})).toEqual([])
  })
})

describe('budget per il contesto locale', () => {
  it('lascia al diff la finestra meno la riserva per istruzioni e risposta', () => {
    expect(localDiffBudget(16_384)).toBe(11_884)
    expect(localDiffBudget(8_192)).toBe(3_692)
    expect(localDiffBudget(2_000)).toBe(1_000)
  })

  it('stima i token dai caratteri', () => {
    expect(estimateLocalTokens(35)).toBe(10)
    expect(estimateLocalTokens(0)).toBe(0)
  })
})
