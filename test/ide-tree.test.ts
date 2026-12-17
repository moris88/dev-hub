import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { ideCopy, ideRename, ideTrash } from '../src/main/services/ide-files'
import { copyName, isInsideRel, parentRel, remapPath } from '../src/shared/ide'

const trashed: string[] = []
vi.mock('electron', () => ({
  shell: {
    trashItem: async (p: string) => {
      trashed.push(p)
      rmSync(p, { recursive: true, force: true })
    },
  },
}))

describe('shared/ide: albero', () => {
  it('ricava la cartella del genitore', () => {
    expect(parentRel('a.ts')).toBe('')
    expect(parentRel('src/a/b.ts')).toBe('src/a')
  })

  it('riconosce le voci dentro una cartella', () => {
    expect(isInsideRel('src/a', 'src')).toBe(true)
    expect(isInsideRel('src', 'src')).toBe(true)
    expect(isInsideRel('srcx/a', 'src')).toBe(false)
  })

  it('rimappa i percorsi dopo rinomina ed eliminazione', () => {
    expect(remapPath('src/a/b.ts', 'src/a', 'src/z')).toBe('src/z/b.ts')
    expect(remapPath('src/a', 'src/a', 'src/z')).toBe('src/z')
    expect(remapPath('src/ab.ts', 'src/a', 'src/z')).toBe('src/ab.ts')
    expect(remapPath('src/a/b.ts', 'src/a', null)).toBeNull()
  })

  it('crea il nome della copia senza duplicati', () => {
    expect(copyName('a.ts', false, new Set())).toBe('a.ts')
    expect(copyName('a.ts', false, new Set(['a.ts']))).toBe('a copia.ts')
    expect(copyName('a.ts', false, new Set(['a.ts', 'a copia.ts']))).toBe('a copia 2.ts')
    expect(copyName('src', true, new Set(['src']))).toBe('src copia')
    expect(copyName('.env', false, new Set(['.env']))).toBe('.env copia')
  })
})

describe('main/services/ide-files', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'devhub-ide-files-'))
  afterAll(() => rmSync(root, { recursive: true, force: true }))

  it('rinomina un file nella sua cartella', async () => {
    mkdirSync(path.join(root, 'r'), { recursive: true })
    writeFileSync(path.join(root, 'r/vecchio.ts'), 'x')
    await expect(ideRename(root, 'r/vecchio.ts', 'nuovo.ts')).resolves.toBe('r/nuovo.ts')
    expect(existsSync(path.join(root, 'r/nuovo.ts'))).toBe(true)
  })

  it('non sovrascrive una voce esistente nella rinomina', async () => {
    writeFileSync(path.join(root, 'r/occupato.ts'), 'x')
    await expect(ideRename(root, 'r/nuovo.ts', 'occupato.ts')).rejects.toThrow('esiste già')
  })

  it('copia un file con il nome «copia» se la destinazione ne ha già uno', async () => {
    writeFileSync(path.join(root, 'uno.md'), 'ciao')
    await expect(ideCopy(root, 'uno.md', '')).resolves.toBe('uno copia.md')
    expect(readFileSync(path.join(root, 'uno copia.md'), 'utf-8')).toBe('ciao')
  })

  it('copia una cartella intera dentro un’altra', async () => {
    mkdirSync(path.join(root, 'sorg/sotto'), { recursive: true })
    writeFileSync(path.join(root, 'sorg/sotto/f.txt'), 'dentro')
    mkdirSync(path.join(root, 'dest'))
    await expect(ideCopy(root, 'sorg', 'dest')).resolves.toBe('dest/sorg')
    expect(readFileSync(path.join(root, 'dest/sorg/sotto/f.txt'), 'utf-8')).toBe('dentro')
  })

  it('rifiuta di copiare una cartella dentro se stessa', async () => {
    await expect(ideCopy(root, 'sorg', 'sorg/sotto')).rejects.toThrow('dentro se stessa')
  })

  it('rifiuta le cartelle che contengono link simbolici', async () => {
    mkdirSync(path.join(root, 'con-link'))
    try {
      symlinkSync(path.join(root, 'uno.md'), path.join(root, 'con-link/l'))
    } catch {
      return // su Windows senza permessi per i link simbolici il caso non si può creare
    }
    await expect(ideCopy(root, 'con-link', '')).rejects.toThrow('link simbolici')
  })

  it('sposta nel cestino e non tocca la radice', async () => {
    writeFileSync(path.join(root, 'da-buttare.txt'), 'x')
    await ideTrash(root, 'da-buttare.txt')
    // Il servizio risolve la radice con fs.promises.realpath (nativo: su Windows CI «RUNNER~1» diventa il nome lungo);
    // realpathSync JS non lo espande, quindi il confronto usa la versione nativa.
    expect(trashed.at(-1)).toBe(path.join(realpathSync.native(root), 'da-buttare.txt'))
    await expect(ideTrash(root, '')).rejects.toThrow('radice')
    await expect(ideRename(root, '', 'nome')).rejects.toThrow('radice')
  })
})
