import { execFile, spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type ClaudeCodeState, NO_FOLDER_MESSAGE } from '@shared/claude-code'

/** Su Windows la console cerca i programmi prima nella cartella corrente: questi file si spaccerebbero per `claude`. */
const SHADOWS = ['claude.exe', 'claude.cmd', 'claude.bat', 'claude.com']

/** Controlla che `claude` sia installato (lanciato dalla cartella utente, mai da quella scelta). */
export function claudeCodeState(): Promise<ClaudeCodeState> {
  return new Promise((resolve) => {
    execFile(
      'claude',
      ['--version'],
      { cwd: os.homedir(), shell: process.platform === 'win32', windowsHide: true, timeout: 20_000 },
      (error, stdout) =>
        resolve(
          error
            ? { installed: false, version: '' }
            : { installed: true, version: /\d+\.\d+\.\d+/.exec(String(stdout))?.[0] ?? '' },
        ),
    )
  })
}

/** La cartella deve essere indicata, assoluta ed esistente: altrimenti non si avvia niente. */
export async function checkFolder(input: unknown): Promise<string> {
  const dir = typeof input === 'string' ? input.trim() : ''
  if (!dir) throw new Error(NO_FOLDER_MESSAGE)
  if (!path.isAbsolute(dir)) throw new Error('Indica il percorso completo della cartella.')
  const stat = await fs.stat(dir).catch(() => null)
  if (!stat?.isDirectory()) throw new Error(`La cartella non esiste: ${dir}`)
  return path.resolve(dir)
}

function launch(command: string, args: string[], cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, detached: true, stdio: 'ignore', windowsHide: false })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}

/** Il percorso arriva ad AppleScript come argomento e viene quotato lì: non entra nel testo dello script. */
const APPLE_SCRIPT = [
  'on run argv',
  'tell application "Terminal"',
  'activate',
  'do script "cd " & quoted form of (item 1 of argv) & " && claude"',
  'end tell',
  'end run',
]

/** Apre un terminale nella cartella e ci avvia Claude Code. I comandi sono fissi: il percorso resta nel `cwd`. */
export async function openClaudeCode(input: unknown): Promise<void> {
  const cwd = await checkFolder(input)
  if (!(await claudeCodeState()).installed)
    throw new Error('Claude Code non risulta installato: il comando «claude» non risponde.')
  if (process.platform === 'win32') {
    const shadow = (await fs.readdir(cwd)).find((f) => SHADOWS.includes(f.toLowerCase()))
    if (shadow)
      throw new Error(`Nella cartella c’è un file «${shadow}» che verrebbe eseguito al posto di Claude Code.`)
    try {
      await launch('wt.exe', ['-d', '.', 'cmd.exe', '/k', 'claude'], cwd)
    } catch {
      await launch('cmd.exe', ['/c', 'start', 'cmd.exe', '/k', 'claude'], cwd)
    }
  } else if (process.platform === 'darwin') {
    await launch('osascript', [...APPLE_SCRIPT.flatMap((line) => ['-e', line]), cwd], cwd)
  } else {
    await launch('x-terminal-emulator', ['-e', 'bash', '-c', 'claude; exec bash'], cwd).catch(() => {
      throw new Error('Non trovo un terminale da aprire.')
    })
  }
}
