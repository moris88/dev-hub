import type { ListTodo } from 'lucide-react'

/** Una riga dei risultati della ricerca globale (dato da aprire o comando da eseguire). */
export interface Hit {
  key: string
  group: string
  title: string
  detail?: string
  icon: typeof ListTodo
  go: () => void
  /** Se c'è, sceglierla scrive questo testo nel campo invece di chiudere la ricerca. */
  fill?: string
}

/** Minuscolo e senza accenti, per confronti tolleranti. */
export const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
