import { addRecentFolder } from '@shared/work-folder'
import { atom } from 'jotai'
import { readRecentFolders, readWorkFolder, writeRecentFolders, writeWorkFolder } from '../lib/workFolder'

const base = atom(readWorkFolder())

/**
 * Cartella di lavoro: l'unica scelta di cartella dell'app. La imposta la barra laterale e
 * il clone o la creazione di una repo; IDE, Claude, Terminale, Git e Planning la leggono da qui.
 * Scriverla la salva e la mette in cima alla cronologia.
 */
export const workFolderAtom = atom(
  (get) => get(base),
  (_get, set, dir: string) => {
    const clean = dir.trim()
    if (!clean) return
    writeWorkFolder(clean)
    writeRecentFolders(addRecentFolder(readRecentFolders(), clean))
    set(base, clean)
  },
)
