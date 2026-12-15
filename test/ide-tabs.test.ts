import { describe, expect, it } from 'vitest'
import { insertDebuggerAt, insertDebugLogAt } from '../src/shared/ide-debugger'
import { MAX_TABS, normalizeIdeTabs } from '../src/shared/ide-tabs'

describe('schede IDE ricordate', () => {
  it('tiene percorsi, scheda attiva e cursori validi', () => {
    const s = normalizeIdeTabs({
      root: 'C:/repo',
      paths: ['a.ts', 'b.ts', 'a.ts', ''],
      active: 'b.ts',
      cursors: { 'a.ts': 4, 'b.ts': -1, 'x.ts': 2 },
    })
    expect(s).toEqual({
      root: 'C:/repo',
      paths: ['a.ts', 'b.ts'],
      active: 'b.ts',
      cursors: { 'a.ts': 4 },
    })
  })

  it('azzera la scheda attiva se non è tra quelle aperte', () => {
    expect(normalizeIdeTabs({ root: 'r', paths: ['a.ts'], active: 'z.ts' })?.active).toBeNull()
  })

  it('scarta dati non validi', () => {
    expect(normalizeIdeTabs(null)).toBeNull()
    expect(normalizeIdeTabs({ paths: [] })).toBeNull()
    expect(normalizeIdeTabs({ root: 'r', paths: 'a.ts' })?.paths).toEqual([])
  })

  it('limita il numero di schede', () => {
    const paths = Array.from({ length: MAX_TABS + 10 }, (_, i) => `f${i}.ts`)
    expect(normalizeIdeTabs({ root: 'r', paths })?.paths).toHaveLength(MAX_TABS)
  })
})

describe('debugger alla riga del cursore', () => {
  it('inserisce sopra la riga del cursore con la stessa indentazione', () => {
    const src = 'function a() {\n  return 1\n}'
    const caret = src.indexOf('return') + 2
    const r = insertDebuggerAt(src, caret)
    expect(r.content).toBe('function a() {\n  debugger\n  return 1\n}')
    expect(r.content.slice(r.caret)).toBe('turn 1\n}')
  })

  it('funziona sulla prima riga senza indentazione', () => {
    expect(insertDebuggerAt('x = 1', 0)).toEqual({
      content: 'debugger\nx = 1',
      caret: 9,
    })
  })

  it('con il cursore a inizio file non legge un a capo inesistente', () => {
    expect(insertDebuggerAt('\nx', 0).content).toBe('debugger\n\nx')
  })

  it('porta il cursore oltre la fine se è fuori dal testo', () => {
    expect(insertDebuggerAt('a', 99).caret).toBe(1 + 'debugger\n'.length)
  })
})

describe('log di debug alla riga del cursore', () => {
  it('inserisce console.log sopra la riga del cursore con la stessa indentazione', () => {
    const src = 'function a() {\n  return 1\n}'
    const caret = src.indexOf('return') + 2
    const r = insertDebugLogAt(src, caret)
    expect(r.content).toBe("function a() {\n  console.log('[DEBUG]')\n  return 1\n}")
    expect(r.content.slice(r.caret)).toBe('turn 1\n}')
  })

  it('non cambia il comportamento del debugger', () => {
    expect(insertDebugLogAt('x = 1', 0).content).toBe("console.log('[DEBUG]')\nx = 1")
    expect(insertDebuggerAt('x = 1', 0).content).toBe('debugger\nx = 1')
  })
})
