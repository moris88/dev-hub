import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newNote, newTask } from '@shared/factories'
import { CAPTURES_OWNER, classifyFiles, totalBytes, usageBySource } from '@shared/stored-files'
import { noteFromTask } from '@shared/task-note'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'devhub-att-'))
vi.mock('../src/main/services/app-config', () => ({ getStorage: () => ({ dir }) }))

import {
  addAttachment,
  copyAttachments,
  listAllAttachments,
  removeAttachment,
} from '../src/main/services/attachments'

describe('file della cartella dati', () => {
  beforeAll(async () => {
    await addAttachment(CAPTURES_OWNER, 'schermo.png', new Uint8Array([1, 2, 3]))
  })

  it('li elenca tutti con dimensione e tipo, ignorando i nomi estranei', async () => {
    writeFileSync(join(dir, 'attachments', CAPTURES_OWNER, 'a mano.txt'), 'x')
    const files = await listAllAttachments()
    expect(files).toHaveLength(1)
    expect(files[0]).toMatchObject({
      ownerId: CAPTURES_OWNER,
      name: 'schermo.png',
      size: 3,
      mime: 'image/png',
    })
  })

  it('copia gli allegati sotto un altro elemento, saltando quelli mancanti; la copia è indipendente', async () => {
    const original = await addAttachment('task-1', 'nota.txt', new Uint8Array([1, 2]))
    const copied = await copyAttachments('task-1', 'note-1', [original.id, 'non-esiste'])
    expect(copied).toHaveLength(1)
    expect(copied[0]?.id).not.toBe(original.id)
    await removeAttachment('task-1', original.id)
    const files = await listAllAttachments()
    expect(files.filter((f) => f.ownerId === 'note-1')).toMatchObject([{ name: 'nota.txt', size: 2 }])
    expect(files.some((f) => f.ownerId === 'task-1')).toBe(false)
  })

  it('rifiuta identificativi che escono dalla cartella', async () => {
    await expect(copyAttachments('task-1', '../fuori', ['x'])).resolves.toEqual([])
    await expect(addAttachment('..', 'a.txt', new Uint8Array())).rejects.toThrow()
  })
})

describe('origine degli allegati', () => {
  const att = (id: string, size: number) => ({ id, name: `${id}.png`, mime: 'image/png', size, addedAt: '' })
  const task = newTask({ title: 'Il task', attachments: [att('a', 10)], deletedAt: '2026-12-01' })
  const note = newNote({ title: 'La nota', attachments: [att('b', 20)] })

  it('collega ogni file al suo elemento e somma lo spazio', () => {
    const files = classifyFiles(
      [
        { ...att('a', 10), ownerId: task.id },
        { ...att('b', 20), ownerId: note.id },
        { ...att('c', 30), ownerId: CAPTURES_OWNER },
        { ...att('d', 40), ownerId: task.id }, // il task non lo elenca
      ],
      { tasks: [task], notes: [note], estimates: [] },
    )
    expect(files.map((f) => f.source)).toEqual(['task', 'note', 'capture', 'orphan'])
    expect(files[0]).toMatchObject({ owner: 'Il task', trashed: true })
    expect(totalBytes(files)).toBe(100)
    expect(usageBySource(files).find((u) => u.source === 'note')).toMatchObject({ count: 1, bytes: 20 })
  })
})

describe('task copiato in nota adesiva', () => {
  it('porta titolo, descrizione, sottotask, tag e scadenza, e resta collegata al task', () => {
    const task = newTask({
      title: 'Rilascio',
      description: 'Da fare **oggi**',
      tags: ['web'],
      dueDate: '2026-12-10',
      subtasks: [
        { id: 's1', title: 'build', completed: true, completedAt: null },
        { id: 's2', title: 'pubblica', completed: false, completedAt: null },
      ],
    })
    const note = noteFromTask(task)
    expect(note.id).not.toBe(task.id)
    expect(note).toMatchObject({ title: 'Rilascio', tags: ['web'], dueDate: '2026-12-10', taskId: task.id })
    expect(note.content).toBe('Da fare **oggi**\n\n- [x] build\n- [ ] pubblica')
    expect(note.attachments).toEqual([])
  })
})
