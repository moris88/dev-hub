import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  isTerminalId,
  MAX_TERMINAL_INPUT,
  MAX_TERMINALS,
  parseTerminalStart,
  ptyLoadMessage,
  type TerminalData,
  type TerminalExit,
  type TerminalShell,
  terminalSize,
} from '@shared/terminal'
import type { IPty } from 'node-pty'
import { checkFolder, prepareClaudeFolder } from './claude-terminal'

interface ShellInfo extends TerminalShell {
  file: string
  args: string[]
}

/** Cerca un programma nel PATH: serve solo per proporre PowerShell 7 quando c'è. */
function onPath(file: string): string | null {
  for (const dir of (process.env.PATH ?? '').split(path.delimiter)) {
    if (dir && path.isAbsolute(dir) && existsSync(path.join(dir, file))) return path.join(dir, file)
  }
  return null
}

const system32 = () => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32')

/** Le shell disponibili: il renderer sceglie solo l'id, programma e argomenti stanno qui. */
function shells(): ShellInfo[] {
  if (process.platform !== 'win32') {
    const file = process.env.SHELL || '/bin/sh'
    return [{ id: 'shell', label: path.basename(file), file, args: [] }]
  }
  const system = system32()
  const pwsh = onPath('pwsh.exe')
  return [
    ...(pwsh ? [{ id: 'pwsh' as const, label: 'PowerShell 7', file: pwsh, args: ['-NoLogo'] }] : []),
    {
      id: 'powershell',
      label: 'Windows PowerShell',
      file: path.join(system, 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      args: ['-NoLogo'],
    },
    { id: 'cmd', label: 'Prompt dei comandi', file: path.join(system, 'cmd.exe'), args: [] },
  ]
}

/** Claude Code come processo del terminale: comando fisso, la cartella resta nel `cwd`. */
const claudeCommand = (): { file: string; args: string[] } =>
  process.platform === 'win32'
    ? { file: path.join(system32(), 'cmd.exe'), args: ['/d', '/c', 'claude'] }
    : { file: process.env.SHELL || '/bin/sh', args: ['-l', '-c', 'claude'] }

export const terminalShells = (): TerminalShell[] => shells().map(({ id, label }) => ({ id, label }))

function terminalEnv(): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) if (value !== undefined) env[key] = value
  // variabili interne di Dev Hub: nel terminale cambierebbero il comportamento di altri programmi
  delete env.ELECTRON_RUN_AS_NODE
  delete env.ELECTRON_RENDERER_URL
  env.TERM = 'xterm-256color'
  env.COLORTERM = 'truecolor'
  return env
}

async function loadPty(): Promise<typeof import('node-pty')> {
  try {
    const mod = await import('node-pty')
    return 'spawn' in mod ? mod : (mod as { default: typeof import('node-pty') }).default
  } catch (err) {
    console.error('[terminal] node-pty non caricato:', err)
    // dentro app.asar = app installata: «pnpm install» non avrebbe senso
    throw new Error(ptyLoadMessage(err, __dirname.includes('app.asar')))
  }
}

export interface TerminalOwner {
  id: number
  data(event: TerminalData): void
  exit(event: TerminalExit): void
}

const sessions = new Map<string, { owner: number; pty: IPty }>()

export async function startTerminal(input: unknown, owner: TerminalOwner): Promise<void> {
  const { id, shell, cwd, cols, rows } = parseTerminalStart(input)
  const claude = shell === 'claude'
  const info = claude ? claudeCommand() : shells().find((s) => s.id === shell)
  if (!info) throw new Error('Questa shell non è disponibile su questo computer.')
  // Claude Code non parte mai senza una cartella; le shell, se manca, partono dalla cartella utente
  const folder = claude ? await prepareClaudeFolder(cwd) : cwd ? await checkFolder(cwd) : os.homedir()
  await openSession(id, info, folder, { cols, rows }, owner)
}

/** Un comando preparato dal main (es. uno script del package.json), mai dal renderer. */
export async function startCommandTerminal(
  input: unknown,
  command: { cwd: string; parts: string[] },
  owner: TerminalOwner,
): Promise<void> {
  const o = (input ?? {}) as Record<string, unknown>
  if (!isTerminalId(o.id)) throw new Error('Richiesta del terminale non valida.')
  const line =
    process.platform === 'win32'
      ? { file: path.join(system32(), 'cmd.exe'), args: ['/d', '/c', ...command.parts] }
      : { file: process.env.SHELL || '/bin/sh', args: ['-l', '-c', command.parts.join(' ')] }
  await openSession(o.id, line, command.cwd, terminalSize(o.cols, o.rows), owner)
}

async function openSession(
  id: string,
  info: { file: string; args: string[] },
  folder: string,
  { cols, rows }: { cols: number; rows: number },
  owner: TerminalOwner,
): Promise<void> {
  const { spawn } = await loadPty()
  if (sessions.has(id)) throw new Error('Terminale già avviato.')
  if (sessions.size >= MAX_TERMINALS) throw new Error('Troppi terminali aperti: chiudine uno.')
  const pty = spawn(info.file, info.args, {
    name: 'xterm-256color',
    cols,
    rows,
    cwd: folder,
    env: terminalEnv(),
  })
  sessions.set(id, { owner: owner.id, pty })
  pty.onData((data) => {
    if (sessions.get(id)?.pty === pty) owner.data({ id, data })
  })
  pty.onExit(({ exitCode }) => {
    if (sessions.get(id)?.pty !== pty) return
    sessions.delete(id)
    owner.exit({ id, code: exitCode })
  })
}

/** Ogni finestra può usare solo i terminali che ha aperto. */
const own = (ownerId: number, id: unknown) => {
  const session = isTerminalId(id) ? sessions.get(id) : undefined
  return session?.owner === ownerId ? session : undefined
}

export function writeTerminal(ownerId: number, id: unknown, data: unknown): void {
  if (typeof data !== 'string' || data.length > MAX_TERMINAL_INPUT) return
  own(ownerId, id)?.pty.write(data)
}

export function resizeTerminal(ownerId: number, id: unknown, cols: unknown, rows: unknown): void {
  const size = terminalSize(cols, rows)
  try {
    own(ownerId, id)?.pty.resize(size.cols, size.rows)
  } catch {
    // il processo è appena terminato: non c'è più niente da ridimensionare
  }
}

function kill(id: string): void {
  const session = sessions.get(id)
  if (!session) return
  sessions.delete(id)
  try {
    session.pty.kill()
  } catch {
    // già terminato
  }
}

export function stopTerminal(ownerId: number, id: unknown): void {
  if (own(ownerId, id)) kill(id as string)
}

export function stopTerminalsOf(ownerId: number): void {
  for (const [id, session] of sessions) if (session.owner === ownerId) kill(id)
}

export function stopAllTerminals(): void {
  for (const id of [...sessions.keys()]) kill(id)
}
