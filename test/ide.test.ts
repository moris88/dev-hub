import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { ideList, ideRead, ideSave } from '../src/main/services/ide'
import { ideLanguage, looksBinary, safeIdePath, sortEntries } from '../src/shared/ide'

describe('shared/ide', () => {
  it('normalizza i percorsi relativi e rifiuta le uscite', () => {
    expect(safeIdePath('')).toBe('')
    expect(safeIdePath('src\\a/./b.ts')).toBe('src/a/b.ts')
    for (const bad of ['../x', 'a/../../x', '/etc', 'C:\\x', 'a:b', 42])
      expect(() => safeIdePath(bad)).toThrow()
  })
  it('ordina cartelle prima dei file', () => {
    const list = sortEntries([
      { name: 'b.ts', path: 'b.ts', dir: false },
      { name: 'src', path: 'src', dir: true },
      { name: 'A.md', path: 'A.md', dir: false },
    ])
    expect(list.map((e) => e.name)).toEqual(['src', 'A.md', 'b.ts'])
  })
  it('sceglie il linguaggio e riconosce i binari', () => {
    expect(ideLanguage('a.tsx')).toBe('javascript')
    expect(ideLanguage('ci.yml')).toBe('yaml')
    expect(ideLanguage('README.md')).toBe('plain')
    expect(looksBinary(new Uint8Array([65, 0, 66]))).toBe(true)
    expect(looksBinary(new TextEncoder().encode('ciao'))).toBe(false)
  })
})

describe('services/ide', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ide-'))
  mkdirSync(path.join(root, 'src'))
  mkdirSync(path.join(root, '.git'))
  writeFileSync(path.join(root, 'src', 'a.ts'), 'const a = 1\n')
  writeFileSync(path.join(root, 'bin.dat'), Buffer.from([1, 0, 2]))
  afterAll(() => rmSync(root, { recursive: true, force: true }))

  it('elenca un livello senza .git', async () => {
    expect((await ideList(root, '')).map((e) => e.path)).toEqual(['src', 'bin.dat'])
    expect(await ideList(root, 'src')).toEqual([{ name: 'a.ts', path: 'src/a.ts', dir: false }])
  })
  it('legge testo, rifiuta binari e uscite', async () => {
    expect(await ideRead(root, 'src/a.ts')).toBe('const a = 1\n')
    await expect(ideRead(root, 'bin.dat')).rejects.toThrow(/binario/)
    await expect(ideRead(root, '../x')).rejects.toThrow()
    await expect(ideRead('relativa', 'a')).rejects.toThrow()
  })
  it('salva solo se il file non è cambiato su disco', async () => {
    await ideSave(root, 'src/a.ts', 'const a = 2\n', 'const a = 1\n')
    expect(readFileSync(path.join(root, 'src', 'a.ts'), 'utf-8')).toBe('const a = 2\n')
    await expect(ideSave(root, 'src/a.ts', 'x', 'const a = 1\n')).rejects.toThrow(/cambiato/)
  })
  it.skipIf(process.platform === 'win32')('rifiuta i link simbolici', async () => {
    symlinkSync(path.join(root, 'src', 'a.ts'), path.join(root, 'link.ts'))
    await expect(ideRead(root, 'link.ts')).rejects.toThrow(/link/)
  })
})
