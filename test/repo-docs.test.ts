import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { listRepoDocs } from '../src/main/services/repo-docs'
import { filterRepoDocs, isMarkdownName, type RepoDoc, skipRepoDir } from '../src/shared/repo-docs'

describe('shared/repo-docs', () => {
  it('riconosce i Markdown e salta le cartelle di repo e build', () => {
    expect(isMarkdownName('README.md')).toBe(true)
    expect(isMarkdownName('guida.MARKDOWN')).toBe(true)
    expect(isMarkdownName('index.ts')).toBe(false)
    expect(skipRepoDir('node_modules')).toBe(true)
    expect(skipRepoDir('.git')).toBe(true)
    expect(skipRepoDir('docs')).toBe(false)
  })

  it('filtra per parole su tutto il percorso', () => {
    const list: RepoDoc[] = [
      { path: 'docs/API.md', name: 'API.md', size: 1, modifiedAt: '' },
      { path: 'README.md', name: 'README.md', size: 1, modifiedAt: '' },
    ]
    expect(filterRepoDocs(list, 'docs api').map((d) => d.path)).toEqual(['docs/API.md'])
    expect(filterRepoDocs(list, '  ')).toHaveLength(2)
  })
})

describe('services/repo-docs', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'repodocs-'))
  mkdirSync(path.join(root, 'docs', 'sub'), { recursive: true })
  mkdirSync(path.join(root, 'node_modules', 'pkg'), { recursive: true })
  mkdirSync(path.join(root, '.git'))
  writeFileSync(path.join(root, 'README.md'), '# Ciao')
  writeFileSync(path.join(root, 'docs', 'sub', 'guida.md'), '# Guida')
  writeFileSync(path.join(root, 'docs', 'codice.ts'), 'export {}')
  writeFileSync(path.join(root, 'node_modules', 'pkg', 'LICENSE.md'), 'x')
  writeFileSync(path.join(root, '.git', 'NOTE.md'), 'x')
  afterAll(() => rmSync(root, { recursive: true, force: true }))

  it('elenca solo i Markdown, ricorsivamente, senza cartelle di repo', async () => {
    const docs = await listRepoDocs(root)
    expect(docs.map((d) => d.path)).toEqual(['docs/sub/guida.md', 'README.md'])
    expect(docs[1]?.size).toBe(6)
  })

  it('rifiuta una cartella inesistente', async () => {
    await expect(listRepoDocs(path.join(root, 'non-esiste'))).rejects.toThrow()
  })
})
