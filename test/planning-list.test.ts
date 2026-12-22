import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { newSession } from '@shared/planning/machine'
import { planningStatus, rememberPath, summarize } from '@shared/planning/summary'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../src/main/services/app-notify', () => ({ notifyApp: () => {} }))

vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({ listGitRepos: async () => [] }),
}))

import {
  archiveSession,
  deleteArchived,
  overview,
  readArchived,
  rootDocs,
  startSession,
} from '../src/main/services/planning/session'

describe('elenco dei planning (puro)', () => {
  it('riassume la sessione', () => {
    const s = newSession('modify', 'a1', new Date('2026-01-01'))
    const out = summarize(
      {
        ...s,
        requirements: { ...s.requirements, functional: '\n  Quiz per dominio\naltro' },
        tasks: [
          { id: '1', title: 'x', status: 'done', files: [], note: '', result: '', checks: [] },
          { id: '2', title: 'y', status: 'todo', files: [], note: '', result: '', checks: [] },
        ],
      },
      'f.json',
    )
    expect(out).toMatchObject({
      id: 'a1',
      file: 'f.json',
      title: 'Quiz per dominio',
      tasksDone: 1,
      tasksTotal: 2,
    })
  })

  it('elenca i documenti scritti, in ordine', () => {
    const s = newSession('modify', 'a1', new Date())
    expect(summarize({ ...s, drafts: { TESTING: 't', PLAN: 'p', TODO: '  ' } }).docs).toEqual([
      'PLAN',
      'TESTING',
    ])
  })

  it('calcola lo stato', () => {
    const s = newSession('modify', 'a1', new Date())
    const task = { id: '1', title: 'x', status: 'todo' as const, files: [], note: '', result: '', checks: [] }
    expect(planningStatus(s, false)).toBe('planning')
    expect(planningStatus({ ...s, step: 'todo' }, false)).toBe('planning')
    expect(planningStatus({ ...s, step: 'execution', tasks: [task] }, false)).toBe('waiting')
    expect(planningStatus({ ...s, step: 'execution', tasks: [{ ...task, status: 'running' }] }, false)).toBe(
      'running',
    )
    expect(planningStatus({ ...s, step: 'execution', phase: 'paused' }, false)).toBe('paused')
    expect(planningStatus({ ...s, phase: 'completed' }, true)).toBe('done')
    expect(planningStatus(s, true)).toBe('archived')
  })

  it('ricorda le cartelle senza doppioni, la più recente in testa', () => {
    expect(rememberPath(['C:\\a', 'C:\\b'], 'c:\\B\\')).toEqual(['c:\\B\\', 'C:\\a'])
    expect(rememberPath(['a', 'b', 'c'], 'd', 2)).toEqual(['d', 'a'])
  })
})

describe('elenco dei planning (servizio)', () => {
  let root: string
  let one: string
  beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-plist-'))
    one = path.join(root, 'uno')
    await fs.mkdir(one)
  })
  afterAll(() => fs.rm(root, { recursive: true, force: true }))

  it('mostra i planning attivi, quelli in archivio e le cartelle sparite', async () => {
    const first = await startSession(one, 'create')
    await archiveSession(one, first.id)
    const second = await startSession(one, 'bugfix')
    const third = await startSession(one, 'create')
    const [found, missing] = await overview([one, path.join(root, 'non-esiste')])
    expect(found?.error).toBe('')
    expect(found?.active.map((a) => a.id).sort()).toEqual([second.id, third.id].sort())
    expect(found?.archived.map((a) => a.id)).toEqual([first.id])
    expect(found?.archived[0]?.status).toBe('archived')
    expect(found?.active.every((a) => a.status === 'planning')).toBe(true)
    expect(missing?.error).not.toBe('')
    const file = found?.archived[0]?.file as string
    expect((await readArchived(one, file)).id).toBe(first.id)
    // ogni planning ha la sua cartella
    expect(first.dir).toMatch(/^\.devhub\/plans\/\d{4}-\d{2}-\d{2}-/)
    expect(second.dir).not.toBe(first.dir)
    await fs.writeFile(path.join(one, first.dir, 'PLAN.md'), 'p')
    await fs.writeFile(path.join(one, first.dir, 'TODO.md'), 't')
    expect(await rootDocs(one, first.id, file)).toEqual(['PLAN', 'TODO'])
    expect(await rootDocs(one, second.id)).toEqual([])
    await deleteArchived(one, file, ['PLAN', '../x'])
    expect(await fs.readdir(path.join(one, first.dir))).toEqual(['TODO.md'])
    expect((await overview([one]))[0]?.archived).toEqual([])
    await expect(deleteArchived(one, '../session.json')).rejects.toThrow()
  })

  it('elimina anche il planning in corso, con i .md scelti', async () => {
    const two = path.join(root, 'due')
    await fs.mkdir(two)
    const s = await startSession(two, 'create')
    await fs.writeFile(path.join(two, s.dir, 'PLAN.md'), 'p')
    expect(await rootDocs(two, s.id)).toEqual(['PLAN'])
    await deleteArchived(two, '', ['PLAN'], s.id)
    const [found] = await overview([two])
    expect(found?.active).toEqual([])
    expect(found?.archived).toEqual([])
    expect(await fs.readdir(path.join(two, s.dir))).toEqual([])
    await expect(deleteArchived(two, '', [], s.id)).rejects.toThrow(/non c’è più/)
  })

  it('in archivio legge solo i file scritti dall’app', async () => {
    await expect(readArchived(one, '../session.json')).rejects.toThrow()
    await expect(readArchived(one, '123-abcdef12.json')).rejects.toThrow()
    await expect(overview('x')).rejects.toThrow()
  })
})

describe('controllo dei requisiti (puro)', async () => {
  const { checkPrompt, parseCheck } = await import('@shared/planning/requirements-check')
  it('manda solo i requisiti e legge l’esito', () => {
    expect(checkPrompt({ functional: 'Quiz', nonFunctional: '', extra: '' })).toContain('(vuoto)')
    const out = parseCheck({
      clear: true,
      summary: 'Manca il punteggio.',
      issues: [
        { severity: 'bassa', problem: 'b', suggestion: '' },
        { severity: 'alta', problem: 'a', suggestion: 's' },
        { severity: 'boh', problem: 'c' },
        { problem: '' },
      ],
    })
    expect(out.issues.map((i) => i.problem)).toEqual(['a', 'c', 'b'])
    expect(out.issues[1]?.severity).toBe('media')
    expect(out.clear).toBe(false)
    expect(() => parseCheck({ issues: [] })).toThrow()
  })
})
