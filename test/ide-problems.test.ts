import { describe, expect, it } from 'vitest'
import {
  lineMarks,
  parseBiomeGithub,
  parseEslintJson,
  parsePrettierList,
  parseTsc,
  relativeTo,
} from '../src/shared/ide-problems'

const root = 'E:\\Progetti\\app'

describe('ide-problems', () => {
  it('relativeTo: assoluti e relativi, fuori dalla cartella = null', () => {
    expect(relativeTo(root, 'E:\\Progetti\\app\\src\\a.ts')).toBe('src/a.ts')
    expect(relativeTo(root, 'e:/progetti/app/src/a.ts')).toBe('src/a.ts')
    expect(relativeTo(root, 'src\\a.ts')).toBe('src/a.ts')
    expect(relativeTo(root, 'E:\\Altro\\a.ts')).toBeNull()
    expect(relativeTo(root, '../a.ts')).toBeNull()
  })

  it('tsc con messaggi su più righe', () => {
    const out = [
      "src/a.ts(1,7): error TS2322: Type 'string' is not assignable to type 'number'.",
      "  Type 'x' is missing.",
      'Found 1 error.',
    ].join('\n')
    expect(parseTsc(out, root)).toEqual([
      {
        path: 'src/a.ts',
        line: 1,
        col: 7,
        severity: 'error',
        message: "Type 'string' is not assignable to type 'number'. Type 'x' is missing.",
        source: 'TypeScript',
        code: 'TS2322',
      },
    ])
  })

  it('Biome (reporter github) con percorso codificato', () => {
    const out = [
      '::warning title=lint/style/useConst,file=E%3A\\Progetti\\app\\src\\a.ts,line=2,endLine=2,col=1,endColumn=4::This let declares a variable.',
      '::error title=format,file=E%3A\\Progetti\\app\\src\\a.ts,line=1,endLine=1,col=2,endColumn=2::Formatter would have printed',
      'check ━━━',
    ].join('\n')
    const p = parseBiomeGithub(out, root)
    expect(p.map((x) => [x.path, x.line, x.severity, x.code])).toEqual([
      ['src/a.ts', 2, 'warning', 'lint/style/useConst'],
      ['src/a.ts', 1, 'error', 'format'],
    ])
    expect(p[1]?.message).toBe('Il file non è formattato secondo Biome.')
  })

  it('ESLint JSON e Prettier', () => {
    const eslint = JSON.stringify([
      {
        filePath: 'E:\\Progetti\\app\\src\\b.js',
        messages: [{ line: 3, column: 5, severity: 2, message: 'x', ruleId: 'no-undef' }],
      },
    ])
    expect(parseEslintJson(eslint, root)[0]).toMatchObject({
      path: 'src/b.js',
      line: 3,
      severity: 'error',
      code: 'no-undef',
    })
    expect(parseEslintJson('non json', root)).toEqual([])
    expect(parsePrettierList('src/c.ts\n\n', root)[0]).toMatchObject({ path: 'src/c.ts', source: 'Prettier' })
  })

  it('segni per riga: l’errore vince e i messaggi si sommano', () => {
    const base = { path: 'a.ts', col: 1, source: 'Biome' as const, code: '' }
    const marks = lineMarks(
      [
        { ...base, line: 2, severity: 'warning', message: 'w' },
        { ...base, line: 2, severity: 'error', message: 'e' },
        { ...base, path: 'b.ts', line: 9, severity: 'error', message: 'altro file' },
      ],
      'a.ts',
    )
    expect([...marks.keys()]).toEqual([2])
    expect(marks.get(2)).toEqual({ severity: 'error', title: 'Biome: w\nBiome: e' })
  })
})
