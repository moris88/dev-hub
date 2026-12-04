import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type GitRepo, normalizeGitRepo } from '@shared/git'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({ repos: new Map<string, unknown>() }))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({ listGitRepos: async () => [...store.repos.values()] as GitRepo[] }),
}))

import { workflowFiles, workflowRead, workflowSave } from '../src/main/services/git-actions'

describe('file dei workflow', () => {
  let dir = ''
  beforeAll(async () => {
    dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-wf-')))
    store.repos.set('A', normalizeGitRepo({ id: 'A', name: 'a', path: dir }))
  })
  afterAll(async () => fs.rm(dir, { recursive: true, force: true }))

  it('crea la cartella al primo salvataggio, poi elenca e rilegge', async () => {
    expect(await workflowFiles('A')).toEqual([])
    expect(await workflowRead('A', 'ci.yml')).toBeNull()
    await workflowSave('A', 'ci.yml', 'on: push\n', null)
    await expect(workflowSave('A', 'ci.yml', 'x\n', null)).rejects.toThrow(/cambiato su disco/)
    expect(await workflowFiles('A')).toEqual(['ci.yml'])
    expect(await workflowRead('A', 'ci.yml')).toBe('on: push\n')
    await expect(workflowSave('A', '../ci.yml', 'x\n', null)).rejects.toThrow()
  })

  it.skipIf(process.platform === 'win32')('non attraversa cartelle collegate', async () => {
    const other = await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-wf2-'))
    store.repos.set('B', normalizeGitRepo({ id: 'B', name: 'b', path: other }))
    await fs.symlink(path.join(dir, '.github'), path.join(other, '.github'))
    await expect(workflowSave('B', 'x.yml', 'on: push\n', null)).rejects.toThrow(/cartella normale/)
    await fs.rm(other, { recursive: true, force: true })
  })
})
