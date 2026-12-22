import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { GitRepo } from '@shared/git'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../src/main/services/app-notify', () => ({ notifyApp: () => {} }))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({ listGitRepos: async () => [] as GitRepo[] }),
}))

import { discardCreated, wipeDevhub } from '../src/main/services/planning/discard'
import { applyWrites } from '../src/main/services/planning/files'
import * as planning from '../src/main/services/planning/session'

const exists = (file: string) =>
  fs.access(file).then(
    () => true,
    () => false,
  )

describe('Planning: scarta e cancella tutto', () => {
  let tmp = ''
  let dir = ''
  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-discard-')))
    dir = path.join(tmp, 'progetto')
    await fs.mkdir(path.join(dir, 'src'), { recursive: true })
  })
  afterAll(() => fs.rm(tmp, { recursive: true, force: true }))

  /** Un planning con un task già fatto, così ci sono scritture da annullare. */
  async function withTask() {
    const s = await planning.startSession(dir, 'create')
    return planning.change(dir, s.id, (x) => ({
      ...x,
      tasks: [{ id: 't1', title: 'Task', status: 'done', files: [], note: '', result: '', checks: [] }],
    }))
  }

  it('cancella solo i file creati dal planning e ancora come li ha scritti', async () => {
    const s = await withTask()
    // esistente prima del planning: modificato, non si tocca
    await fs.writeFile(path.join(dir, 'src', 'vecchio.ts'), 'a')
    await applyWrites(dir, s.id, 't1', [
      { path: 'src/nuovo.ts', before: null, after: Buffer.from('export {}') },
      { path: 'src/cambiato.ts', before: null, after: Buffer.from('x') },
      { path: 'src/vecchio.ts', before: Buffer.from('a'), after: Buffer.from('b') },
    ])
    // l'utente cambia un file creato dal planning dopo che è stato scritto
    await fs.writeFile(path.join(dir, 'src', 'cambiato.ts'), 'mio')

    const out = await discardCreated(dir, s.id)
    expect(out).toEqual({ removed: ['src/nuovo.ts'], kept: ['src/cambiato.ts'] })
    expect(await exists(path.join(dir, 'src', 'nuovo.ts'))).toBe(false)
    expect(await fs.readFile(path.join(dir, 'src', 'cambiato.ts'), 'utf-8')).toBe('mio')
    expect(await fs.readFile(path.join(dir, 'src', 'vecchio.ts'), 'utf-8')).toBe('b')
  })

  it('rifiuta di scartare mentre un task è in corso', async () => {
    const s = await withTask()
    await planning.change(dir, s.id, (x) => ({
      ...x,
      tasks: x.tasks.map((t) => ({ ...t, status: 'running' as const })),
    }))
    await expect(discardCreated(dir, s.id)).rejects.toThrow(/operazione in corso/)
  })

  it('cancella tutta la cartella .devhub, e basta', async () => {
    // cartella propria: il test precedente lascia una sessione con un task in corso
    const other = path.join(tmp, 'altro')
    await fs.mkdir(other, { recursive: true })
    await planning.startSession(other, 'create')
    expect(await exists(path.join(other, '.devhub'))).toBe(true)
    await wipeDevhub(other)
    expect(await exists(path.join(other, '.devhub'))).toBe(false)
    // senza .devhub non c'è niente da fare: nessun errore
    await expect(wipeDevhub(other)).resolves.toBeUndefined()
  })
})
