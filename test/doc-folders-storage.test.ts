import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DataStorage } from '../src/main/services/storage'
import { newDoc, newDocFolder } from '../src/shared/factories'

describe('DataStorage: cartelle dei documenti', () => {
  it('crea, rinomina ed elimina una cartella senza toccare i documenti', async () => {
    const storage = new DataStorage(await mkdtemp(path.join(tmpdir(), 'devhub-docfolders-')))
    await storage.init()
    const folder = await storage.saveDocFolder(newDocFolder({ name: 'Lavoro' }))
    const doc = await storage.saveDocument(
      newDoc({ title: 'Verbale', content: '# Verbale', folderId: folder.id }),
    )

    await expect(storage.saveDocFolder(newDocFolder({ name: 'lavoro' }))).rejects.toThrow(/già una cartella/)

    await storage.saveDocFolder({ ...folder, name: 'Ufficio' })
    expect((await storage.listDocFolders()).map((f) => f.name)).toEqual(['Ufficio'])

    const before = (await storage.listDocuments()).find((d) => d.id === doc.id)
    expect(before?.folderId).toBe(folder.id)

    await storage.removeDocFolder(folder.id)
    expect(await storage.listDocFolders()).toEqual([])
    const after = (await storage.listDocuments()).find((d) => d.id === doc.id)
    expect(after?.folderId).toBeNull()
    expect(after?.updatedAt).toBe(before?.updatedAt)
    expect(after?.content).toBe('# Verbale')
  })
})
