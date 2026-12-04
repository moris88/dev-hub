import { addEnvVar, emptyEnvCopy, isEnvFileName, parseEnv, removeEnvVar, setEnvVar } from '@shared/git-env'
import { addIgnorePatterns, parseIgnore, pathPattern, removeIgnoreLine } from '@shared/git-ignore'
import { describe, expect, it } from 'vitest'

const SAMPLE = `# database
DB_URL=postgres://x/y # locale
export TOKEN="abc # non è un commento"

KEY='riga1
riga2'
EMPTY=
`

describe('file .env', () => {
  it('accetta solo .env e .env.suffisso', () => {
    for (const ok of ['.env', '.env.local', '.env.production', '.env.test.local'])
      expect(isEnvFileName(ok), ok).toBe(true)
    for (const no of ['env', '.environment', '.env/..', '../.env', '.env.', '.envrc', 5])
      expect(isEnvFileName(no), String(no)).toBe(false)
  })

  it('legge commenti, export, virgolette e valori su più righe', () => {
    expect(parseEnv(SAMPLE).map((v) => [v.key, v.value])).toEqual([
      ['DB_URL', 'postgres://x/y'],
      ['TOKEN', 'abc # non è un commento'],
      ['KEY', 'riga1\nriga2'],
      ['EMPTY', ''],
    ])
  })

  it('modifica e rimuove senza toccare il resto', () => {
    const changed = setEnvVar(SAMPLE, 1, 'DB_URL', 'altro')
    expect(changed).toContain('# database\nDB_URL=altro # locale\n')
    expect(setEnvVar(SAMPLE, 2, 'TOKEN', 'zzz')).toContain('export TOKEN="zzz"\n')
    expect(removeEnvVar(SAMPLE, 4)).not.toContain('riga2')
    expect(removeEnvVar(SAMPLE, 4)).toContain('EMPTY=')
  })

  it('un valore scritto si rilegge identico', () => {
    for (const value of ['a b', ' spazi ', 'con#hash', 'due\nrighe', '"citato"', "l'a", 'C:\\new', '']) {
      const text = addEnvVar('', 'K', value)
      expect(parseEnv(text)[0]?.value, JSON.stringify(value)).toBe(value)
    }
  })

  it('aggiunge, rifiuta doppioni e copia le sole chiavi', () => {
    expect(addEnvVar('A=1', 'B', '2')).toBe('A=1\nB=2\n')
    expect(() => addEnvVar('A=1', 'A', '2')).toThrow(/c’è già/)
    expect(() => addEnvVar('', 'con spazio', '2')).toThrow()
    expect(emptyEnvCopy(SAMPLE)).toBe('DB_URL=\nTOKEN=\nKEY=\nEMPTY=\n')
  })
})

describe('.gitignore', () => {
  it('elenca le regole, aggiunge solo quelle mancanti e rimuove una riga', () => {
    const text = '# build\ndist/\n\n!.env.example'
    expect(parseIgnore(text).map((r) => [r.line, r.pattern, r.negated])).toEqual([
      [1, 'dist/', false],
      [3, '!.env.example', true],
    ])
    expect(addIgnorePatterns(text, ['dist/'])).toBe(text)
    expect(addIgnorePatterns(text, ['.env', 'dist/'])).toBe(`${text}\n.env\n`)
    expect(removeIgnoreLine(text, 1)).toBe('# build\n\n!.env.example')
    expect(removeIgnoreLine(text, 0)).toBe(text)
    expect(() => addIgnorePatterns('', ['#x'])).toThrow()
  })

  it('un percorso diventa una regola esatta', () => {
    expect(pathPattern('a/[id]*.txt')).toBe('/a/\\[id]\\*.txt')
  })
})
