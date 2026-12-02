import { mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { allowedEntry, createBackupZip, restoreBackupZip } from '../src/main/services/backup'

describe('backup ZIP', () => {
  it('ammette solo i file dati', () => {
    expect(allowedEntry('tasks.json')).toBe('tasks.json')
    expect(allowedEntry('notes/abc-1.json')).toBe('notes/abc-1.json')
    expect(allowedEntry('calendar/2026-12-07.json')).toBe('calendar/2026-12-07.json')
    expect(allowedEntry('../tasks.json')).toBeNull()
    expect(allowedEntry('notes/../../x.json')).toBeNull()
    expect(allowedEntry('backups/2026/tasks.json')).toBeNull()
    expect(allowedEntry('evil.exe')).toBeNull()
    expect(allowedEntry('attachments/t1/abc-foto.png')).toBe('attachments/t1/abc-foto.png')
    expect(allowedEntry('attachments/t1/../x.png')).toBeNull()
    expect(allowedEntry('attachments/t1/sub/x.png')).toBeNull()
    expect(allowedEntry('attachments/../x.png')).toBeNull()
    expect(allowedEntry('attachments/t1/.hidden')).toBeNull()
  })

  it('esporta e reimporta, con copia di sicurezza dei dati precedenti', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'devhub-'))
    await mkdir(path.join(dir, 'notes'))
    await writeFile(path.join(dir, 'tasks.json'), '{"schemaVersion":1,"items":[1]}')
    await writeFile(path.join(dir, 'notes', 'n1.json'), '{"id":"n1"}')
    const { data, files } = await createBackupZip(dir)
    expect(files).toBe(2)

    await writeFile(path.join(dir, 'tasks.json'), '{"schemaVersion":1,"items":[]}')
    await writeFile(path.join(dir, 'notes', 'extra.json'), '{"id":"extra"}')
    const r = await restoreBackupZip(dir, data)
    expect(r.files).toBe(2)
    expect(await readFile(path.join(dir, 'tasks.json'), 'utf-8')).toContain('[1]')
    expect(await readdir(path.join(dir, 'notes'))).toEqual(['n1.json'])
    expect((await readdir(path.join(dir, 'backups'))).some((n) => n.startsWith('prima-import-'))).toBe(true)
  })

  it('include gli allegati nel backup e li ripristina', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'devhub-'))
    await mkdir(path.join(dir, 'attachments', 't1'), { recursive: true })
    await writeFile(path.join(dir, 'tasks.json'), '{"schemaVersion":1,"items":[]}')
    await writeFile(path.join(dir, 'attachments', 't1', 'a1-foto.png'), Buffer.from([1, 2, 3, 4]))
    const { data, files } = await createBackupZip(dir)
    expect(files).toBe(2)

    await writeFile(path.join(dir, 'attachments', 't1', 'a2-altro.png'), Buffer.from([9]))
    await restoreBackupZip(dir, data)
    expect(await readdir(path.join(dir, 'attachments', 't1'))).toEqual(['a1-foto.png'])
    expect([...(await readFile(path.join(dir, 'attachments', 't1', 'a1-foto.png')))]).toEqual([1, 2, 3, 4])
    const [backupName] = (await readdir(path.join(dir, 'backups'))).filter((n) =>
      n.startsWith('prima-import-'),
    )
    expect(await readdir(path.join(dir, 'backups', backupName ?? '', 'attachments', 't1'))).toContain(
      'a2-altro.png',
    )
  })

  it('rifiuta ZIP non validi o con JSON rotti senza toccare i dati', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'devhub-'))
    await writeFile(path.join(dir, 'tasks.json'), '{"keep":true}')
    await expect(restoreBackupZip(dir, strToU8('non uno zip'))).rejects.toThrow()
    await expect(restoreBackupZip(dir, zipSync({ 'tasks.json': strToU8('{rotto') }))).rejects.toThrow(/JSON/)
    await expect(restoreBackupZip(dir, zipSync({ 'altro.txt': strToU8('x') }))).rejects.toThrow(
      /non contiene/,
    )
    expect(await readFile(path.join(dir, 'tasks.json'), 'utf-8')).toBe('{"keep":true}')
  })
})
