import { mkdtemp, readdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { exportDocuments, readMarkdownFiles } from '../src/main/services/documents'
import { DataStorage } from '../src/main/services/storage'
import {
  docTitle,
  parseTags,
  safeFileName,
  titleFromMarkdown,
  uniqueFileNames,
} from '../src/shared/documents'
import { newDoc } from '../src/shared/factories'

describe('nomi file e titoli', () => {
  it('safeFileName toglie i caratteri non ammessi su Windows', () => {
    expect(safeFileName('Guida: A/B?')).toBe('Guida A B')
    expect(safeFileName('   ')).toBe('documento')
    expect(safeFileName('CON')).toBe('_CON')
    expect(safeFileName('fine con punto...')).toBe('fine con punto')
    expect(safeFileName('x'.repeat(300)).length).toBeLessThanOrEqual(100)
  })
  it('uniqueFileNames evita doppioni anche con maiuscole diverse', () => {
    expect(uniqueFileNames(['Note', 'note', 'Note', ''])).toEqual([
      'Note.md',
      'note (2).md',
      'Note (3).md',
      'documento.md',
    ])
  })
  it('titleFromMarkdown usa la prima intestazione o il nome file', () => {
    expect(titleFromMarkdown('a.md', 'testo\n# Il mio titolo\naltro')).toBe('Il mio titolo')
    expect(titleFromMarkdown('guida-rapida.md', 'niente titoli')).toBe('guida-rapida')
  })
  it('docTitle e parseTags', () => {
    expect(docTitle({ title: '', content: '## Primo rigo\nx' })).toBe('Primo rigo')
    expect(docTitle({ title: '', content: '' })).toBe('Documento senza titolo')
    expect(parseTags('a, b ,a,, c')).toEqual(['a', 'b', 'c'])
  })
})

describe('documenti su disco', () => {
  const setup = async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'devhub-docs-'))
    const storage = new DataStorage(dir)
    await storage.init()
    return { dir, storage }
  }

  it('salva, rilegge, cestina ed elimina', async () => {
    const { dir, storage } = await setup()
    const saved = await storage.saveDocument(newDoc({ title: 'Alfa', content: '# Alfa', tags: ['x'] }))
    expect(await readdir(path.join(dir, 'documents'))).toEqual([`${saved.id}.json`])
    await storage.saveDocument({ ...saved, deletedAt: '2026-12-03T00:00:00Z' })
    expect((await storage.listDocuments())[0]?.deletedAt).toBe('2026-12-03T00:00:00Z')
    expect((await storage.loadAll()).documents).toHaveLength(1)
    await storage.removeDocument(saved.id)
    expect(await storage.listDocuments()).toEqual([])
  })

  it('rifiuta id non validi', async () => {
    const { storage } = await setup()
    await expect(storage.saveDocument(newDoc({ id: '../evil' }))).rejects.toThrow(/non valido/)
  })

  it('normalizza file vecchi o incompleti', async () => {
    const { dir, storage } = await setup()
    const { writeFile } = await import('node:fs/promises')
    await writeFile(path.join(dir, 'documents', 'x1.json'), JSON.stringify({ id: 'x1', title: 'Vecchio' }))
    const [doc] = await storage.listDocuments()
    expect(doc).toMatchObject({ id: 'x1', title: 'Vecchio', content: '', tags: [], deletedAt: null })
  })

  it('il backup ZIP include i documenti', async () => {
    const { dir, storage } = await setup()
    await storage.saveDocument(newDoc({ title: 'Alfa' }))
    const { createBackupZip } = await import('../src/main/services/backup')
    expect((await createBackupZip(dir)).files).toBeGreaterThanOrEqual(1)
  })
})

describe('backup dei documenti in una cartella', () => {
  it('scrive un .md per documento in una sottocartella nuova e salta il cestino', async () => {
    const parent = await mkdtemp(path.join(tmpdir(), 'devhub-exp-'))
    const docs = [
      newDoc({ title: 'Guida', content: '# Guida\ntesto' }),
      newDoc({ title: 'Guida', content: 'altro' }),
      newDoc({ title: 'Cestinato', deletedAt: '2026-12-01T00:00:00Z' }),
    ]
    const date = new Date('2026-12-03T10:00:00Z')
    const r = await exportDocuments(parent, docs, date)
    expect(r.count).toBe(2)
    expect(path.basename(r.folder)).toBe('documenti-2026-12-03')
    expect((await readdir(r.folder)).sort()).toEqual(['Guida (2).md', 'Guida.md'])
    expect(await readFile(path.join(r.folder, 'Guida.md'), 'utf8')).toBe('# Guida\ntesto')
    // Un secondo backup lo stesso giorno non sovrascrive il primo.
    const again = await exportDocuments(parent, docs, date)
    expect(path.basename(again.folder)).toBe('documenti-2026-12-03 (2)')
  })

  it('readMarkdownFiles legge testo e scarta i binari', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'devhub-imp-'))
    const { writeFile } = await import('node:fs/promises')
    await writeFile(path.join(dir, 'a.md'), '# A')
    await writeFile(path.join(dir, 'b.md'), Buffer.from([65, 0, 66]))
    const files = await readMarkdownFiles([path.join(dir, 'a.md'), path.join(dir, 'b.md')])
    expect(files).toEqual([{ name: 'a.md', content: '# A' }])
  })
})
