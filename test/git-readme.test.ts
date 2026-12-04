import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { MAX_README_BYTES, pickReadme } from '@shared/git'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ dir: '' }))
vi.mock('../src/main/services/git', () => ({ repoFolder: async () => state.dir }))

import { readReadme } from '../src/main/services/git-readme'

describe('pickReadme', () => {
  it('sceglie il README preferendo Markdown e ignora gli altri file', () => {
    expect(pickReadme(['src', 'README.txt', 'readme.md', 'package.json'])).toBe('readme.md')
    expect(pickReadme(['README', 'README.rst'])).toBe('README')
    expect(pickReadme(['README.md', 'README.markdown'])).toBe('README.md')
    expect(pickReadme(['README.md.bak', 'README-it.md', 'docs'])).toBeNull()
    expect(pickReadme([])).toBeNull()
  })
})

describe('readReadme', () => {
  let tmp = ''
  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-readme-')))
  })
  afterAll(async () => {
    await fs.rm(tmp, { recursive: true, force: true })
  })
  const repo = async (files: Record<string, string>) => {
    state.dir = await fs.mkdtemp(path.join(tmp, 'r-'))
    for (const [n, c] of Object.entries(files)) await fs.writeFile(path.join(state.dir, n), c)
    return state.dir
  }

  it('legge il Markdown, toglie il BOM e distingue il testo semplice', async () => {
    await repo({ 'README.md': '﻿# Titolo\n\nTesto', 'README.txt': 'altro' })
    expect(await readReadme('x')).toEqual({
      name: 'README.md',
      content: '# Titolo\n\nTesto',
      truncated: false,
      markdown: true,
    })
    await repo({ README: 'solo testo' })
    expect(await readReadme('x')).toMatchObject({ name: 'README', markdown: true })
    await repo({ 'README.txt': 'solo testo' })
    expect(await readReadme('x')).toMatchObject({ markdown: false })
  })

  it('senza README restituisce null; i file grandi sono tagliati', async () => {
    await repo({ 'altro.md': 'x' })
    expect(await readReadme('x')).toBeNull()
    await repo({ 'README.md': 'a'.repeat(MAX_README_BYTES + 100) })
    const r = await readReadme('x')
    expect(r?.truncated).toBe(true)
    expect(r?.content).toHaveLength(MAX_README_BYTES)
  })

  it('un README che punta fuori dalla repo non viene letto', async () => {
    const outside = path.join(tmp, 'segreto.txt')
    await fs.writeFile(outside, 'riservato')
    const dir = await repo({})
    await fs.symlink(outside, path.join(dir, 'README.md')).catch(() => undefined)
    const r = await readReadme('x')
    expect(r?.content ?? '').not.toContain('riservato')
  })
})
