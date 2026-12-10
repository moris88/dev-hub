/** I file .md che il planning scrive nella cartella e che si possono togliere alla fine (puro). */
import type { DocName } from './types'

export const REMOVABLE_DOCS: DocName[] = ['PLAN', 'TODO', 'ENDING', 'TESTING', 'BUGS']

/** Dall'interfaccia: solo nomi noti, senza doppioni. */
export function parseDocList(raw: unknown): DocName[] {
  if (!Array.isArray(raw)) return []
  return REMOVABLE_DOCS.filter((d) => raw.includes(d))
}
