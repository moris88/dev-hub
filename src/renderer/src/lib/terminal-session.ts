import type { TerminalShellId } from '@shared/terminal'
import type { FitAddon } from '@xterm/addon-fit'
import type { ITheme, Terminal } from '@xterm/xterm'
import { useSyncExternalStore } from 'react'

export interface TerminalState {
  status: 'idle' | 'starting' | 'running' | 'exited'
  error: string
  /** Cartella (o nome dello script) con cui è stato avviato il processo. */
  cwd: string
}

/** Dove si ritrova un terminale aperto. */
export type TerminalPlace =
  | { view: 'tools'; tool?: string }
  | { view: 'claude' }
  | { view: 'ide' }
  | { view: 'terminal' }
  | { view: 'git'; repoId: string }

export interface TerminalInfo {
  place: TerminalPlace
  /** Come presentarlo; `cwd` è la cartella (o lo script) con cui è partito. */
  label(cwd: string): { title: string; detail: string }
  /** Chiamato quando il terminale viene chiuso dalla barra laterale: la scheda va tolta dalla sua sezione. */
  onClosed?(): void
}

export interface RunningTerminal {
  key: number
  title: string
  detail: string
  place: TerminalPlace
  close(): void
}

// Elenco dei processi vivi di tutta la finestra, per mostrarli ovunque ci si trovi.
const sources = new Set<() => RunningTerminal | null>()
const watchers = new Set<() => void>()
let running: RunningTerminal[] = []
let nextKey = 0

function publish() {
  running = [...sources].map((read) => read()).filter((t): t is RunningTerminal => t !== null)
  for (const watcher of watchers) watcher()
}

const watch = (watcher: () => void) => {
  watchers.add(watcher)
  return () => {
    watchers.delete(watcher)
  }
}

/** I terminali con un processo in esecuzione (quelli terminati non contano). */
export const useRunningTerminals = (): RunningTerminal[] => useSyncExternalStore(watch, () => running)

type Launch = (terminal: { id: string; cols: number; rows: number }) => Promise<void>

export interface TerminalController {
  useState(): TerminalState
  start(shell: TerminalShellId, cwd: string): Promise<void>
  /** Avvia un processo preparato altrove: `launch` riceve l'id e le dimensioni del terminale. */
  launch(label: string, launch: Launch): Promise<void>
  close(): void
  /** Chiude il processo e toglie il terminale dall'elenco dei processi: non si riusa più. */
  dispose(): void
  fit(): void
  /** Collega il terminale al riquadro della vista; la funzione restituita lo stacca senza chiuderlo. */
  attach(element: HTMLElement): () => void
}

interface Session {
  id: string
  term: Terminal
  fit: FitAddon
  host: HTMLDivElement
  dispose: () => void
}

function readTheme(): ITheme {
  const css = getComputedStyle(document.documentElement)
  const value = (name: string) => css.getPropertyValue(name).trim() || undefined
  return {
    background: value('--c-bg'),
    foreground: value('--c-text'),
    cursor: value('--accent'),
    cursorAccent: value('--c-bg'),
    selectionBackground: value('--c-thumb'),
  }
}

const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/**
 * Una sessione di terminale che vive fuori da React: cambiando sezione il processo resta aperto e al
 * ritorno si ritrova lo stesso schermo. Con `shiftEnterNewline` Maiusc+Invio va a capo senza inviare.
 */
export function createTerminalController(
  options: { shiftEnterNewline?: boolean; info?: TerminalInfo } = {},
): TerminalController {
  let state: TerminalState = { status: 'idle', error: '', cwd: '' }
  let session: Session | null = null
  let container: HTMLElement | null = null
  const listeners = new Set<() => void>()

  const set = (next: Partial<TerminalState>) => {
    state = { ...state, ...next }
    for (const listener of listeners) listener()
    publish()
  }
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  const refit = () => {
    if (!session || !container?.clientWidth || !container.clientHeight) return
    try {
      session.fit.fit()
    } catch {
      // il riquadro non è ancora misurabile
    }
  }

  const mount = () => {
    if (!session || !container) return
    container.replaceChildren(session.host)
    if (!session.term.element) session.term.open(session.host)
    refit()
    session.term.focus()
  }

  const discard = () => {
    const current = session
    session = null
    if (!current) return
    current.dispose()
    void window.desktop.terminal.stop(current.id).catch(() => undefined)
    current.term.dispose()
    current.host.remove()
  }

  const open = async (cwd: string, launch: Launch): Promise<void> => {
    if (state.status === 'starting') return
    discard()
    set({ status: 'starting', error: '', cwd })
    const id = crypto.randomUUID()
    try {
      const [{ Terminal }, { FitAddon }] = await Promise.all([
        import('@xterm/xterm'),
        import('@xterm/addon-fit'),
      ])
      const api = window.desktop.terminal
      const term = new Terminal({
        cursorBlink: true,
        fontFamily: '"Cascadia Mono", Consolas, ui-monospace, monospace',
        fontSize: 13,
        minimumContrastRatio: 4.5,
        scrollback: 5000,
        theme: readTheme(),
      })
      const fitAddon = new FitAddon()
      term.loadAddon(fitAddon)
      // come nel terminale di Windows: Ctrl+C copia se c'è una selezione, Ctrl+V incolla
      term.attachCustomKeyEventHandler((e) => {
        if (options.shiftEnterNewline && e.key === 'Enter' && e.shiftKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault()
          // Esc + Invio: per Claude Code è «vai a capo»
          if (e.type === 'keydown') void api.write(id, '\x1b\r').catch(() => undefined)
          return false
        }
        if (e.type !== 'keydown' || !e.ctrlKey || e.altKey) return true
        const key = e.key.toLowerCase()
        if (key === 'v') return false
        if (key === 'c' && term.hasSelection()) {
          e.preventDefault()
          void navigator.clipboard.writeText(term.getSelection()).catch(() => undefined)
          term.clearSelection()
          return false
        }
        return true
      })
      term.onData((data) => void api.write(id, data).catch(() => undefined))
      term.onResize(({ cols, rows }) => void api.resize(id, cols, rows).catch(() => undefined))
      const offData = api.onData((event) => {
        if (event.id === id) term.write(event.data)
      })
      const offExit = api.onExit((event) => {
        if (event.id !== id) return
        term.write(`\r\n[processo terminato con codice ${event.code}]\r\n`)
        set({ status: 'exited', error: '' })
      })
      const theme = new MutationObserver(() => {
        term.options.theme = readTheme()
      })
      theme.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'style'],
      })
      const host = document.createElement('div')
      host.className = 'h-full w-full'
      session = {
        id,
        term,
        fit: fitAddon,
        host,
        dispose: () => {
          offData()
          offExit()
          theme.disconnect()
        },
      }
      mount()
      await launch({ id, cols: term.cols, rows: term.rows })
      // chiuso mentre la shell partiva: il processo appena nato va fermato
      if (session?.id !== id) return void api.stop(id).catch(() => undefined)
      // il riquadro può essere cambiato mentre la shell partiva
      void api.resize(id, term.cols, term.rows).catch(() => undefined)
      // la shell può essere già terminata: in quel caso lo stato è «exited»
      if ((state.status as TerminalState['status']) === 'starting') set({ status: 'running', error: '' })
    } catch (e) {
      if (session && session.id !== id) return
      discard()
      set({ status: 'idle', error: cleanError(e) })
    }
  }

  const start = (shell: TerminalShellId, cwd: string) =>
    open(cwd, (size) => window.desktop.terminal.start({ ...size, shell, cwd }))

  // ricaricando la finestra la pagina si perde: il processo non deve restare orfano
  window.addEventListener('beforeunload', discard)

  const close = () => {
    discard()
    set({ status: 'idle', error: '', cwd: '' })
  }

  const { info } = options
  let reader: (() => RunningTerminal | null) | null = null
  if (info) {
    const key = ++nextKey
    reader = () =>
      state.status === 'running' || state.status === 'starting'
        ? {
            key,
            ...info.label(state.cwd),
            place: info.place,
            close: () => {
              close()
              info.onClosed?.()
            },
          }
        : null
    sources.add(reader)
  }

  return {
    useState: () => useSyncExternalStore(subscribe, () => state),
    start,
    launch: open,
    close,
    dispose: () => {
      close()
      window.removeEventListener('beforeunload', discard)
      if (reader) sources.delete(reader)
      publish()
    },
    fit: refit,
    attach: (element) => {
      container = element
      mount()
      return () => {
        if (container === element) container = null
        element.replaceChildren()
      }
    },
  }
}
