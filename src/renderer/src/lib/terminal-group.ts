import { useSyncExternalStore } from 'react'
import { createTerminalController, type TerminalController, type TerminalPlace } from './terminal-session'

/** Un terminale del gruppo: una sessione indipendente con il suo processo. */
export interface TerminalTab {
  id: string
  title: string
  terminal: TerminalController
}

export interface TerminalGroupState {
  tabs: TerminalTab[]
  activeId: string | null
}

export interface TerminalGroup {
  useState(): TerminalGroupState
  /** Aggiunge un terminale (ancora fermo) e lo rende attivo. `detail` è la cartella o lo script mostrati. */
  add(title: string, detail?: string): TerminalTab
  select(id: string): void
  /** Chiude il processo e toglie la scheda; se era attiva, si passa a quella vicina. */
  remove(id: string): void
  /** Chiude tutti i processi e toglie tutte le schede. */
  closeAll(): void
  /** Numero di schede aperte in questo momento. */
  count(): number
}

/**
 * Più terminali indipendenti in una sezione (Terminale, Claude, IDE). Lo stato vive fuori da React:
 * cambiando sezione i processi restano aperti e le schede si ritrovano così come erano.
 */
export function createTerminalGroup(options: {
  place: TerminalPlace
  shiftEnterNewline?: boolean
}): TerminalGroup {
  let state: TerminalGroupState = { tabs: [], activeId: null }
  let counter = 0
  const listeners = new Set<() => void>()
  const set = (next: TerminalGroupState) => {
    state = next
    for (const listener of listeners) listener()
  }
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  const remove = (id: string) => {
    const index = state.tabs.findIndex((t) => t.id === id)
    if (index < 0) return
    state.tabs[index]?.terminal.dispose()
    const tabs = state.tabs.filter((t) => t.id !== id)
    const next = tabs[index] ?? tabs[index - 1]
    set({
      tabs,
      activeId: state.activeId === id ? (next?.id ?? null) : state.activeId,
    })
  }

  return {
    useState: () => useSyncExternalStore(subscribe, () => state),
    add: (title, detail = '') => {
      counter += 1
      const id = `terminal-${counter}`
      const terminal = createTerminalController({
        shiftEnterNewline: options.shiftEnterNewline,
        info: {
          place: options.place,
          label: (cwd) => ({ title, detail: detail || cwd }),
          // Chiusura dalla barra laterale: la scheda non resta aperta vuota.
          onClosed: () => remove(id),
        },
      })
      const tab: TerminalTab = { id, title, terminal }
      set({ tabs: [...state.tabs, tab], activeId: id })
      return tab
    },
    select: (id) => {
      if (state.tabs.some((t) => t.id === id)) set({ ...state, activeId: id })
    },
    remove,
    closeAll: () => {
      for (const tab of [...state.tabs]) remove(tab.id)
    },
    count: () => state.tabs.length,
  }
}
