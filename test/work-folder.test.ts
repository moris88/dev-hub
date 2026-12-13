import { describe, expect, it } from 'vitest'
import {
  addRecentFolder,
  folderName,
  parseRecentFolders,
  RECENT_FOLDERS_MAX,
  removeRecentFolder,
} from '../src/shared/work-folder'

describe('nome della cartella di lavoro', () => {
  it('mostra l’ultimo pezzo del percorso, con / e \\', () => {
    expect(folderName('E:\\Progetti\\PERSONALI\\dev-hub')).toBe('dev-hub')
    expect(folderName('/home/mauri/app/')).toBe('app')
    expect(folderName('C:/repo')).toBe('repo')
  })

  it('una stringa vuota non ha nome', () => {
    expect(folderName('  ')).toBe('')
  })
})

describe('cronologia delle cartelle di lavoro', () => {
  it('mette la cartella scelta in cima senza doppioni (Windows non distingue le maiuscole)', () => {
    const list = addRecentFolder(['C:/a', 'C:/b'], 'c:\\A\\')
    expect(list).toEqual(['c:\\A\\', 'C:/b'])
  })

  it('tiene al massimo le cartelle previste e scarta le voci non valide', () => {
    const many = Array.from({ length: RECENT_FOLDERS_MAX + 3 }, (_, i) => `C:/p${i}`)
    expect(parseRecentFolders(many)).toHaveLength(RECENT_FOLDERS_MAX)
    expect(parseRecentFolders(['', 4, null, 'C:/x', 'C:/x'])).toEqual(['C:/x'])
    expect(parseRecentFolders('non è una lista')).toEqual([])
  })

  it('rimuove una cartella dalla cronologia', () => {
    expect(removeRecentFolder(['C:/a', 'C:/b'], 'c:/A')).toEqual(['C:/b'])
  })
})
