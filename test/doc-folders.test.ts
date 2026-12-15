import { describe, expect, it } from 'vitest'
import {
  cleanFolderName,
  DOC_FOLDER_NAME_MAX,
  docMatchesFolder,
  folderNameError,
} from '../src/shared/doc-folders'

describe('cartelle dei documenti', () => {
  it('pulisce il nome: spazi compressi, bordi tolti, lunghezza massima', () => {
    expect(cleanFolderName('  Progetto   Alfa ')).toBe('Progetto Alfa')
    expect(cleanFolderName('a'.repeat(DOC_FOLDER_NAME_MAX + 10))).toHaveLength(DOC_FOLDER_NAME_MAX)
  })

  it('rifiuta nome vuoto e doppioni ignorando le maiuscole', () => {
    const folders = [{ id: 'a', name: 'Lavoro' }]
    expect(folderNameError('   ', folders)).toBe('Il nome della cartella è vuoto.')
    expect(folderNameError(' lavoro ', folders)).toBe('Esiste già una cartella con questo nome.')
    expect(folderNameError('Studio', folders)).toBeNull()
  })

  it('in rinomina la cartella può tenere il proprio nome', () => {
    const folders = [{ id: 'a', name: 'Lavoro' }]
    expect(folderNameError('LAVORO', folders, 'a')).toBeNull()
  })

  it('il filtro sceglie tutti i documenti o quelli di una cartella', () => {
    expect(docMatchesFolder({ folderId: null }, 'all')).toBe(true)
    expect(docMatchesFolder({ folderId: 'a' }, 'all')).toBe(true)
    expect(docMatchesFolder({ folderId: null }, 'a')).toBe(false)
    expect(docMatchesFolder({ folderId: 'a' }, 'a')).toBe(true)
    expect(docMatchesFolder({ folderId: 'b' }, 'a')).toBe(false)
  })
})
