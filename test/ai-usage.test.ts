import {
  addUsage,
  budgetStatus,
  emptyUsage,
  featureFromTool,
  formatTokens,
  normalizeBudget,
  normalizeUsage,
  periodStart,
  pruneUsage,
  spent,
  summarize,
  tokensFromUsage,
  usageToCsv,
} from '@shared/ai-usage'
import { describe, expect, it } from 'vitest'

const t = (input: number, output = 0, cacheWrite = 0, cacheRead = 0) => ({
  input,
  output,
  cacheWrite,
  cacheRead,
})

describe('consumo di token', () => {
  it('legge i token dalla risposta dell’API e ignora quelle senza', () => {
    expect(
      tokensFromUsage({
        input_tokens: 10,
        output_tokens: 5,
        cache_creation_input_tokens: 3,
        cache_read_input_tokens: 100,
      }),
    ).toEqual(t(10, 5, 3, 100))
    expect(tokensFromUsage(undefined)).toBeNull()
    expect(tokensFromUsage({})).toBeNull()
    expect(tokensFromUsage({ input_tokens: 'x', output_tokens: -4 })).toBeNull()
  })

  it('somma le chiamate per giorno, modello e funzione senza toccare l’originale', () => {
    const a = emptyUsage()
    const b = addUsage(a, { day: '2026-12-01', model: 'm1', feature: 'chat', tokens: t(10, 5) })
    const c = addUsage(b, { day: '2026-12-01', model: 'm1', feature: 'chat', tokens: t(1, 2, 3, 4) })
    expect(a.days).toEqual({})
    expect(c.days['2026-12-01']?.['m1|chat']).toEqual({
      calls: 2,
      input: 11,
      output: 7,
      cacheWrite: 3,
      cacheRead: 4,
    })
  })

  it('«usati» non conta la lettura dalla cache', () => {
    expect(spent({ calls: 1, input: 10, output: 5, cacheWrite: 3, cacheRead: 1000 })).toBe(18)
  })

  it('riepiloga per periodo, funzione e modello', () => {
    let d = emptyUsage()
    d = addUsage(d, { day: '2026-11-30', model: 'm1', feature: 'chat', tokens: t(100) })
    d = addUsage(d, { day: '2026-12-02', model: 'm1', feature: 'chat', tokens: t(10, 10) })
    d = addUsage(d, { day: '2026-12-04', model: 'm2', feature: 'estimate', tokens: t(50, 50) })
    const month = summarize(d, 'month', '2026-12-04')
    expect(spent(month.total)).toBe(120)
    expect(month.byFeature.map((r) => r.key)).toEqual(['estimate', 'chat'])
    expect(month.byFeature[0]?.label).toBe('Stima progetto')
    expect(month.byModel.map((r) => r.key)).toEqual(['m2', 'm1'])
    expect(month.byDay).toHaveLength(4)
    expect(spent(summarize(d, 'today', '2026-12-04').total)).toBe(100)
    expect(spent(summarize(d, '7d', '2026-12-04').total)).toBe(220)
    expect(spent(summarize(d, '30d', '2026-12-04').total)).toBe(220)
    const all = summarize(d, 'all', '2026-12-04')
    expect(all.byDay[0]?.day).toBe('2026-11-30')
    expect(spent(all.total)).toBe(220)
    expect(periodStart('7d', '2026-12-04')).toBe('2026-11-28')
  })

  it('il tetto mensile avvisa all’80% e al 100% senza bloccare', () => {
    const d = addUsage(emptyUsage(), { day: '2026-12-02', model: 'm', feature: 'chat', tokens: t(80) })
    expect(budgetStatus(d, 0, '2026-12-04').level).toBe('none')
    expect(budgetStatus(d, 1000, '2026-12-04').level).toBe('ok')
    expect(budgetStatus(d, 100, '2026-12-04').level).toBe('warn')
    expect(budgetStatus(d, 80, '2026-12-04').level).toBe('over')
    expect(budgetStatus(d, 80, '2027-01-04').used).toBe(0)
    expect(normalizeBudget('abc')).toBe(0)
    expect(normalizeBudget(-5)).toBe(0)
    expect(normalizeBudget(2_000_000.4)).toBe(2_000_000)
  })

  it('pota i giorni più vecchi e ripulisce un file malformato', () => {
    let d = addUsage(emptyUsage(), { day: '2025-01-01', model: 'm', feature: 'chat', tokens: t(1) })
    d = addUsage(d, { day: '2026-12-01', model: 'm', feature: 'chat', tokens: t(1) })
    expect(Object.keys(pruneUsage(d, '2026-12-04').days)).toEqual(['2026-12-01'])
    expect(normalizeUsage('boh').days).toEqual({})
    expect(
      normalizeUsage({
        days: { ieri: {}, '2026-12-01': { 'm|chat': { calls: 2, input: 'x', output: 7 }, rotto: 4 } },
      }).days,
    ).toEqual({ '2026-12-01': { 'm|chat': { calls: 2, input: 0, output: 7, cacheWrite: 0, cacheRead: 0 } } })
  })

  it('associa lo strumento forzato alla funzione e formatta i numeri', () => {
    expect(featureFromTool('submit_review')).toBe('review')
    expect(featureFromTool('submit_commit_message')).toBe('commit')
    expect(featureFromTool('qualcosa')).toBe('other')
    expect(formatTokens(999)).toBe('999')
    expect(formatTokens(1500)).toMatch(/^1,5 k$/)
    expect(formatTokens(2_500_000)).toMatch(/^2,5 M$/)
  })

  it('esporta un CSV ordinato per giorno', () => {
    let d = addUsage(emptyUsage(), { day: '2026-12-02', model: 'm', feature: 'chat', tokens: t(1, 2, 3, 4) })
    d = addUsage(d, { day: '2026-12-01', model: 'm', feature: 'email', tokens: t(5) })
    expect(usageToCsv(d).split('\n')).toEqual([
      'giorno;modello;funzione;chiamate;input;output;scrittura_cache;lettura_cache',
      '2026-12-01;m;email;1;5;0;0;0',
      '2026-12-02;m;chat;1;1;2;3;4',
      '',
    ])
  })
})
